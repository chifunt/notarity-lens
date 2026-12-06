import type {
  DocumentFactExtraction,
  EvidenceRef,
  ExtractedDocument,
  FieldStatus,
  InferredField,
} from "@notarity-lens/shared";
import {
  COUNTRY_MATCHERS,
  countryCodeFromText,
  countryName,
  parseAddress,
} from "@notarity-lens/shared";

/**
 * Deterministic document reader.
 *
 * Reads the text layer of the uploaded PDFs and proposes the facts a Notarity
 * booking needs, each with the exact quote it was read from. It never decides
 * a booking: every high-impact field comes back as a proposal the person must
 * confirm, and whatever the documents do not say is reported as missing
 * instead of being guessed.
 *
 * The central problem is that one page names several countries that mean
 * different things. So a country mention is never counted on its own: it is
 * classified by the words around it (a nationality, a home address, a
 * receiving authority, a registered seat) and only the roles that say where
 * the document will be *used* count towards the country of use.
 */

export type DocumentKind =
  | "nie_application"
  | "nie_personal_data"
  | "flexco_articles"
  | "power_of_attorney"
  | "affidavit"
  | "authorisation"
  | "other";

export type ProductRouteKey =
  | "nie_number_application"
  | "flexco_incorporation"
  | "signature_notarisation";

export const DOCUMENT_KIND_LABELS: Record<DocumentKind, string> = {
  nie_application: "NIE application (power of attorney)",
  nie_personal_data: "NIE personal data form",
  flexco_articles: "Articles of association (FlexCo)",
  power_of_attorney: "Power of attorney",
  affidavit: "Affidavit / sworn declaration",
  authorisation: "Authorisation / declaration",
  other: "Document",
};

type Page = {
  document: ExtractedDocument;
  page: number;
  /** Page text with newlines as spaces: clauses read across line breaks. */
  flat: string;
  /** The same text with its line breaks, for forms that put one fact per line. */
  raw: string;
};

type CountryRole =
  | "explicit_use"
  | "authority"
  | "legal_context"
  | "residence"
  | "nationality"
  | "birth"
  | "language"
  | "mention";

type CountryMention = {
  code: string;
  role: CountryRole;
  evidence: EvidenceRef;
};

type Party = {
  name: string;
  role: "signer" | "representative" | "unknown";
  roleLabel?: string;
  address?: string;
  nameEvidence: EvidenceRef;
  addressEvidence?: EvidenceRef;
};

const USE_WEIGHTS: Record<CountryRole, number> = {
  explicit_use: 6,
  authority: 3,
  legal_context: 2.5,
  mention: 0.4,
  residence: 0,
  nationality: 0,
  birth: 0,
  language: 0,
};

let evidenceCounter = 0;

function evidenceAt(
  page: Page,
  start: number,
  end: number,
  kind: string,
  confidence: number,
): EvidenceRef {
  evidenceCounter += 1;
  return {
    id: `ev-${kind}-${page.document.id}-p${page.page}-${start}-${evidenceCounter}`,
    documentId: page.document.id,
    filename: page.document.canonicalName || page.document.filename,
    page: page.page,
    quote: page.flat.slice(start, end).replace(/\s+/g, " ").trim(),
    confidence,
    source: "rule",
  };
}

function pagesOf(documents: ExtractedDocument[]): Page[] {
  return documents.flatMap((document) =>
    document.textByPage.map((page) => ({
      document,
      page: page.page,
      // One character in, one character out: offsets stay valid for quotes.
      flat: page.text.replace(/\s/g, " "),
      raw: page.text,
    })),
  );
}

function field<T>(input: {
  key: string;
  label: string;
  value: T;
  status: FieldStatus;
  evidence?: EvidenceRef[];
  explanation: string;
  requiresConfirmation?: boolean;
}): InferredField<T> {
  const evidence = input.evidence ?? [];
  const confidences = evidence.flatMap((item) =>
    item.confidence === undefined ? [] : [item.confidence],
  );
  return {
    key: input.key,
    label: input.label,
    value: input.value,
    status: input.status,
    confidence: confidences.length
      ? confidences.reduce((sum, value) => sum + value, 0) / confidences.length
      : undefined,
    evidence,
    explanation: input.explanation,
    requiresConfirmation:
      input.requiresConfirmation ??
      (input.status === "needs_review" ||
        input.status === "conflict" ||
        input.status === "missing"),
  };
}

function uniqueEvidence(evidence: EvidenceRef[], limit = 4) {
  // Longer quotes first, so "in Vilnius, Lithuania" absorbs "in Vilnius".
  const result: EvidenceRef[] = [];
  const ordered = [...evidence].sort((a, b) => b.quote.length - a.quote.length);
  for (const item of ordered) {
    const quote = item.quote.toLowerCase();
    if (!quote) continue;
    if (result.some((kept) => kept.quote.toLowerCase().includes(quote))) continue;
    result.push(item);
  }
  // Back in reading order, which is the order the person will look for them.
  return evidence.filter((item) => result.includes(item)).slice(0, limit);
}

function listNames(names: string[]) {
  if (names.length <= 1) return names[0] ?? "";
  return `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`;
}

// ---------------------------------------------------------------------------
// Document kinds
// ---------------------------------------------------------------------------

