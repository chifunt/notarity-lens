# Architecture

Notarity Lens turns a set of PDFs into a Notarity appointment request. It is
split so that the part that *reads* can be wrong without the booking being
wrong: the reader only proposes facts, a person confirms them, and
deterministic code builds the booking from the confirmed facts.

## Pipeline

| Step | Where | What happens |
|---|---|---|
| 1. Text | `packages/ai/src/reader/pdf-text.ts`, pdf.js | Each page's text layer becomes one string, line breaks kept |
| 2. Reading | `packages/ai/src/reader/reader.ts` | Facts with quotes: country of use, product, signer, contact, addresses, apostille, hard copy |
| 2b. Model (optional) | `apps/api/src/reader.ts`, `packages/ai/src/grounding.ts` | A model's answer is checked quote by quote and completed from step 2 |
| 3. Review | `apps/web/src/features/lens/edits.ts` | The person confirms, corrects, or adds what is missing |
| 4. Route and payload | `packages/notarity/src/form-resolver.ts`, `draft.ts` | The booking form is walked; the payload is built or blockers are returned |
| 5. Price | `packages/notarity/src/price.ts` or Notarity's endpoint | Itemised lines; their sum is `confirmedPrice` |
| 6. Submit | `submissionProblems` in `draft.ts` | The request is validated: timeslot, price, and that every named file is attached once |

Steps 4 and 5 run again after every change the person makes.

## The reader

The reader's main job is to keep countries apart. A country mention is never
counted on its own. It is classified by the words around it:

| Role | Example | Counts towards country of use |
|---|---|---|
| Stated use | "intended for use in Germany" | Strongly |
| Receiving authority | "before the Spanish tax authorities" | Yes |
| Legal context | "incorporated under the laws of Lithuania", "the corporate seat is in Vienna" | Yes |
| Home address | "with domicile at 350 5th Avenue, New York" | No |
| Nationality, birthplace | "of American nationality", "born in Warsaw" | No |
| Language of the document | "the German version shall prevail" | No |

A recognised document type adds its own weight (an NIE application implies
Spain, FlexCo articles imply Austria). The result is one of four states:

- **inferred**: the document states the country of use outright;
- **needs review**: the evidence points to one country, and the person confirms;
- **conflict**: two countries each have a receiving authority;
- **missing**: nothing says where the document will be used. A home address
  alone never fills this in.

People are found the same way, by role: a party described as grantor,
principal or applicant signs; an agent or representative does not, but their
address becomes the suggested delivery address when a paper original is
needed. Further signers in the signature block are reported so they can be
invited to the appointment.

Every quote is cut from the page text by offset, so it is guaranteed to be
on the page it cites. The tests assert this for every sample.

## Grounding a language model

With `LLM_API_KEY` set, the API asks a model for the same structure. The
answer goes through `groundInference`:

1. each cited quote is searched in the documents, ignoring whitespace, case
   and quotation-mark style; the stored quote is the text as printed;
2. a quote that is not found is dropped;
3. a field marked as certain whose quotes were all dropped is downgraded to
   "please confirm", with a note saying its quote could not be found;
4. the country must resolve to an ISO code and the product to a catalogue
   key, otherwise the value is discarded;
5. facts the model left out are filled from the deterministic reader;
6. if the call fails or the output is not usable, the deterministic result
   is returned with a visible note.

## From facts to a booking

`packages/shared/src/catalog.ts` holds the booking form as a tree of
components and conditions, in the shape Notarity's
`GET /booking-form/slug` returns it. `resolveRoute` evaluates that tree twice:
once with the country to learn which products may be picked, and once with
the pick in place to learn what the form adds (`singleProduct`) and which
timeslot label applies. No country or product rule is written anywhere else.

`buildDraft` then either returns a payload that passes the schema, or a list
of blockers, each naming the field the person has to fill in. Typical
blockers: no country of use, a product the country does not offer, no email,
an incomplete delivery address for a hard copy.

Per-product options follow the product definition: an apostille is forced,
offered or not applicable; files go to the product they belong to (the NIE
data form to "NIE Personal Data", everything else to the main product); a
product that requires a file and has none is marked `documentsNotReadyYet`.

## Two runtimes

The web app talks to a `Runtime` (`apps/web/src/features/lens/runtime.ts`):

- **browser**: reading, pricing, timeslots and the demo submit all run on the
  device from the shared packages. This is what a static deployment uses. The
  PDFs are held in memory and never uploaded.
- **api**: the same calls go to the Hono API, which can use a model for
  reading and Notarity staging for prices and timeslots.

The app picks the API when `VITE_API_BASE_URL` is set and `/health` answers,
and falls back to the browser runtime otherwise. When the API offers a model,
the person can still choose the rules reader, and then the reading stays in
the browser even though prices come from the API.

The API has two entry points over one Hono app: `server.ts` for Node and
`worker.ts` for Cloudflare Workers. The Worker adds the limits a public
deployment needs. `/api/infer` never fails because of them: over a limit, or
with more text than the model is given, it answers with the rule-based
reading and says so.

## Showing evidence on the PDF

`PdfEvidenceViewer` renders pages with pdf.js and overlays one rectangle per
text run a quote touches (`highlight.ts`). Quotes are matched with whitespace
removed, because a sentence is broken differently in the PDF than in the
extracted text. Where a quote starts or ends inside a run, the cut is placed
by measuring the text in a font of the same family.

## What is deliberately not here

- No real submit: see "Limits" in the README.
- No OCR.
- No accounts or stored documents. A booking in progress lives in the
  browser tab's session storage; uploaded PDF bytes live in memory only.
