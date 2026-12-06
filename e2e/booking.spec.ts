import { resolve } from "node:path";
import { expect, test } from "@playwright/test";
import { field, openSample, pickFirstSlot, setField, shownPayload, toEvidence, total } from "./helpers";

const NIE_APPLICATION = "UpEJ7raQEKQKFhWn12r2";
const NIE_PERSONAL_DATA = "xK5IkgPX1LTYdWLFzW8X";
const SIGNATURE = "ujwBkZleJLPEzByCnPCS";
const FLEXCO = "S3N2zyJENFE0vTjrKTZn";

test("Joshua: two PDFs become a priced, valid NIE booking", async ({ page }) => {
  await openSample(page, "Joshua Timms");
  const found = page.getByRole("region", { name: "What we found" });
  await expect(found).toContainText("Spain");
  await expect(found).toContainText("NIE number application");
  await expect(found).toContainText("Joshua Timms");

  // Evidence: the cited passages are marked on the PDF itself.
  await toEvidence(page);
  await expect(page.locator(".lens-pdf-highlight").first()).toBeVisible();
  expect(await page.locator(".lens-pdf-highlight").count()).toBeGreaterThanOrEqual(6);
  await page.getByRole("button", { name: /Show "Spanish tax authorities"/ }).first().click();
  await expect(page.locator(".lens-pdf-highlight-active").first()).toBeVisible();

  // A quote from the second document switches the viewer to that document.
  await field(page, "participantEmail").getByRole("button", { name: /joshua\.timms@example\.com/ }).click();
  await expect(page.getByRole("tab", { name: /nie-personal-details/ })).toHaveAttribute("aria-selected", "true");
  await expect(page.locator(".lens-pdf-highlight-active").first()).toBeVisible();
  await page.getByRole("button", { name: "Continue" }).click();

  // Country: three roles, three different answers.
  await expect(page.getByRole("heading", { name: "Where will this notarised document be used?" })).toBeVisible();
  const roles = page.locator("article").filter({ hasText: /Country of use|Where you live|Where the original is sent/ });
  await expect(roles.nth(0)).toContainText("Spain");
  await expect(roles.nth(1)).toContainText("United States");
  await expect(roles.nth(2)).toContainText("Spain");
  await page.getByRole("button", { name: "Confirm Spain" }).click();

  // Route: the companion product is added by the booking form.
  await expect(page.getByRole("heading", { name: "Your route for Spain" })).toBeVisible();
  await expect(page.getByText("Added automatically")).toBeVisible();
  await expect(total(page)).toHaveText("€ 580");
  await page.getByRole("button", { name: "Confirm route" }).click();

  // Cost.
  await expect(page.getByRole("heading", { name: "Cost and next steps" })).toBeVisible();
  for (const line of ["NIE number application", "NIE Personal Data", "Hard Copy (including shipping)"]) {
    await expect(page.getByRole("region", { name: "Price" })).toContainText(line);
  }
  await expect(page.getByText("The paper original is shipped to Barcelona")).toBeVisible();
  await page.getByRole("button", { name: "Choose an appointment" }).click();

  // Appointment: nothing can be reviewed without a time.
  await expect(page.getByRole("button", { name: "Review booking" })).toBeDisabled();
  await pickFirstSlot(page);
  await page.getByRole("button", { name: "Review booking" }).click();

  // Review and submit.
  await expect(page.getByRole("heading", { name: "Check your answers" })).toBeVisible();
  await expect(page.getByRole("region", { name: "Still needed" })).toHaveCount(0);
  const payload = await shownPayload(page);
  expect(payload.destinationCountry).toBe("ES");
  expect(payload.confirmedPrice).toBe(580);
  expect(payload.products).toMatchObject([
    { id: NIE_APPLICATION, apostille: true, files: ["nie-power-of-attorney-joshua-timms.pdf"] },
    { id: NIE_PERSONAL_DATA, apostille: null, files: ["nie-personal-details-joshua-timms.pdf"] },
  ]);
  expect(payload.billingDetails).toMatchObject({ city: "New York", stateProvince: "NY", countryCode: "US" });
  expect(payload.shippingDetails).toMatchObject({ city: "Barcelona", zipCode: "08013", countryCode: "ES" });
  expect(payload.timeslots).toHaveLength(1);

  await page.getByRole("button", { name: "Create demo booking request" }).click();
  await expect(page.getByRole("heading", { name: "Demo booking request ready" })).toBeVisible();
  await expect(page.getByText(/^demo_/)).toBeVisible();
});

