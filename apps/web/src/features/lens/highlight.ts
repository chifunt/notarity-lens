/**
 * Places a cited quote on a rendered PDF page.
 *
 * pdf.js gives a page's text as positioned runs. A quote is matched against
 * the runs with all whitespace removed, because the same sentence is broken
 * differently in the PDF (lines, kerned fragments) than in the extracted
 * text. Each run the quote touches yields one rectangle; a run touched only
 * partly is cut where its characters fall, using `measure` when the caller
 * can measure text and plain character counts otherwise.
 */

/** The part of a pdf.js text item this needs. */
export type PageTextItem = {
  str: string;
  /** Text-space matrix [a, b, c, d, e, f]. */
  transform: number[];
  /** Run width in text space (unscaled). */
  width: number;
  height: number;
  fontName?: string;
};

/** Width of `text` in any unit; only ratios within one run are used. */
export type MeasureText = (text: string, item: PageTextItem) => number;

export type QuoteRect = { left: number; top: number; width: number; height: number };

type Position = { item: number; char: number };

function fold(char: string) {
  if ("“”„«»".includes(char)) return '"';
  if ("‘’".includes(char)) return "'";
  return char.toLowerCase();
}

function compact(value: string) {
  let out = "";
  for (const char of value) if (!/\s/.test(char)) out += fold(char);
  return out;
}

/** Every non-whitespace character of the page with the run it belongs to. */
function index(items: PageTextItem[]) {
  let text = "";
  const positions: Position[] = [];
  items.forEach((item, itemIndex) => {
    for (let char = 0; char < item.str.length; char += 1) {
      const value = item.str[char] ?? "";
      if (/\s/.test(value)) continue;
      text += fold(value);
      positions.push({ item: itemIndex, char });
    }
  });
  return { text, positions };
}

function multiply(m1: number[], m2: number[]) {
  return [
    m1[0]! * m2[0]! + m1[2]! * m2[1]!,
    m1[1]! * m2[0]! + m1[3]! * m2[1]!,
    m1[0]! * m2[2]! + m1[2]! * m2[3]!,
    m1[1]! * m2[2]! + m1[3]! * m2[3]!,
    m1[0]! * m2[4]! + m1[2]! * m2[5]! + m1[4]!,
    m1[1]! * m2[4]! + m1[3]! * m2[5]! + m1[5]!,
  ];
}

/**
 * Rectangles, in CSS pixels of the rendered page, covering `quote`.
 * Returns an empty list when the quote is not on this page.
 */
export function quoteRects(
  items: PageTextItem[],
  quote: string,
  viewportTransform: number[],
  scale: number,
  measure: MeasureText = (text) => text.length,
): QuoteRect[] {
  const needle = compact(quote);
  if (needle.length < 2 || !items.length) return [];

  const { text, positions } = index(items);
  const start = text.indexOf(needle);
  if (start === -1) return [];

  // First and last touched character per run.
  const spans = new Map<number, { from: number; to: number }>();
  for (let offset = start; offset < start + needle.length; offset += 1) {
    const position = positions[offset];
    if (!position) continue;
    const span = spans.get(position.item);
    if (span) span.to = position.char;
    else spans.set(position.item, { from: position.char, to: position.char });
  }

  const rects: QuoteRect[] = [];
  for (const [itemIndex, span] of spans) {
    const item = items[itemIndex];
    if (!item || !item.str.length) continue;
    const matrix = multiply(viewportTransform, item.transform);
    const fontHeight = Math.hypot(matrix[2]!, matrix[3]!) || item.height * scale;
    const runWidth = item.width * scale;
    const whole = measure(item.str, item) || item.str.length;
    const from = measure(item.str.slice(0, span.from), item) / whole;
    const to = measure(item.str.slice(0, span.to + 1), item) / whole;
    rects.push({
      left: matrix[4]! + runWidth * from - 1,
      top: matrix[5]! - fontHeight * 0.92,
      width: runWidth * (to - from) + 2,
      height: fontHeight * 1.18,
    });
  }
  return rects;
}
