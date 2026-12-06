/**
 * The demo cases. Each one is a set of real PDFs under public/samples that
 * goes through exactly the same pipeline as an upload: nothing about a case
 * is pre-computed. `shows` says what the case is there to demonstrate.
 */
export type SampleCase = {
  id: string;
  name: string;
  scenario: string;
  shows: string;
  files: string[];
};

export const sampleCases: SampleCase[] = [
  {
    id: "joshua",
    name: "Joshua Timms",
    scenario: "Lives in New York, needs a Spanish NIE, original goes to Barcelona.",
    shows: "Three countries on one page, two documents, apostille and hard copy",
    files: ["nie-power-of-attorney-joshua-timms.pdf", "nie-personal-details-joshua-timms.pdf"],
  },
  {
    id: "robert",
    name: "Robert Stevens",
    scenario: "Power of attorney for a shareholders' meeting in Vilnius.",
    shows: "Simple route; the document has no email or phone, so Lens asks",
    files: ["special-power-of-attorney-robert-stevens.pdf"],
  },
  {
    id: "elizabeth",
    name: "Elizabeth Midgley",
    scenario: "Founding an Austrian FlexCo from London with a co-founder.",
    shows: "Bilingual deed; a second signer has to join the appointment",
    files: ["gesellschaftsvertrag-midgley-tech-eu-flexco.pdf"],
  },
  {
    id: "sofia",
    name: "Sofia Rossi",
    scenario: "One letter for a Spanish bank and the Italian tax office.",
    shows: "Two receiving authorities: Lens refuses to pick a country for you",
    files: ["authorisation-letter-sofia-rossi.pdf"],
  },
  {
    id: "noah",
    name: "Noah Chen",
    scenario: "Affidavit of single status that never says where it will be used.",
    shows: "Missing country of use is asked for, not guessed from the address",
    files: ["affidavit-of-single-status-noah-chen.pdf"],
  },
  {
    id: "kenji",
    name: "Kenji Tanaka",
    scenario: "NIE power of attorney from Tokyo, uploaded without its data form.",
    shows: "Lens notices the required companion document is missing",
    files: ["nie-power-of-attorney-kenji-tanaka.pdf"],
  },
  {
    id: "amara",
    name: "Amara Okafor",
    scenario: "Specimen signature for the commercial register in Berlin.",
    shows: "Everything stated in the document: the shortest path to a booking",
    files: ["signature-specimen-amara-okafor.pdf"],
  },
];

export function sampleFileUrl(sampleId: string, filename: string) {
  return `${import.meta.env.BASE_URL}samples/${sampleId}/${filename}`;
}