test("Robert: the documents lack contact details, so Lens asks for exactly those", async ({ page }) => {
  await openSample(page, "Robert Stevens");
  await toEvidence(page);

  await expect(field(page, "countryOfUse")).toContainText("Lithuania");
  await expect(field(page, "participantEmail")).toContainText("Add the signer's email address");
  await expect(field(page, "participantPhone")).toContainText("Add a phone number");

  await setField(page, "participantEmail", "robert.stevens@example.com");
  await setField(page, "participantPhone", "+370 600 12345");
  await expect(field(page, "participantPhone")).toContainText("+37060012345");
  await expect(field(page, "participantEmail")).not.toContainText("Add the signer's email address");

  await page.getByRole("button", { name: "Continue" }).click();
  await expect(total(page)).toHaveText("€ 120");
  await page.getByRole("button", { name: "Confirm Lithuania" }).click();
  await page.getByRole("button", { name: "Confirm route" }).click();
  await page.getByRole("button", { name: "Choose an appointment" }).click();
  await pickFirstSlot(page);
  await page.getByRole("button", { name: "Review booking" }).click();

  const payload = await shownPayload(page);
  expect(payload.products).toMatchObject([{ id: SIGNATURE, apostille: false }]);
  expect(payload.hardCopy.hardCopy).toBe(false);
  expect(payload.shippingDetails).toBeUndefined();
  expect(payload.billingDetails).toMatchObject({ city: "Kaunas", zipCode: "44148", countryCode: "LT" });
  await expect(page.getByRole("button", { name: "Create demo booking request" })).toBeEnabled();
});

test("Noah: a missing country of use is asked for, never taken from the home address", async ({ page }) => {
  await openSample(page, "Noah Chen");
  await expect(page.getByRole("region", { name: "What we found" })).toContainText("Not known yet");
  await toEvidence(page);
  await page.getByRole("button", { name: "Continue" }).click();

  await expect(field(page, "countryOfUse")).toContainText("Canada as a home address");
  await expect(page.getByRole("button", { name: "Continue" })).toBeDisabled();
  await expect(page.getByRole("region", { name: "Price" })).toContainText("Not priced yet");

  await setField(page, "countryOfUse", "Germany");
  await expect(total(page)).toHaveText("€ 120");
  await expect(page.getByRole("button", { name: "Confirm Germany" })).toBeEnabled();
});

test("Sofia: two receiving authorities are a conflict the person resolves", async ({ page }) => {
  await openSample(page, "Sofia Rossi");
  await toEvidence(page);
  const country = field(page, "countryOfUse");
  await expect(country).toContainText("Needs attention");
  await expect(country).toContainText("both Spain and Italy");
  await expect(country).toContainText("Choose which country will receive");

  await setField(page, "countryOfUse", "Italy");
  await expect(country).toContainText("Edited by you");
  await expect(country).not.toContainText("Choose which country will receive");
});

test("Kenji: the missing NIE companion form is noticed and carried into the booking", async ({ page }) => {
  await openSample(page, "Kenji Tanaka");
  await toEvidence(page);
  await expect(field(page, "requiredCompanionDocument")).toContainText("not among the uploaded documents");
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByRole("button", { name: "Confirm Spain" }).click();

  await expect(page.getByText("Document still to be handed in")).toBeVisible();
  await page.getByRole("button", { name: "Confirm route" }).click();
  await page.getByRole("button", { name: "Choose an appointment" }).click();
  await pickFirstSlot(page);
  await page.getByRole("button", { name: "Review booking" }).click();

  const payload = await shownPayload(page);
  expect(payload.products[1]).toMatchObject({ id: NIE_PERSONAL_DATA, documentsNotReadyYet: true, files: [] });
  expect(payload.shippingDetails).toMatchObject({ city: "Valencia", countryCode: "ES" });
});

