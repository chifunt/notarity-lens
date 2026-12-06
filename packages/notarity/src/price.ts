import {
  bookingFormFixture,
  productFixtures,
  type AppointmentPayload,
  type BookingForm,
  type PriceLine,
  type ProductFixture,
} from "@notarity-lens/shared";

export function totalNetCents(lines: PriceLine[]) {
  return lines.reduce((sum, line) => sum + (line.net ?? 0), 0);
}

/** `confirmedPrice` as Notarity expects it: the sum of all `net`, in euros. */
export function confirmedPriceFromLines(lines: PriceLine[]) {
  return totalNetCents(lines) / 100;
}

/**
 * Offline stand-in for `POST /appointment-requests/price`.
 *
 * It answers in the endpoint's own shape (line items in cents) from the
 * offline catalogue, so the demo can show a receipt without credentials. With
 * a live Notarity connection this function is not used: the endpoint's answer
 * is authoritative.
 */
export function priceLinesForPayload(
  payload: AppointmentPayload,
  catalog: ProductFixture[] = productFixtures,
  form: BookingForm = bookingFormFixture,
): PriceLine[] {
  const lines: PriceLine[] = [];
  let identifier = 0;

  for (const selection of payload.products) {
    identifier += 1;
    const product = catalog.find((candidate) => candidate.id === selection.id);
    const net = product?.baseFee ?? 0;
    lines.push({
      name: product?.title ?? selection.id,
      _product: selection.id,
      amount: 1,
      pricePerUnit: net,
      net,
      identifier,
      pricingEnabled: true,
    });

    if (selection.apostille === true && product && product.apostillePrice > 0) {
      lines.push({
        name: `${product.title} - Apostille`,
        _product: selection.id,
        amount: 1,
        pricePerUnit: product.apostillePrice,
        net: product.apostillePrice,
        identifier,
        pricingEnabled: true,
      });
    }
  }

  if (payload.hardCopy.hardCopy) {
    identifier += 1;
    lines.push({
      name: "Hard Copy (including shipping)",
      amount: 1,
      pricePerUnit: form.options.shippingFee,
      net: form.options.shippingFee,
      identifier,
      pricingEnabled: true,
    });
    if (payload.hardCopy.expressShipping) {
      lines.push({
        name: "Express shipping",
        amount: 1,
        pricePerUnit: form.options.expressShippingFee,
        net: form.options.expressShippingFee,
        identifier,
        pricingEnabled: true,
      });
    }
  }

  return lines;
}

export function formatEuro(amount: number) {
  return new Intl.NumberFormat("en-AT", {
    style: "currency",
    currency: "EUR",
    maximumFractionDigits: amount % 1 === 0 ? 0 : 2,
  }).format(amount);
}
