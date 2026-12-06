/**
 * The sample cases. Each is a set of real PDFs under public/samples that goes
 * through the same pipeline as an upload: nothing about a case is
 * pre-computed. `shows` says what the case is there to demonstrate.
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
    scenario: "Lives in New York, needs a Spanish NIE, and the original goes to Barcelona.",
    shows: "Three countries, and only one decides the booking",
    files: ["nie-power-of-attorney-joshua-timms.pdf", "nie-personal-details-joshua-timms.pdf"],
  },
  {
    id: "robert",
    name: "Robert Stevens",
    scenario: "Power of attorney for a shareholders' meeting in Vilnius.",
    shows: "No email or phone in the document, so Lens asks for them",
    files: ["special-power-of-attorney-robert-stevens.pdf"],
  },
  {
    id: "elizabeth",
    name: "Elizabeth Midgley",
    scenario: "Founding an Austrian FlexCo from London with a co-founder.",
    shows: "A second signer who has to join the appointment",
    files: ["gesellschaftsvertrag-midgley-tech-eu-flexco.pdf"],
  },
  {
    id: "sofia",
    name: "Sofia Rossi",
    scenario: "One letter for a Spanish bank and the Italian tax office.",
    shows: "Two authorities in two countries: you choose",
    files: ["authorisation-letter-sofia-rossi.pdf"],
  },
  {
    id: "noah",
    name: "Noah Chen",
    scenario: "An affidavit that never says where it will be used.",
    shows: "No country of use: asked for, never guessed",
    files: ["affidavit-of-single-status-noah-chen.pdf"],
  },
  {
    id: "kenji",
    name: "Kenji Tanaka",
    scenario: "An NIE power of attorney from Tokyo, without its data form.",
    shows: "A required companion form is missing",
    files: ["nie-power-of-attorney-kenji-tanaka.pdf"],
  },
  {
    id: "amara",
    name: "Amara Okafor",
    scenario: "A specimen signature for the commercial register in Berlin.",
    shows: "Everything is stated: the shortest path",
    files: ["signature-specimen-amara-okafor.pdf"],
  },
];

export function sampleFileUrl(sampleId: string, filename: string) {
  return `${import.meta.env.BASE_URL}samples/${sampleId}/${filename}`;
}
