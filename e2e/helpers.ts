import { expect, type Page } from "@playwright/test";

/** Loads a sample case and waits until its documents have been read. */
export async function openSample(page: Page, name: string) {
  await page.goto("/");
  await page.getByRole("button", { name: `Try the ${name} sample` }).click();
  await expect(page.getByRole("heading", { name: "Where will the document be used?" })).toBeVisible();
}

/** The block of one fact, by its field key. */
export function field(page: Page, key: string) {
  return page.locator(`[data-field="${key}"]`);
}

/** Edits a fact on the current step: a typed value, a choice, or Yes/No. */
export async function setField(page: Page, key: string, value: string) {
  const block = field(page, key);
  const yesNo = block.getByRole("radio", { name: value, exact: true });
  if (await yesNo.count()) {
    await yesNo.click();
    await expect(yesNo).toHaveAttribute("aria-checked", "true");
    return;
  }
  await block.getByRole("button", { name: /^(Edit|Add|Choose)/ }).click();
  const select = block.locator("select");
  if (await select.count()) {
    await select.selectOption({ label: value });
  } else {
    await block.locator("input").fill(value);
    await block.getByRole("button", { name: "Save" }).click();
  }
  await expect(block.locator("select, input")).toHaveCount(0);
}

/** The step's main action in the bottom bar. */
export function next(page: Page, name: string | RegExp = "Continue") {
  return page.getByRole("button", { name });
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

/** Reads the appointment request shown on the current screen. */
export async function shownRequest(page: Page) {
  await page.getByRole("button", { name: "Show the request sent to Notarity" }).click();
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
