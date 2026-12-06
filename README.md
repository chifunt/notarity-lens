# Notarity Lens

**Upload the document you need notarised. Lens reads it, shows you where every
detail comes from, and turns it into the right notary booking.**

Built for [Notarity](https://notarity.com)'s challenge at START Hack Vienna
2026 and finished afterwards into a working demo. It is a prototype, not an
official Notarity product, and it never creates a real booking.

![Walkthrough: two PDFs become a priced NIE booking](docs/media/walkthrough.gif)

## The problem

Notarity already made the notary appointment remote. The confusing part is
what comes before it. The booking form asks for a "destination country", a
product, apostille and hard-copy options, and most people cannot answer those
with confidence, even though the answers are sitting in the document they are
holding.

The worst of these is the country. One page of a power of attorney can name
three countries that mean three different things:

- Joshua **lives** in the United States,
- his document will be **used** in Spain,
- and the paper original is **shipped** to Barcelona.

Only the second one decides the booking. Pick the wrong one and you book the
wrong product at the wrong price.

## What Lens does

| | |
|---|---|
| ![Evidence marked on the PDF](docs/media/03-evidence.png) | **Reads the document and shows its evidence.** Every detail is tied to the passage it was read from, marked on the PDF itself. Select a quote and the page scrolls to it. |
| ![Three countries, three roles](docs/media/04-country.png) | **Separates the countries by role.** Where you live, where the document is used, where the original goes. A home address is never taken as the country of use. |
| ![The route from the booking form](docs/media/05-route.png) | **Builds the route from Notarity's own form rules.** An NIE application for Spain automatically brings the companion form, the apostille and the right file under each product. |
| ![Missing country is asked for](docs/media/11-missing-country.png) | **Asks instead of guessing.** If the document does not say where it will be used, or points to two countries, Lens says so and waits for you. |

Then it prices the booking line by line, lets you pick an appointment, and
shows the exact request that would go to Notarity before you create it.

## Try it

```bash
pnpm install
pnpm dev:web
```

Open <http://localhost:5173> and pick a sample case, or drop in your own PDF.
That is the whole setup: no API key and no server. In this mode the documents
are read in your browser and never leave it.

Seven sample cases ship with the app. Each is a set of fictional PDFs that
goes through exactly the same pipeline as an upload; nothing is pre-computed.

| Sample | What it shows |
|---|---|
| Joshua Timms | Three countries on one page, two documents, apostille and hard copy: EUR 580 |
| Robert Stevens | A simple route where the document has no email or phone, so Lens asks for exactly those |
| Elizabeth Midgley | A bilingual FlexCo deed with a second signer who has to join the appointment |
| Sofia Rossi | Two receiving authorities in two countries: a conflict the person resolves |
| Noah Chen | No country of use in the document: asked for, not guessed from the address |
| Kenji Tanaka | An NIE application uploaded without its required companion form |
| Amara Okafor | Everything stated in the document: the shortest path to a booking |

## How it works

```mermaid
flowchart LR
  PDF["PDFs"] --> Text["Text per page<br/>(pdf.js)"]
  Text --> Reader["Reader<br/>proposes facts + quotes"]
  Reader --> Review["Person confirms<br/>or corrects"]
  Review --> Draft["Booking form walk<br/>route + payload"]
  Draft --> Price["Price"]
  Price --> Submit["Validated request"]
```

The design rule is a hard line between **reading** and **booking**.

**Reading proposes.** The reader turns page text into facts, each with the
exact quote behind it. The default reader is deterministic and runs in the
browser. It classifies every country mention by the words around it
(nationality, home address, receiving authority, registered seat), finds the
signer among the parties, and recognises the document type. Optionally the API
can ask a language model instead; its answer is then *grounded*: every quote
it cites is looked up in the document, quotes that are not there are thrown
away, a field left without a real quote goes back to the person for review,
and gaps are filled from the deterministic reader.

**Booking decides.** Nothing Notarity-specific comes from the reader. Product
ids, the product the form adds by itself, the timeslot label, per-product
toggles and file-to-product mapping all come from walking a declarative copy
of Notarity's booking form with its own condition operators. A correction by
the person changes the facts, and the payload is rebuilt from the facts, so a
changed country can never leave a stale product or price behind.

More detail is in [docs/architecture.md](docs/architecture.md).

### Layout

| Path | What it is |
|---|---|
| `apps/web` | React + Vite app: the nine-step flow, the PDF evidence viewer, the browser runtime |
| `apps/api` | Optional Hono API: model reading with grounding, live prices and timeslots |
| `packages/ai` | The deterministic reader, quote grounding, the model prompt |
| `packages/notarity` | Condition engine, booking-form walk, payload builder, offline pricing and timeslots |
| `packages/shared` | Schemas, the product catalogue and booking form, country and address utilities |
| `e2e` | Browser tests that take every sample from PDF to booking |

## Running with the API

The API is optional. It adds two things the browser cannot do safely:

```bash
cp .env.example .env   # then fill in what you want to use
pnpm dev               # API on :8787, web on :5173
```

- **A language model as reader.** Set `LLM_API_KEY`, `LLM_BASE_URL` and
  `LLM_MODEL` for any OpenAI-compatible endpoint. If the model fails or
  returns junk, the API falls back to the deterministic reader and says so.
- **Live prices and timeslots.** Set `MOCK_NOTARITY=false` and the staging
  credentials to price through Notarity's own endpoint instead of the bundled
  price list.

The header of the app always says which reader and which data are in use.

## Tests

```bash
pnpm test        # 91 unit and API tests
pnpm test:e2e    # 10 browser tests against the production build (uses local Chrome)
pnpm read:pdf path/to/file.pdf   # see what the reader finds in any PDF
```

The reader is tested against the sample PDFs themselves, including a check
that every quote it cites really is on the page it cites. The payload builder
is tested against Notarity's documented reference booking (the NIE case must
come out at EUR 580 with the documented product ids and options).

## Limits, stated plainly

- **Not a real booking.** Creating an appointment request on Notarity's
  staging system sends real emails, so the prototype stops one step short: it
  builds and validates the exact request and shows it. Nothing is sent.
- **Text PDFs only.** Scanned documents need OCR, which is not included. Lens
  says so when a file has no text layer.
- **One booking form.** The catalogue is the challenge's
  `start-vienna-hackathon` form: three bookable products. Prices that were not
  in the challenge material (apostille on a signature notarisation, express
  shipping) are illustrative.
- **The rule-based reader knows a limited set of document shapes**: powers of
  attorney, NIE forms, FlexCo articles, affidavits, authorisations, in English
  with some German and Spanish. Outside that it falls back to asking.
- **The language-model path is tested with recorded answers**, not against a
  live provider.
- Lens gives no legal advice and does not promise that an authority will
  accept a document.

## Background

The project started as a hackathon entry. That version walked a polished path
over pre-written fixture data; this version replaced the fixtures with a
pipeline that actually reads the documents. The commit history has the full
story.

The sample documents are fictional and were written for this project.
Notarity's name and logo belong to Notarity and are used here to show the
prototype in the context it was built for.

## License

[MIT](LICENSE)
