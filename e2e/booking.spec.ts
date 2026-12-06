import { resolve } from "node:path";
import { expect, test } from "@playwright/test";
import { field, next, openSample, pickFirstSlot, setField, shownRequest, total } from "./helpers";

const NIE_APPLICATION = "UpEJ7raQEKQKFhWn12r2";
const NIE_PERSONAL_DATA = "xK5IkgPX1LTYdWLFzW8X";
const SIGNATURE = "ujwBkZleJLPEzByCnPCS";
const FLEXCO = "S3N2zyJENFE0vTjrKTZn";

test("Joshua: two PDFs become a priced, valid NIE booking", async ({ page }) => {
  await openSample(page, "Joshua Timms");

  // Country: the cited passages are marked on the PDF itself.
  await expect(field(page, "countryOfUse")).toContainText("Spain");
  await expect(page.locator(".lens-pdf-highlight").first()).toBeVisible();
  expect(await page.locator(".lens-pdf-highlight").count()).toBeGreaterThanOrEqual(6);
  await page.getByRole("button", { name: /Show "Spanish tax authorities"/ }).click();
  await expect(page.locator(".lens-pdf-highlight-active").first()).toBeVisible();

  // Three countries, named for what they are.
  const others = page.getByRole("region", { name: "Also in your documents" });
  await expect(others).toContainText("You live inUnited States");
  await expect(others).toContainText("The hard copy is sent toSpain");
  await expect(total(page)).toHaveText("€ 580");
  await next(page, "Confirm Spain").click();

  // Notarisation: the companion product is added by the booking form.
  const booking = page.getByRole("region", { name: "Your booking for Spain" });
  await expect(booking).toContainText("NIE Personal Data");
  await expect(booking).toContainText("Added by the booking form");
  await expect(field(page, "apostille").getByRole("radio")).toHaveCount(0);
  await next(page).click();

  // Appointment: no review without a time. A quote from the second document
  // switches the viewer to that document.
  await expect(next(page, "Review booking")).toBeDisabled();
  await field(page, "participantEmail").getByRole("button", { name: /joshua\.timms@example\.com/ }).click();
  await expect(page.getByRole("tab", { name: /nie-personal-details/ })).toHaveAttribute("aria-selected", "true");
  await expect(page.locator(".lens-pdf-highlight-active").first()).toBeVisible();
  await pickFirstSlot(page);
  await next(page, "Review booking").click();

  // Review and create.
  await expect(page.getByRole("heading", { name: "Review your booking" })).toBeVisible();
  await expect(page.getByRole("region", { name: "Still needed" })).toHaveCount(0);
  for (const line of ["NIE number application", "NIE Personal Data", "Hard Copy (including shipping)"]) {
    await expect(page.getByRole("region", { name: "Price" })).toContainText(line);
  }
  const request = await shownRequest(page);
  expect(request.destinationCountry).toBe("ES");
  expect(request.confirmedPrice).toBe(580);
  expect(request.products).toMatchObject([
    { id: NIE_APPLICATION, apostille: true, files: ["nie-power-of-attorney-joshua-timms.pdf"] },
    { id: NIE_PERSONAL_DATA, apostille: null, files: ["nie-personal-details-joshua-timms.pdf"] },
  ]);
  expect(request.billingDetails).toMatchObject({ city: "New York", stateProvince: "NY", countryCode: "US" });
  expect(request.shippingDetails).toMatchObject({ city: "Barcelona", zipCode: "08013", countryCode: "ES" });
  expect(request.timeslots).toHaveLength(1);

  await next(page, "Create booking request").click();
  await expect(page.getByRole("heading", { name: "Booking request ready" })).toBeVisible();
  await expect(page.getByText("the hard copy is sent to Barcelona")).toBeVisible();
  await expect(page.getByText(/Reference demo_/)).toBeVisible();
});

test("Robert: the documents lack contact details, so Lens asks for exactly those", async ({ page }) => {
  await openSample(page, "Robert Stevens");
  await expect(field(page, "countryOfUse")).toContainText("Lithuania");
  await expect(total(page)).toHaveText("–");
  await next(page, "Confirm Lithuania").click();
  await next(page).click();

  // The step cannot be left while its facts are missing, and the bar says why.
  await pickFirstSlot(page);
  await expect(next(page, "Review booking")).toBeDisabled();
  await expect(page.getByText("Add the signer's email.")).toBeVisible();
  await setField(page, "participantEmail", "robert.stevens@example.com");
  await expect(page.getByText("Add a phone number.")).toBeVisible();
  await setField(page, "participantPhone", "+370 600 12345");
  await expect(field(page, "participantPhone")).toContainText("+37060012345");
  await expect(total(page)).toHaveText("€ 120");
  await next(page, "Review booking").click();

  const request = await shownRequest(page);
  expect(request.products).toMatchObject([{ id: SIGNATURE, apostille: false }]);
  expect(request.hardCopy.hardCopy).toBe(false);
  expect(request.shippingDetails).toBeUndefined();
  expect(request.billingDetails).toMatchObject({ city: "Kaunas", zipCode: "44148", countryCode: "LT" });
  await expect(next(page, "Create booking request")).toBeEnabled();
});

