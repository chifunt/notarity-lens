import { describe, expect, it } from "vitest";
import { quoteRects, type PageTextItem } from "./highlight";

const identity = [1, 0, 0, -1, 0, 800];
const run = (str: string, x: number, y: number): PageTextItem => ({
  str,
  transform: [10, 0, 0, 10, x, y],
  width: str.length * 5,
  height: 10,
});

describe("quoteRects", () => {
  const items = [
    run("before the Spanish tax", 100, 700),
    run(" ", 210, 700),
    run("authorities, including", 100, 685),
  ];

  it("marks a quote that continues on the next line with one box per line", () => {
    const rects = quoteRects(items, "Spanish tax authorities", identity, 1);
    expect(rects).toHaveLength(2);
    // "before the " is 11 of 22 characters: the first box starts halfway.
    expect(rects[0]!.left).toBeCloseTo(100 + 55 - 1);
    expect(rects[0]!.width).toBeCloseTo(55 + 2);
    // Second line: "authorities" is the first 11 of 22 characters.
    expect(rects[1]!.left).toBeCloseTo(99);
    expect(rects[1]!.width).toBeCloseTo(57);
    expect(rects[1]!.top).toBeGreaterThan(rects[0]!.top);
  });

  it("ignores case, spacing and quotation mark style", () => {
    expect(quoteRects([run("the “Grantor”  agrees", 0, 0)], 'THE "grantor" agrees', identity, 1)).toHaveLength(1);
  });

  it("returns nothing for text that is not on the page", () => {
    expect(quoteRects(items, "Italian tax authorities", identity, 1)).toEqual([]);
  });

  it("uses the caller's text measurement to cut inside a run", () => {
    // A measure where "i" is thin: the cut point moves left accordingly.
    const measure = (text: string) => [...text].reduce((sum, char) => sum + (char === "i" ? 1 : 3), 0);
    const [rect] = quoteRects([run("iiii wide", 0, 0)], "wide", identity, 1, measure);
    const whole = measure("iiii wide");
    expect(rect!.left).toBeCloseTo((45 * measure("iiii ")) / whole - 1);
  });
});
