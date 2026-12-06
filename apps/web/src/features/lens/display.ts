import { countryName, parseAddress, productById, productByKey } from "@notarity-lens/shared";
import type { InferredField, LensFixture, Timeslot } from "./types";

export function formatCountry(value: unknown) {
  return typeof value === "string" && value ? countryName(value) : "Not known yet";
}

export function formatProductName(productId: string) {
  return productById(productId)?.title ?? productId;
}

function formatProductKey(key: unknown) {
  return typeof key === "string" && key ? (productByKey(key)?.title ?? key) : "Not chosen yet";
}

export function formatBooleanChoice(value: unknown) {
  return value === true ? "Yes" : value === false ? "No" : "Not decided";
}

export function formatFieldValue(field: InferredField) {
  if (field.value === "" || field.value === undefined || field.value === null) return "Missing";
  if (field.key === "countryOfUse") return formatCountry(field.value);
  if (typeof field.value === "boolean") return formatBooleanChoice(field.value);
  if (field.key === "recommendedProduct" || field.key === "requiredCompanionDocument") {
    return formatProductKey(field.value);
  }
  return String(field.value);
}

type AddressLike = {
  address?: unknown;
  city?: unknown;
  countryCode?: unknown;
  stateProvince?: unknown;
  zipCode?: unknown;
};

export function formatAddress(details: AddressLike | undefined) {
  if (!details) return "Not provided";
  return [
    details.address,
    [details.zipCode, details.city].filter(Boolean).join(" "),
    details.stateProvince,
    details.countryCode ? countryName(String(details.countryCode)) : undefined,
  ]
    .filter(Boolean)
    .join(", ");
}

/** Country of the address the person lives at, as far as it can be read. */
export function homeCountry(fixture: LensFixture) {
  return (
    fixture.payload?.billingDetails.countryCode ??
    parseAddress(fixture.inference.billingAddress?.value).countryCode
  );
}

export function shippingCountry(fixture: LensFixture) {
  if (fixture.inference.hardCopy?.value !== true) return undefined;
  return (
    fixture.payload?.shippingDetails?.countryCode ??
    parseAddress(fixture.inference.shippingAddress?.value).countryCode
  );
}

/** Appointment times are shown in the visitor's own time zone. */
export const localZone = Intl.DateTimeFormat().resolvedOptions().timeZone || "Europe/Vienna";

const slotFormat = (options: Intl.DateTimeFormatOptions, locale = "en-GB") =>
  new Intl.DateTimeFormat(locale, { timeZone: localZone, ...options });

export function slotDayKey(slot: Timeslot) {
  return slotFormat({ dateStyle: "short" }, "en-CA").format(new Date(slot.startTime));
}

export function formatSlotDay(slot: Timeslot) {
  return slotFormat({ weekday: "short", day: "numeric", month: "short" }).format(new Date(slot.startTime));
}

export function formatSlotTime(slot: Timeslot) {
  return slotFormat({ hour: "2-digit", minute: "2-digit" }).format(new Date(slot.startTime));
}

export function formatSlot(slot: Timeslot) {
  return `${formatSlotDay(slot)} at ${formatSlotTime(slot)}`;
}
