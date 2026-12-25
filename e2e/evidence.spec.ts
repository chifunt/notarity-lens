import { expect, test } from "@playwright/test";
import { field, next, openSample, pickFirstSlot, setField } from "./helpers";

const caption = (page: import("@playwright/test").Page) => page.getByTestId("evidence-caption");

test("each step marks its own passages, and a selected passage names the fact it backs", async ({ page }) => {
  await openSample(page, "Joshua Timms");
  const highlights = page.locator(".lens-pdf-highlight");
  await expect(highlights.first()).toBeVisible();

  // The country step's quotes are marked strongly; the addresses only faintly.
  expect(await page.locator(".lens-pdf-highlight[data-focus]").count()).toBeGreaterThanOrEqual(3);
  expect(await page.locator(".lens-pdf-highlight:not([data-focus])").count()).toBeGreaterThanOrEqual(2);
  await expect(caption(page)).toContainText("Read for this step");

  // A passage picked on the page says which fact it is behind.
  await page.getByRole("button", { name: /^Cited text: 350 5th Avenue/ }).first().click();
  await expect(caption(page)).toContainText("Home address");

  // Stepping goes through this step's passages only.
  await page.getByRole("button", { name: "Next passage" }).click();
  await expect(caption(page)).toContainText("Country of use");
  await expect(page.locator(".lens-pdf-highlight-active").first()).toBeVisible();

  // The other countries carry their quotes too.
  const others = page.getByRole("region", { name: "Also in your documents" });
  await others.getByRole("button", { name: /Show "Carrer de Mallorca/ }).click();
  await expect(caption(page)).toContainText("Delivery address");

  // Zoom makes the page wider than the panel.
  const pageBox = page.locator("[data-page-number='1']");
  const before = (await pageBox.boundingBox())!.width;
  await page.getByRole("button", { name: "Zoom in" }).click();
  await expect(page.getByTestId("zoom-level")).toHaveText("150%");
  await expect.poll(async () => (await pageBox.boundingBox())!.width).toBeGreaterThan(before * 1.4);
});

test("the appointment step opens on the passages it needs, across documents", async ({ page }) => {
  await openSample(page, "Joshua Timms");
  await next(page, "Confirm Spain").click();
  await next(page).click();

  // Both documents hold passages for this step; the tabs say how many.
  await expect(page.getByRole("tab", { name: /nie-personal-details.*passage/ })).toBeVisible();
  await field(page, "participantEmail").getByRole("button", { name: /joshua\.timms@example\.com/ }).click();
  await expect(page.getByRole("tab", { name: /nie-personal-details/ })).toHaveAttribute("aria-selected", "true");
  await expect(caption(page)).toContainText("Email");
});

test("a typed email that cannot be used is named as such, not as missing", async ({ page }) => {
  await openSample(page, "Robert Stevens");
  await next(page, "Confirm Lithuania").click();
  await next(page).click();
  await pickFirstSlot(page);

  await setField(page, "participantEmail", "robert.stevens@example");
  await expect(field(page, "participantEmail")).toContainText("looks incomplete");
  await expect(next(page, "Review booking")).toBeDisabled();
  await setField(page, "participantEmail", "robert.stevens@example.com");
  await expect(field(page, "participantEmail")).not.toContainText("looks incomplete");
});

test.describe("on a phone", () => {
  test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

  test("a quote leads to the page and back to its fact, with the actions on one row", async ({ page }) => {
    await openSample(page, "Joshua Timms");

    // The action bar stays one compact row.
    const confirm = next(page, "Confirm Spain");
    const bar = (await confirm.boundingBox())!;
    expect(bar.height).toBeLessThan(56);
    expect(bar.x + bar.width).toBeLessThanOrEqual(390);

    await page.getByRole("button", { name: /Show "Spanish tax authorities"/ }).click();
    await expect(caption(page)).toContainText("Country of use");
    await expect(caption(page)).toBeInViewport();

    await page.getByRole("button", { name: /^Back to the detail: Country of use/ }).click();
    await expect(field(page, "countryOfUse")).toBeInViewport();
  });

  test("the review keeps the main action on one line", async ({ page }) => {
    await openSample(page, "Amara Okafor");
    await next(page, /^Confirm/).click();
    await next(page).click();
    await pickFirstSlot(page);
    await next(page, "Review booking").click();
    const create = next(page, "Create booking request");
    await expect(create).toBeVisible();
    expect((await create.boundingBox())!.height).toBeLessThan(56);
  });
});