test("Noah: a missing country of use is asked for, never taken from the home address", async ({ page }) => {
  await openSample(page, "Noah Chen");
  await expect(field(page, "countryOfUse")).toContainText("Missing");
  await expect(field(page, "countryOfUse")).toContainText("home address in Canada");
  await expect(next(page)).toBeDisabled();
  await expect(total(page)).toHaveText("–");

  await setField(page, "countryOfUse", "Germany");
  await expect(total(page)).toHaveText("€ 120");
  await expect(next(page, "Confirm Germany")).toBeEnabled();
});

test("Sofia: two receiving authorities are a conflict the person resolves", async ({ page }) => {
  await openSample(page, "Sofia Rossi");
  const country = field(page, "countryOfUse");
  await expect(country).toContainText("authorities in both Spain and Italy");
  await expect(next(page)).toBeDisabled();

  await country.getByRole("button", { name: "Italy", exact: true }).click();
  await expect(country).toContainText("Changed by you");
  await expect(next(page, "Confirm Italy")).toBeEnabled();
});

test("Kenji: the missing NIE companion form is noticed and carried into the booking", async ({ page }) => {
  await openSample(page, "Kenji Tanaka");
  await next(page, "Confirm Spain").click();
  await expect(field(page, "requiredCompanionDocument")).toContainText("not among your documents");
  await expect(page.getByText("Document to hand in later")).toBeVisible();
  await next(page).click();
  await pickFirstSlot(page);
  await next(page, "Review booking").click();

  const request = await shownRequest(page);
  expect(request.products[1]).toMatchObject({ id: NIE_PERSONAL_DATA, documentsNotReadyYet: true, files: [] });
  expect(request.shippingDetails).toMatchObject({ city: "Valencia", countryCode: "ES" });
});

test("Elizabeth: a second signer found in the deed joins the appointment", async ({ page }) => {
  await openSample(page, "Elizabeth Midgley");
  await next(page, "Confirm Austria").click();
  await expect(page.getByRole("region", { name: "Your booking for Austria" })).toContainText("FlexCo");
  // A FlexCo deed has no apostille or hard copy to decide.
  await expect(field(page, "apostille")).toHaveCount(0);
  await expect(field(page, "hardCopy")).toHaveCount(0);
  await next(page).click();

  await expect(page.getByText("Sophie Gruber also signs.")).toBeVisible();
  await page.getByLabel("Email of another signer").fill("sophie.gruber@example.com");
  await page.getByRole("button", { name: "Add signer" }).click();
  await setField(page, "participantEmail", "elizabeth@example.com");
  await setField(page, "participantPhone", "+44 7911 123456");
  await pickFirstSlot(page);
  await next(page, "Review booking").click();

  const request = await shownRequest(page);
  expect(request.destinationCountry).toBe("AT");
  expect(request.products).toMatchObject([{ id: FLEXCO, apostille: null }]);
  expect(request.participants).toEqual([
    { email: "elizabeth@example.com", client: true, supervisor: false },
    { email: "sophie.gruber@example.com", client: false, supervisor: false },
  ]);
});

test("a correction is checked against the booking form, and the price follows", async ({ page }) => {
  await openSample(page, "Joshua Timms");

  // An NIE application cannot be booked for Germany.
  await setField(page, "countryOfUse", "Germany");
  await expect(total(page)).toHaveText("–");
  await next(page, "Confirm Germany").click();
  await expect(field(page, "recommendedProduct")).toContainText("Available: Signature notarisation");
  await expect(next(page)).toBeDisabled();

  await setField(page, "recommendedProduct", "Signature notarisation");
  await expect(field(page, "requiredCompanionDocument")).toHaveCount(0);
  // Signature notarisation with apostille and hard copy, from the demo price list.
  await expect(total(page)).toHaveText("€ 240");

  await setField(page, "hardCopy", "No");
  await expect(field(page, "shippingAddress")).toHaveCount(0);
  await setField(page, "apostille", "No");
  await expect(total(page)).toHaveText("€ 120");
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
  await expect(field(page, "countryOfUse")).toContainText("Germany");
  await expect(field(page, "countryOfUse")).toContainText("names Germany as the country of use");
  await expect(page.locator(".lens-pdf-highlight").first()).toBeVisible();
  await next(page, "Confirm Germany").click();
  await expect(field(page, "apostille").getByRole("radio", { name: "No" })).toHaveAttribute("aria-checked", "true");
});

test("a booking in progress survives a reload", async ({ page }) => {
  await openSample(page, "Amara Okafor");
  await next(page, "Confirm Germany").click();
  await next(page).click();
  await page.reload();
  await expect(page.getByRole("heading", { name: "Who signs, and when" })).toBeVisible();
  await expect(field(page, "participant")).toContainText("Amara Okafor");
  await expect(page.locator(".lens-pdf-highlight").first()).toBeVisible();

  // The start page offers the way back in.
  await page.getByRole("link", { name: "Notarity" }).click();
  await page.getByRole("link", { name: /Amara Okafor is in progress/ }).click();
  await expect(page.getByRole("heading", { name: "Where will the document be used?" })).toBeVisible();
});

test("steps without a booking point back to the start", async ({ page }) => {
  await page.goto("/#/review");
  await expect(page.getByRole("heading", { name: "No documents yet" })).toBeVisible();
  await page.getByRole("link", { name: "Choose a document" }).click();
  await expect(page.getByRole("heading", { name: "Book a notary from your document" })).toBeVisible();
});