test("Elizabeth: a second signer found in the deed joins the appointment", async ({ page }) => {
  await openSample(page, "Elizabeth Midgley");
  await toEvidence(page);
  await expect(field(page, "participantAmbiguity")).toContainText("Sophie Gruber");
  await setField(page, "participantEmail", "elizabeth@example.com");
  await setField(page, "participantPhone", "+44 7911 123456");
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByRole("button", { name: "Confirm Austria" }).click();
  await expect(page.getByRole("heading", { name: "Your route for Austria" })).toBeVisible();
  await page.getByRole("button", { name: "Confirm route" }).click();
  await page.getByRole("button", { name: "Choose an appointment" }).click();

  await expect(page.getByText("Your document also names Sophie Gruber")).toBeVisible();
  await page.getByLabel("Email of another signer").fill("sophie.gruber@example.com");
  await page.getByRole("button", { name: "Add signer" }).click();
  await pickFirstSlot(page);
  await page.getByRole("button", { name: "Review booking" }).click();

  const payload = await shownPayload(page);
  expect(payload.destinationCountry).toBe("AT");
  expect(payload.products).toMatchObject([{ id: FLEXCO, apostille: null }]);
  expect(payload.participants).toEqual([
    { email: "elizabeth@example.com", client: true, supervisor: false },
    { email: "sophie.gruber@example.com", client: false, supervisor: false },
  ]);
});

test("a correction is checked against the booking form, and the price follows", async ({ page }) => {
  await openSample(page, "Joshua Timms");
  await toEvidence(page);
  await page.getByRole("button", { name: "Continue" }).click();

  // An NIE application cannot be booked for Germany.
  await setField(page, "countryOfUse", "Germany");
  await expect(page.getByRole("region", { name: "Price" })).toContainText("not offered for this country");
  await page.getByRole("button", { name: "Confirm Germany" }).click();

  await expect(field(page, "recommendedProduct")).toContainText("Available here: Signature notarisation");
  await setField(page, "recommendedProduct", "Signature notarisation");
  await expect(field(page, "requiredCompanionDocument")).toHaveCount(0);
  // Signature notarisation with apostille and hard copy, from the demo price list.
  await expect(total(page)).toHaveText("€ 240");

  await setField(page, "hardCopy", "Not needed");
  await setField(page, "apostille", "Not needed");
  await expect(total(page)).toHaveText("€ 120");
  await expect(field(page, "shippingAddress")).toHaveCount(1);
});

test("an uploaded PDF goes through the same pipeline, and other files are refused", async ({ page }) => {
  const samples = resolve(import.meta.dirname, "../apps/web/public/samples");
  await page.goto("/");

  await page.getByTestId("pdf-input").setInputFiles({
    name: "notes.txt",
    mimeType: "text/plain",
    buffer: Buffer.from("not a pdf"),
  });
  await expect(page.getByRole("alert")).toContainText("Only PDF files can be read");

  await page.getByTestId("pdf-input").setInputFiles(resolve(samples, "amara/signature-specimen-amara-okafor.pdf"));
  await page.getByRole("button", { name: "Read 1 document" }).click();
  const found = page.getByRole("region", { name: "What we found" });
  await expect(found).toContainText("Germany");
  await expect(found).toContainText("Amara Okafor");

  await toEvidence(page);
  await expect(field(page, "countryOfUse")).toContainText("Found in document");
  await expect(field(page, "apostille")).toContainText("Not needed");
  await expect(page.locator(".lens-pdf-highlight").first()).toBeVisible();
});

test("a booking in progress survives a reload", async ({ page }) => {
  await openSample(page, "Amara Okafor");
  await toEvidence(page);
  await page.reload();
  await expect(page.getByRole("heading", { name: "Check what we read" })).toBeVisible();
  await expect(field(page, "participant")).toContainText("Amara Okafor");
  await expect(page.locator(".lens-pdf-highlight").first()).toBeVisible();
});

test("steps without a booking point back to the start", async ({ page }) => {
  await page.goto("/#/lens/review");
  await expect(page.getByRole("heading", { name: "No documents loaded yet" })).toBeVisible();
  await page.getByRole("link", { name: "Go to the start" }).click();
  await expect(page.getByRole("heading", { name: "Upload your document" })).toBeVisible();
});