const KIND_PATTERNS: Array<{ kind: DocumentKind; pattern: RegExp }> = [
  {
    kind: "nie_personal_data",
    pattern:
      /DATOS DEL EXTRANJERO|1er Apellido|Motivo de la solicitud|NIE personal (?:details|data)(?: form)?|personal data form for (?:the )?NIE/iu,
  },
  {
    kind: "flexco_articles",
    pattern: /FlexCo|Flexible Kapitalgesellschaft|FlexKapGG|Flexible Company/u,
  },
  {
    kind: "nie_application",
    pattern:
      /Foreign(?:er)?(?:'s)? Identity Number|N[úu]mero de Identi(?:dad|ficación) de Extranjero|(?<![\p{L}])NIE(?![\p{L}])/u,
  },
  {
    kind: "power_of_attorney",
    pattern: /power of attorney|vollmacht|poder de representaci[oó]n|procuration/iu,
  },
  {
    kind: "affidavit",
    pattern: /affidavit|sworn (?:statement|declaration)|statutory declaration|eidesstattliche/iu,
  },
  {
    kind: "authorisation",
    pattern:
      /(?:signature|letter of|bank|travel)?\s?authori[sz]ation|letter of consent|declaration of consent|specimen signature|certif(?:y|ication of) (?:the |my )?signature/iu,
  },
];

function kindOfDocument(document: ExtractedDocument, pages: Page[]) {
  const own = pages.filter((page) => page.document.id === document.id);
  for (const { kind, pattern } of KIND_PATTERNS) {
    for (const page of own) {
      const match = pattern.exec(page.flat);
      if (!match) continue;
      return {
        kind,
        evidence: evidenceAt(page, match.index, match.index + match[0].length, "kind", 0.9),
      };
    }
  }
  return { kind: "other" as DocumentKind, evidence: undefined };
}

// ---------------------------------------------------------------------------
// Countries
// ---------------------------------------------------------------------------

const EXPLICIT_USE_LEFT =
  /(?:country (?:where|in which)[^.:]{0,70}(?:used|accepted|presented|submitted)\s*:?|country of use\s*:?|destination country\s*:?|for use in|to be used in|will be used in|used or accepted in|intended for use in|for submission (?:to|in)|to be (?:presented|submitted|filed) (?:in|to|before))\s*(?:the\s+)?(?:[\p{L}.' -]{2,30},\s*)?$/iu;

const AUTHORITY_RIGHT =
  /^\s*(?:tax |immigration |commercial |land |civil |company |trade |national )*(?:authorit|court|register|registry|consulate|embassy|police|ministry|government|notar|bank|employer|law(?![\p{L}])|company law|residence permit|visa)/iu;

const AUTHORITY_LEFT =
  /(?:consulate(?: general)? (?:of|in)|embassy (?:of|in)|authorities (?:of|in)|court(?:s)? (?:of|in)|registered with[^.]{0,40} in|filed with[^.]{0,40} in|commercial register (?:of|in)|firmenbuch[^.]{0,30})\s*(?:the\s+)?(?:[\p{L}.' -]{2,30},\s*)?$/iu;

const LEGAL_CONTEXT_LEFT =
  /(?:under the laws? of|governed by the laws? of|incorporated in|established in|registered in|seat (?:of the company )?(?:is|shall be) in|corporate seat[^.]{0,30} in|sitz in|held[^.]{0,60} in|foreigners in|work(?:ing)? in|employment in|bank account in|property (?:located )?in|real estate in|branch in|subsidiary in|residence permit (?:in|for)|relocat\p{L}* to|mov\p{L}* to|place of jurisdiction is|gerichtsstand ist)\s*(?:the\s+)?(?:[\p{L}.' -]{2,30},\s*)?$/iu;

const RESIDENCE_LEFT =
  /(?:residing (?:at|in)|resident (?:at|of|in)|with (?:his |her |their )?(?:domicile|residence|(?:registered |home )?address) (?:at|in)|domiciled (?:at|in)|living (?:at|in)|lives (?:at|in)|wohnhaft in|con domicilio en|domicilio de residencia\s*:?|residen(?:ce|tial address)(?: and billing address)?\s*:|(?:home|billing|registered|postal|mailing)?\s*address\s*:)[^()"“”]{0,90}$/iu;

const NATIONALITY_LEFT =
  /(?:nationality\s*:?|nacionalidad\s*:?|staatsangehörigkeit\s*:?|citizen of|national of|citizenship\s*:?|passport (?:issued by|of))\s*(?:the\s+)?$/iu;

const NATIONALITY_RIGHT =
  /^\s*(?:nationality|citizen|national(?![\p{L}])|passport|identity card|id card|national identity|staatsbürger|staatsangehörig)/iu;

const BIRTH_LEFT =
  /(?:born in|place of birth\s*:?|lugar de nacimiento\s*:?|geboren in|pa[ií]s\s*:)\s*(?:[\p{L}.' -]{2,30},\s*)?$/iu;

const LANGUAGE_RIGHT =
  /^\s*(?:language|version|text|translation|wording|sprache|and (?:english|german|spanish) language)/iu;

function classifyMention(
  page: Page,
  start: number,
  end: number,
  kind: "name" | "demonym" | "city",
): { role: CountryRole; from: number; to: number } {
  const left = page.flat.slice(Math.max(0, start - 130), start);
  const right = page.flat.slice(end, end + 70);

  if (kind === "demonym" && LANGUAGE_RIGHT.test(right)) {
    return { role: "language", from: start, to: end };
  }
  if (NATIONALITY_RIGHT.test(right) || NATIONALITY_LEFT.test(left)) {
    return { role: "nationality", from: start, to: end };
  }
  if (BIRTH_LEFT.test(left)) return { role: "birth", from: start, to: end };

  const explicit = EXPLICIT_USE_LEFT.exec(left);
  if (explicit) {
    return {
      role: "explicit_use",
      from: start - (left.length - explicit.index),
      to: end,
    };
  }

  const authorityRight = kind === "demonym" ? AUTHORITY_RIGHT.exec(right) : null;
  if (authorityRight) {
    // Take the whole noun phrase: "Spanish tax authorities".
    const tail = /^[\p{L} ]{0,40}?(?=[.,;:()]|\s(?:and|or|as|for|in|on|to|of|with)\s|$)/u.exec(
      right,
    );
    const length = Math.max(authorityRight[0].length, tail?.[0].length ?? 0);
    return { role: "authority", from: start, to: end + length };
  }

  const authorityLeft = AUTHORITY_LEFT.exec(left);
  if (authorityLeft) {
    return {
      role: "authority",
      from: start - (left.length - authorityLeft.index),
      to: end,
    };
  }

  const residence = RESIDENCE_LEFT.exec(left);
  const legal = LEGAL_CONTEXT_LEFT.exec(left);
  // When both could apply the nearer trigger describes this mention.
  if (legal && (!residence || legal.index > residence.index)) {
    return { role: "legal_context", from: start - (left.length - legal.index), to: end };
  }
  if (residence) return { role: "residence", from: start, to: end };

  return { role: "mention", from: start, to: end };
}

function collectCountryMentions(pages: Page[]): CountryMention[] {
  const mentions: CountryMention[] = [];
  for (const page of pages) {
    const taken: Array<[number, number]> = [];
    for (const matcher of COUNTRY_MATCHERS) {
      matcher.pattern.lastIndex = 0;
      let match: RegExpExecArray | null;
      while ((match = matcher.pattern.exec(page.flat))) {
        const start = match.index;
        const end = start + match[0].length;
        if (taken.some(([a, b]) => start < b && end > a)) continue;
        taken.push([start, end]);
        const classified = classifyMention(page, start, end, matcher.kind);
        mentions.push({
          code: matcher.code,
          role: classified.role,
          evidence: evidenceAt(
            page,
            classified.from,
            classified.to,
            `country-${classified.role}`,
            classified.role === "explicit_use" ? 0.95 : 0.85,
          ),
        });
      }
    }
  }
  return mentions;
}

const NO_COUNTRY_STATED =
  /country (?:where|in which)[^.:]{0,70}(?:used|accepted)\s*:?\s*(?:not stated|unknown|to be confirmed|tbc|n\/a)/iu;

function inferCountryOfUse(
  pages: Page[],
  mentions: CountryMention[],
  route: { key: ProductRouteKey; impliedCountry?: string; evidence: EvidenceRef[] } | undefined,
  homeCountry: string | undefined,
): InferredField<string> {
  const base = { key: "countryOfUse", label: "Country of use" };

  for (const page of pages) {
    const match = NO_COUNTRY_STATED.exec(page.flat);
    if (!match) continue;
    return field({
      ...base,
      value: "",
      status: "missing",
      evidence: [evidenceAt(page, match.index, match.index + match[0].length, "country-missing", 0.9)],
      explanation:
        "The document itself says the country of use is not stated. Tell us where the notarised document will be used or accepted.",
    });
  }

  const scores = new Map<string, { score: number; evidence: EvidenceRef[] }>();
  const add = (code: string, score: number, evidence: EvidenceRef[]) => {
    const entry = scores.get(code) ?? { score: 0, evidence: [] };
    entry.score += score;
    if (score >= 1) entry.evidence.push(...evidence);
    scores.set(code, entry);
  };

  // A role is counted once per distinct quote, so a clause repeated in the
  // second language of a bilingual deed does not double its weight.
  const counted = new Set<string>();
  for (const mention of mentions) {
    const weight = USE_WEIGHTS[mention.role];
    if (!weight) continue;
    const key = `${mention.code}:${mention.role}:${mention.evidence.quote.toLowerCase()}`;
    if (counted.has(key)) continue;
    counted.add(key);
    add(mention.code, weight, [mention.evidence]);
  }
  if (route?.impliedCountry) add(route.impliedCountry, 4, route.evidence);

  const ranked = [...scores.entries()]
    .map(([code, entry]) => ({ code, ...entry }))
    .sort((a, b) => b.score - a.score);
  const top = ranked[0];
  const second = ranked[1];

  const elsewhereNote =
    homeCountry && homeCountry !== top?.code
      ? `${countryName(homeCountry)} is where you live`
      : "";

  if (!top || top.score < 1) {
    const residence = mentions.find((mention) => mention.role === "residence");
    return field({
      ...base,
      value: "",
      status: "missing",
      evidence: [],
      explanation: residence
        ? `The document shows ${countryName(residence.code)} as a home address, but it does not say where the notarised document will be used. Tell us the country where it will be presented.`
        : "The document does not say where the notarised document will be used. Tell us the country where it will be presented.",
    });
  }

  const evidence = uniqueEvidence(top.evidence);
  const quotes = evidence.map((item) => `"${item.quote}"`);
  const because = `We suggest ${countryName(top.code)} because the document mentions ${listNames(quotes)}.`;
  const tail = elsewhereNote ? ` ${elsewhereNote}, not where the document will be used.` : "";

  const strong = (code: string) =>
    mentions.some(
      (mention) =>
        mention.code === code &&
        (mention.role === "authority" || mention.role === "explicit_use"),
    );
  const stated = (code: string) =>
    mentions.some((mention) => mention.code === code && mention.role === "explicit_use");
  // Two countries compete when each has an authority that receives the
  // document, unless the document states outright which one it is for.
  const competing =
    second !== undefined &&
    ((second.score >= 2.5 && second.score >= top.score * 0.6) ||
      (strong(top.code) && strong(second.code) && !(stated(top.code) && !stated(second.code))));

  if (second && competing) {
    return field({
      ...base,
      value: top.code,
      status: "conflict",
      evidence: uniqueEvidence([...top.evidence.slice(0, 2), ...second.evidence.slice(0, 2)]),
      explanation: `The document points to both ${countryName(top.code)} and ${countryName(second.code)} as places where it could be used. Choose the country whose authority, bank or registry will receive it.`,
    });
  }

  const explicit = mentions.some(
    (mention) => mention.code === top.code && mention.role === "explicit_use",
  );
  return field({
    ...base,
    value: top.code,
    status: explicit ? "inferred" : "needs_review",
    evidence,
    explanation: explicit
      ? `The document states ${countryName(top.code)} as the country where it will be used.${tail}`
      : `${because}${tail} Please confirm this is where the notarised document will be used or accepted.`,
    requiresConfirmation: true,
  });
}

// ---------------------------------------------------------------------------
// People
// ---------------------------------------------------------------------------

const NAME_TOKEN = String.raw`\p{Lu}[\p{Ll}'’][\p{L}'’-]*`;
const NAME_PARTICLE = String.raw`(?:de|del|de la|van|von|der|da|di|la|le|bin|al)`;
const NAME = String.raw`${NAME_TOKEN}(?:\s+(?:${NAME_PARTICLE}\s+)?${NAME_TOKEN}){1,3}`;
const TITLE = String.raw`(?:(?:Mr|Mrs|Ms|Miss|Dr|Prof|D|Dña|Dª|Don|Doña|Herr|Frau)\.?\s+)?`;

// Words that start a sentence right before a name ("Appears Joshua Timms").
const NOT_A_NAME =
  /^(?:Appears|Comparece|Before|Ante|The|This|That|In|On|By|To|I|We|Hereinafter|Notary|Public|Power|Attorney|Special|General|Articles|Association|Company|Mr|Mrs|Ms|Dr|Herr|Frau|Don|Doña|Principal|Agent|Grantor|Representative|Applicant|Name|Signed|Signature|Date|Place|Page|Passport|Republic|Kingdom|United|Federal|Dear|Sincerely|Regards|Extraordinary|Shareholders|Meeting|Royal|Decree|Organic|Law|Directorate|Police|Hague|Convention|Notaries|Act)$/u;

const SIGNER_ROLES =
  /grantor|principal|applicant|declarant|affiant|deponent|undersigned|shareholder|founder|client|signatory|signer|donor|appointer|otorgante|vollmachtgeber|gesellschafter/iu;
const REPRESENTATIVE_ROLES =
  /agent|representative|attorney|proxy|apoderad|representante|bevollmächtigt|recipient/iu;

const PERSON_DESCRIPTOR = String.raw`(?:of legal age|born (?:on|in)|geboren am|holder of|residing|resident|with domicile|with (?:his |her )?(?:registered |home )?address|domiciled|mayor de edad|an? [\p{L}]+ (?:citizen|national)|of [\p{L}]+ nationality|[\p{L}]+ citizen)`;

const PARTY_PATTERN = new RegExp(
  String.raw`${TITLE}(${NAME})\s*,\s*${PERSON_DESCRIPTOR}`,
  "gu",
);

const ROLE_AFTER =
  /(?:\(|hereinafter[^.]{0,30}?)\s*(?:hereinafter,?\s*)?(?:referred to as\s*)?(?:the\s*)?["“”'‘’«]\s*([\p{L}][\p{L} -]{2,30}?)\s*["“”'‘’»]/iu;

const ROLE_HEADING = /(?:THE\s+)?(PRINCIPAL|AGENT|GRANTOR|REPRESENTATIVE|APPLICANT|ATTORNEY(?:-IN-FACT)?|DECLARANT|AFFIANT)\s*:?\s*$/u;

const ADDRESS_IN_DESCRIPTION =
  /(?:residing at|resident at|with (?:his |her |their )?(?:domicile|residence|(?:registered |home )?address) (?:at|in)|domiciled at|wohnhaft in|con domicilio en)\s+(.+?)(?=\s*(?:\(|,\s*and\s+with\b|,\s*holder\b|,\s*with\s+passport|;|:\s*EUR|\.\s+(?=\p{Lu}\p{Ll}{2,}\s)|\.$|$))/iu;

const LABELLED_NAME = new RegExp(
  String.raw`(?:Applicant and primary signer|Full name|Applicant|Declarant|Affiant|Signatory|Signer|Grantor|Principal|Name of (?:the )?(?:applicant|signer)|Name)\s*:\s*${TITLE}(${NAME})`,
  "gu",
);

const FIRST_PERSON = new RegExp(String.raw`(?<![\p{L}])I,\s+${TITLE}(${NAME})\s*,`, "gu");

const SIGNATURE_LINE = new RegExp(String.raw`_{6,}\s*${TITLE}(${NAME})`, "gu");

const AMBIGUITY_PATTERN =
  /possible co-signer[^.]{0,80}|may also (?:need|be required) to sign[^.]{0,60}|co-signatory[^.]{0,60}|jointly (?:with|and severally)[^.]{0,60}/iu;

const COUNTRY_NAME_MATCHERS = COUNTRY_MATCHERS.filter((matcher) => matcher.kind === "name");

/**
 * An address ends with its country. Cutting there keeps the rest of the
 * sentence ("…, Canada, make oath and say") out of the address.
 */
function endOfAddress(value: string) {
  let end = -1;
  for (const matcher of COUNTRY_NAME_MATCHERS) {
    matcher.pattern.lastIndex = 0;
    const match = matcher.pattern.exec(value);
    if (match && (end === -1 || match.index + match[0].length < end)) {
      end = match.index + match[0].length;
    }
  }
  return end === -1 ? value.length : end;
}

function cleanName(raw: string) {
  const tokens = raw.trim().split(/\s+/);
  while (tokens.length && NOT_A_NAME.test(tokens[0] ?? "")) tokens.shift();
  while (tokens.length && NOT_A_NAME.test(tokens.at(-1) ?? "")) tokens.pop();
  if (tokens.length < 2) return undefined;
  // A place is not a person: "New York" or "United Kingdom" can look like one.
  if (countryCodeFromText(tokens.join(" "))) return undefined;
  return tokens.join(" ");
}

function roleFromLabel(label: string | undefined): Party["role"] {
  if (!label) return "unknown";
  if (REPRESENTATIVE_ROLES.test(label)) return "representative";
  if (SIGNER_ROLES.test(label)) return "signer";
  return "unknown";
}

function collectParties(pages: Page[]): Party[] {
  const parties: Party[] = [];
  const push = (party: Party) => {
    const existing = parties.find(
      (candidate) => candidate.name.toLowerCase() === party.name.toLowerCase(),
    );
    if (!existing) {
      parties.push(party);
      return;
    }
    if (existing.role === "unknown" && party.role !== "unknown") {
      existing.role = party.role;
      existing.roleLabel = party.roleLabel;
    }
    if (!existing.address && party.address) {
      existing.address = party.address;
      existing.addressEvidence = party.addressEvidence;
    }
  };

  for (const page of pages) {
    const matches = [...page.flat.matchAll(PARTY_PATTERN)];
    matches.forEach((match, index) => {
      const rawName = match[1] ?? "";
      const name = cleanName(rawName);
      if (!name || match.index === undefined) return;
      const nameStart = match.index + match[0].indexOf(rawName) + rawName.lastIndexOf(name);
      const descriptionStart = match.index + match[0].length;
      const nextStart = matches[index + 1]?.index ?? page.flat.length;
      const descriptionEnd = Math.min(nextStart, descriptionStart + 520);
      const description = page.flat.slice(descriptionStart, descriptionEnd);

      const heading = ROLE_HEADING.exec(page.flat.slice(Math.max(0, match.index - 40), match.index));
      const after = ROLE_AFTER.exec(description);
      const roleLabel = after?.[1] ?? heading?.[1];

      const addressMatch = ADDRESS_IN_DESCRIPTION.exec(
        page.flat.slice(match.index, descriptionEnd),
      );
      let address: string | undefined;
      let addressEvidence: EvidenceRef | undefined;
      if (addressMatch?.[1]) {
        const start = match.index + addressMatch.index + addressMatch[0].indexOf(addressMatch[1]);
        const length = endOfAddress(addressMatch[1]);
        address = addressMatch[1].slice(0, length).replace(/\s+/g, " ").trim();
        addressEvidence = evidenceAt(page, start, start + length, "address", 0.85);
      }

      push({
        name,
        role: roleFromLabel(roleLabel),
        roleLabel,
        address,
        nameEvidence: evidenceAt(page, nameStart, nameStart + name.length, "person", 0.9),
        addressEvidence,
      });
    });

    for (const pattern of [LABELLED_NAME, FIRST_PERSON]) {
      for (const match of page.flat.matchAll(pattern)) {
        const rawName = match[1] ?? "";
        const name = cleanName(rawName);
        if (!name || match.index === undefined) continue;
        const start = match.index + match[0].indexOf(rawName) + rawName.lastIndexOf(name);
        push({
          name,
          role: "signer",
          nameEvidence: evidenceAt(page, start, start + name.length, "person", 0.9),
        });
      }
    }

    // The Spanish NIE data form splits the name over two labelled lines.
    const surname = /1er Apellido:[^\S\n]*([\p{L}'’-]+)/u.exec(page.raw);
    const given = /(?<![\p{L}])Nombre:[^\S\n]*([\p{L}'’-]+(?:[^\S\n]+[\p{L}'’-]+)?)[^\S\n]*(?=\n|●|$)/u.exec(page.raw);
    if (surname?.[1] && given?.[1] && given.index !== undefined) {
      const start = given.index + given[0].indexOf(given[1]);
      push({
        name: `${given[1]} ${surname[1]}`,
        role: "signer",
        nameEvidence: evidenceAt(page, start, start + given[1].length, "person", 0.85),
      });
    }

    for (const match of page.flat.matchAll(SIGNATURE_LINE)) {
      const rawName = match[1] ?? "";
      const name = cleanName(rawName);
      if (!name || match.index === undefined) continue;
      const start = match.index + match[0].indexOf(rawName) + rawName.lastIndexOf(name);
      push({
        name,
        role: "signer",
        roleLabel: "signature line",
        nameEvidence: evidenceAt(page, start, start + name.length, "signature", 0.8),
      });
    }
  }

  // With no role wording at all, whoever the document describes first is the
  // person it is about.
  if (!parties.some((party) => party.role === "signer")) {
    const first = parties.find((party) => party.role === "unknown");
    if (first) first.role = "signer";
  }
  return parties;
}

function collectLabelledAddress(pages: Page[]) {
  const labelled =
    /(?:Residence and billing address|Residential address|Billing address|Home address|Residence|Address)[^\S\n]*:[^\S\n]*([^●\n]+?)[^\S\n]*(?=\n|●|$)/iu;
  for (const page of pages) {
    const match = labelled.exec(page.raw);
    if (match?.[1] && match.index !== undefined && /,/.test(match[1])) {
      const start = match.index + match[0].indexOf(match[1]);
      return {
        value: match[1].replace(/\s+/g, " ").trim(),
        evidence: evidenceAt(page, start, start + match[1].length, "address", 0.82),
      };
    }

    // Spanish NIE data form: the address is spread over labelled fields.
    const line = (label: string) =>
      new RegExp(`${label}:[^\\S\\n]*([^●\\n]+?)[^\\S\\n]*(?=\\n|●|$)`, "u").exec(page.raw);
    const street = line("Domicilio de residencia");
    const town = line("Localidad");
    if (street?.[1] && town?.[1] && street.index !== undefined) {
      const zip = line("C\\.P\\.")?.[1];
      const province = /\(([A-Z]{2})\)/u.exec(line("Provincia")?.[1] ?? "")?.[1];
      const country = line("Pa[ií]s")?.[1];
      const value = [
        street[1].trim(),
        [town[1].trim(), province, zip?.trim()].filter(Boolean).join(" "),
        countryName(countryCodeFromText(country)) || country?.trim(),
      ]
        .filter(Boolean)
        .join(", ");
      const start = street.index + street[0].indexOf(street[1]);
      return {
        value,
        evidence: evidenceAt(page, start, start + street[1].length, "address", 0.8),
      };
    }
  }
  return undefined;
}

// ---------------------------------------------------------------------------
// Contact details, apostille, hard copy
// ---------------------------------------------------------------------------

const EMAIL = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/iu;
const PHONE = /(?<![\d.,])(?:\+|00)\d(?:[ ()./-]?\d){7,14}(?![\d.,]\d)/u;

const APOSTILLE_NEGATIVE = /no apostille (?:is )?(?:requested|required|needed)|apostille (?:is )?not (?:required|needed)|without apostille/iu;
const APOSTILLE_POSITIVE = /[“"']?apostill?e[ds]?[”"']?(?:[^.]{0,40}Hague Convention[^.\]]{0,30})?|Hague Convention[^.\]]{0,40}/iu;
const HARD_COPY_NEGATIVE =
  /no hard copy(?: shipment)?(?: is)? (?:required|needed|requested)|digital (?:notarised |notarized )?copy is sufficient|electronic (?:copy|original) is sufficient/iu;
const HARD_COPY_POSITIVE =
  /address for (?:the )?hard copy|hard copy[^.]{0,60}(?:required|needed|requested)|(?:physical|paper|wet-ink) original[^.]{0,80}|original (?:signed )?(?:document|deed|copy)[^.]{0,60}(?:sent|shipped|delivered|couriered|presented)[^.]{0,60}|(?:send|ship|deliver|courier)[^.]{0,30}original[^.]{0,60}/iu;
const SHIPPING_ADDRESS =
  /(?:address for (?:the )?hard copy|shipping address|delivery address|ship(?:ped)? to|deliver(?:ed)? to|couriered? to|sent to)\s*:?\s*(?:the\s+)?(?:(?:representative|agent|attorney)[^,:]{0,40}(?:at|:)\s*)?(.+?)(?=\s*(?:●|\.\s|\.$|$))/iu;

function firstMatch(pages: Page[], pattern: RegExp, kind: string, confidence = 0.85) {
  for (const page of pages) {
    const match = pattern.exec(page.flat);
    if (match?.index === undefined) continue;
    return {
      match,
      page,
      evidence: evidenceAt(page, match.index, match.index + match[0].length, kind, confidence),
    };
  }
  return undefined;
}

// ---------------------------------------------------------------------------
// Reader
// ---------------------------------------------------------------------------

export type ReadResult = DocumentFactExtraction & {
  documentKinds: Record<string, DocumentKind>;
};

export function readDocuments(documents: ExtractedDocument[]): ReadResult {
  evidenceCounter = 0;
  const pages = pagesOf(documents);

  // --- what kind of documents are these, and which product do they need ----
  const kinds = documents.map((document) => ({
    document,
    ...kindOfDocument(document, pages),
  }));
  const documentKinds = Object.fromEntries(
    kinds.map((entry) => [entry.document.id, entry.kind]),
  ) as Record<string, DocumentKind>;

  const byKind = (kind: DocumentKind) => kinds.filter((entry) => entry.kind === kind);
  const readable = documents.some((document) =>
    document.textByPage.some((page) => page.text.trim().length > 0),
  );

  // A FlexCo deed wins over anything else; an NIE application or its data
  // form implies the NIE route; every other signed document is a signature
  // notarisation, which is the booking form's general product.
  let route:
    | { key: ProductRouteKey; impliedCountry?: string; evidence: EvidenceRef[]; known: boolean }
    | undefined;
  if (byKind("flexco_articles").length) {
    route = {
      key: "flexco_incorporation",
      impliedCountry: "AT",
      evidence: byKind("flexco_articles").flatMap((entry) => (entry.evidence ? [entry.evidence] : [])),
      known: true,
    };
  } else if (byKind("nie_application").length || byKind("nie_personal_data").length) {
    route = {
      key: "nie_number_application",
      impliedCountry: "ES",
      evidence: [...byKind("nie_application"), ...byKind("nie_personal_data")].flatMap((entry) =>
        entry.evidence ? [entry.evidence] : [],
      ),
      known: true,
    };
  } else if (readable) {
    const recognised = kinds.filter((entry) => entry.kind !== "other");
    route = {
      key: "signature_notarisation",
      evidence: recognised.flatMap((entry) => (entry.evidence ? [entry.evidence] : [])),
      known: recognised.length > 0,
    };
  }

  const products: InferredField[] = [];
  if (route?.key === "nie_number_application") {
    products.push(
      field({
        key: "recommendedProduct",
        label: "Recommended product",
        value: route.key,
        status: "inferred",
        evidence: uniqueEvidence(route.evidence, 2),
        explanation:
          "The document is about obtaining a Spanish foreigner identity number (NIE), which Notarity books as the NIE number application.",
      }),
    );
    const companion = byKind("nie_personal_data")[0];
    products.push(
      companion
        ? field({
            key: "requiredCompanionDocument",
            label: "Required companion document",
            value: "nie_personal_data",
            status: "inferred",
            evidence: companion.evidence ? [companion.evidence] : [],
            explanation: `An NIE application always needs the NIE Personal Data form. We found it in ${companion.document.canonicalName || companion.document.filename}.`,
          })
        : field({
            key: "requiredCompanionDocument",
            label: "Required companion document",
            value: "nie_personal_data",
            status: "missing",
            evidence: [],
            explanation:
              "An NIE application always needs the NIE Personal Data form, and it is not among the uploaded documents. You can still book and hand it in later.",
            requiresConfirmation: true,
          }),
    );
  } else if (route?.key === "flexco_incorporation") {
    products.push(
      field({
        key: "recommendedProduct",
        label: "Recommended product",
        value: route.key,
        status: "inferred",
        evidence: uniqueEvidence(route.evidence, 2),
        explanation:
          "These are articles of association for an Austrian flexible company, which Notarity books as a FlexCo incorporation.",
      }),
    );
  } else if (route) {
    const kindLabels = [
      ...new Set(
        kinds
          .filter((entry) => entry.kind !== "other")
          .map((entry) => DOCUMENT_KIND_LABELS[entry.kind].toLowerCase()),
      ),
    ];
    products.push(
      field({
        key: "recommendedProduct",
        label: "Recommended product",
        value: route.key,
        status: route.known ? "inferred" : "needs_review",
        evidence: uniqueEvidence(route.evidence, 2),
        explanation: route.known
          ? `This is a document you sign before a notary (${listNames(kindLabels)}), which Notarity books as a signature notarisation.`
          : "We could not recognise a specific document type. A signature notarisation is the general product for a document you sign before a notary; please check it fits.",
      }),
    );
  }

  // --- who signs, where they live, and where the document goes -------------
  const parties = collectParties(pages);
  const signers = parties.filter((party) => party.role === "signer");
  const representatives = parties.filter((party) => party.role === "representative");
  const primary = signers[0];
  const labelledAddress = collectLabelledAddress(pages);
  const billingSource = primary?.address
    ? { value: primary.address, evidence: primary.addressEvidence }
    : labelledAddress;
  const homeCountry = billingSource
    ? parseAddress(billingSource.value).countryCode
    : undefined;

  const mentions = collectCountryMentions(pages);
  const countryOfUse = inferCountryOfUse(pages, mentions, route, homeCountry);

  // --- people --------------------------------------------------------------
  const people: InferredField[] = [];

  if (primary) {
    people.push(
      field({
        key: "participant",
        label: "Participant",
        value: primary.name,
        status: "inferred",
        evidence: [primary.nameEvidence],
        explanation: primary.roleLabel && primary.roleLabel !== "signature line"
          ? `${primary.name} is named as the ${primary.roleLabel.toLowerCase()}, the person who signs before the notary.`
          : `${primary.name} appears as the person who signs this document.`,
      }),
    );
  }

  const email = firstMatch(pages, EMAIL, "email", 0.95);
  if (email) {
    people.push(
      field({
        key: "participantEmail",
        label: "Participant email",
        value: email.match[0],
        status: "inferred",
        evidence: [email.evidence],
        explanation: "This email address appears in the documents. Notarity sends the appointment invitation to it.",
      }),
    );
  }

  const phone = firstMatch(pages, PHONE, "phone", 0.9);
  if (phone) {
    people.push(
      field({
        key: "participantPhone",
        label: "Phone number",
        value: phone.match[0].replace(/[ ()./-]/g, ""),
        status: "inferred",
        evidence: [phone.evidence],
        explanation: "This phone number appears in the documents.",
      }),
    );
  }

  const coSigners = signers.slice(1);
  const ambiguity = firstMatch(pages, AMBIGUITY_PATTERN, "co-signer", 0.65);
  if (coSigners.length) {
    people.push(
      field({
        key: "participantAmbiguity",
        label: "Other signers",
        value: listNames(coSigners.map((party) => party.name)),
        status: "needs_review",
        evidence: coSigners.map((party) => party.nameEvidence),
        explanation: `${listNames(coSigners.map((party) => party.name))} also ${coSigners.length === 1 ? "signs" : "sign"} this document. Everyone who signs must join the appointment and verify their identity, so add their email on the appointment step.`,
      }),
    );
  } else if (ambiguity) {
    people.push(
      field({
        key: "participantAmbiguity",
        label: "Other signers",
        value: "Possible additional signer",
        status: "needs_review",
        evidence: [ambiguity.evidence],
        explanation:
          "The document suggests another person may also need to sign. Everyone who signs must join the appointment.",
      }),
    );
  }

  // --- addresses -----------------------------------------------------------
  const billingAddress = billingSource
    ? field({
        key: "billingAddress",
        label: "Billing/home address",
        value: billingSource.value,
        status: "inferred" as FieldStatus,
        evidence: billingSource.evidence ? [billingSource.evidence] : [],
        explanation: (() => {
          const country = parseAddress(billingSource.value).countryCode;
          return country && countryOfUse.value && country !== countryOfUse.value
            ? `This is where you live and pay from. ${countryName(country)} is your home country, not the country of use.`
            : "This is the signer's home address, used for billing.";
        })(),
      })
    : undefined;

  // --- apostille -----------------------------------------------------------
  const apostilleNo = firstMatch(pages, APOSTILLE_NEGATIVE, "apostille");
  const apostilleYes = apostilleNo ? undefined : firstMatch(pages, APOSTILLE_POSITIVE, "apostille");
  let apostille: InferredField<boolean> | undefined;
  if (apostilleNo) {
    apostille = field({
      key: "apostille",
      label: "Apostille",
      value: false,
      status: "inferred",
      evidence: [apostilleNo.evidence],
      explanation: "The document says an apostille is not required.",
    });
  } else if (route?.key === "nie_number_application") {
    apostille = field({
      key: "apostille",
      label: "Apostille",
      value: true,
      status: "inferred",
      evidence: apostilleYes ? [apostilleYes.evidence] : [],
      explanation:
        "The NIE number application always includes an apostille, so Spanish authorities can accept a deed notarised abroad.",
    });
  } else if (apostilleYes) {
    apostille = field({
      key: "apostille",
      label: "Apostille",
      value: true,
      status: "needs_review",
      evidence: [apostilleYes.evidence],
      explanation: "The document mentions an apostille. Please confirm you need one.",
    });
  } else if (route?.key === "signature_notarisation") {
    const home = billingSource ? parseAddress(billingSource.value).countryCode : undefined;
    const abroad = Boolean(home && countryOfUse.value && home !== countryOfUse.value);
    apostille = field({
      key: "apostille",
      label: "Apostille",
      value: false,
      status: abroad ? "needs_review" : "inferred",
      evidence: [],
      explanation: abroad
        ? "The document does not mention an apostille. Authorities often ask for one when a document is used in another country, so check with the receiving authority."
        : "The document does not mention an apostille.",
      requiresConfirmation: false,
    });
  }

  // --- hard copy and shipping ---------------------------------------------
  const hardCopyNo = firstMatch(pages, HARD_COPY_NEGATIVE, "hard-copy");
  const hardCopyYes = hardCopyNo ? undefined : firstMatch(pages, HARD_COPY_POSITIVE, "hard-copy");
  let hardCopy: InferredField<boolean> | undefined;
  if (hardCopyNo) {
    hardCopy = field({
      key: "hardCopy",
      label: "Hard copy",
      value: false,
      status: "inferred",
      evidence: [hardCopyNo.evidence],
      explanation: "The document says a digital copy is enough.",
    });
  } else if (hardCopyYes) {
    hardCopy = field({
      key: "hardCopy",
      label: "Hard copy",
      value: true,
      status: "needs_review",
      evidence: [hardCopyYes.evidence],
      explanation: "The document asks for a physical original. Please confirm you want it shipped.",
    });
  } else if (route?.key === "nie_number_application") {
    hardCopy = field({
      key: "hardCopy",
      label: "Hard copy",
      value: true,
      status: "needs_review",
      evidence: [],
      explanation:
        "The documents do not say it, but an NIE application is normally filed in person with the paper original, so a hard copy is usually needed. Please confirm.",
    });
  } else if (route) {
    hardCopy = field({
      key: "hardCopy",
      label: "Hard copy",
      value: false,
      status: "inferred",
      evidence: [],
      explanation:
        "Nothing in the document asks for a paper original, so the notarised document is delivered digitally. Change this if the receiving authority wants the original.",
      requiresConfirmation: false,
    });
  }

  let shippingAddress: InferredField<string> | undefined;
  if (hardCopy?.value === true) {
    const explicit = firstMatch(pages, SHIPPING_ADDRESS, "shipping");
    const explicitValue = explicit?.match[1]?.replace(/\s+/g, " ").trim();
    const representative = representatives.find((party) => party.address);
    if (explicit && explicitValue && /,/.test(explicitValue)) {
      const start = explicit.match.index + explicit.match[0].indexOf(explicit.match[1] ?? "");
      shippingAddress = field({
        key: "shippingAddress",
        label: "Shipping address",
        value: explicitValue,
        status: "needs_review",
        evidence: [evidenceAt(explicit.page, start, start + (explicit.match[1] ?? "").length, "shipping", 0.85)],
        explanation: "The document names this address for the paper original. Please confirm.",
      });
    } else if (representative?.address) {
      shippingAddress = field({
        key: "shippingAddress",
        label: "Shipping address",
        value: representative.address,
        status: "needs_review",
        evidence: representative.addressEvidence ? [representative.addressEvidence] : [],
        explanation: `${representative.name} is your ${representative.roleLabel?.toLowerCase() ?? "representative"} and will hand in the original, so we suggest shipping it to their address. Please confirm or change it.`,
      });
    } else {
      shippingAddress = field({
        key: "shippingAddress",
        label: "Shipping address",
        value: "",
        status: "missing",
        evidence: [],
        explanation:
          "The documents do not give a full delivery address. Tell us where the paper original should be shipped.",
      });
    }
  }

  // --- what is still open --------------------------------------------------
  const uncertainties: string[] = [];
  if (!readable) {
    uncertainties.push(
      "No text could be read from the uploaded files. Scanned images need OCR, which this prototype does not do.",
    );
  }
  if (countryOfUse.status === "missing") uncertainties.push("The country of use is not stated in the documents.");
  if (countryOfUse.status === "conflict") uncertainties.push("More than one country could be the country of use.");
  if (!primary && readable) uncertainties.push("No signer name was found.");
  if (!email && readable) uncertainties.push("No email address was found for the appointment invitation.");
  if (coSigners.length || ambiguity) uncertainties.push("More than one person may need to join the appointment.");
  if (shippingAddress?.status === "missing") uncertainties.push("A hard copy is likely needed but no delivery address was found.");

  return {
    persona: "upload",
    documents,
    countryOfUse,
    products,
    people,
    billingAddress,
    shippingAddress,
    hardCopy,
    apostille,
    uncertainties,
    documentKinds,
  };
}
