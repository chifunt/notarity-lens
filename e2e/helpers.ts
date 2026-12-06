import { expect, type Page } from "@playwright/test";

/** Loads a sample case and waits until its documents have been read. */
export async function openSample(page: Page, name: string) {
  await page.goto("/");
  await page.getByRole("button", { name: `Try the ${name} sample` }).click();
  await expect(page.getByRole("region", { name: "What we found" })).toBeVisible();
}

export async function toEvidence(page: Page) {
  await page.getByRole("button", { name: "Review what we found" }).click();
  await expect(page.getByRole("heading", { name: "Check what we read" })).toBeVisible();
}

/** The card of one fact, by its field key. */
export function field(page: Page, key: string) {
  return page.locator(`[data-field="${key}"]`);
}

/** Edits a fact on the current screen: a typed value or a select choice. */
export async function setField(page: Page, key: string, value: string) {
  const card = field(page, key);
  await card.getByRole("button", { name: /^(Edit|Add|Choose|Decide)/ }).click();
  const select = card.locator("select");
  if (await select.count()) await select.selectOption({ label: value });
  else await card.locator("input").fill(value);
  await card.getByRole("button", { name: "Save" }).click();
  await expect(card.getByRole("button", { name: "Save" })).toHaveCount(0);
}

export function total(page: Page) {
  return page.getByTestId("price-total");
}

/** Picks the first offered appointment time. */
export async function pickFirstSlot(page: Page) {
  const slot = page.getByRole("radiogroup", { name: "Time" }).getByRole("radio").first();
  await slot.click();
  await expect(slot).toHaveAttribute("aria-checked", "true");
}

/** Reads the booking payload shown in the preview on the current screen. */
export async function shownPayload(page: Page) {
  await page.getByRole("button", { name: "Show payload" }).click();
  return JSON.parse((await page.locator("pre").innerText()) || "{}") as {
    destinationCountry: string;
    confirmedPrice: number;
    products: Array<{ id: string; apostille: boolean | null; files: string[]; documentsNotReadyYet: boolean }>;
    participants: Array<{ email: string; client: boolean }>;
    timeslots: string[];
    hardCopy: { hardCopy: boolean };
    billingDetails: Record<string, string>;
    shippingDetails?: Record<string, string>;
  };
}
