import { DOCUMENT_KIND_LABELS, type DocumentKind } from "@notarity-lens/ai";
import { countryName, parseAddress, productById, productByKey } from "@notarity-lens/shared";
import type { AppointmentPayload, InferredField, LensFixture, Timeslot } from "./types";

export function formatCountry(value: unknown) {
  return typeof value === "string" && value ? countryName(value) : "Not known yet";
}

export function formatProductName(productId: string) {
  return productById(productId)?.title ?? productId;
}

export function formatProductKey(key: unknown) {
  return typeof key === "string" && key ? (productByKey(key)?.title ?? key) : "Not chosen yet";
}

export function formatBooleanChoice(value: unknown) {
  return value === true ? "Yes, needed" : value === false ? "Not needed" : "Not decided";
}

export function formatFieldValue(field: InferredField) {
  if (field.value === "" || field.value === undefined || field.value === null) return "Not provided";
  if (field.key === "countryOfUse") return formatCountry(field.value);
  if (typeof field.value === "boolean") return formatBooleanChoice(field.value);
  if (field.key === "recommendedProduct" || field.key === "requiredCompanionDocument") {
    return formatProductKey(field.value);
  }
  return String(field.value);
}

export function formatDocumentKind(kind: string | undefined) {
  return DOCUMENT_KIND_LABELS[(kind ?? "other") as DocumentKind] ?? DOCUMENT_KIND_LABELS.other;
}

export function formatDocumentSize(size: number) {
  if (size >= 1_000_000) return `${(size / 1_000_000).toFixed(1)} MB`;
  if (size >= 1_000) return `${(size / 1_000).toFixed(1)} KB`;
  return `${size} B`;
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

export function formatParticipants(payload: AppointmentPayload) {
  return payload.participants.map((participant) => participant.email).join(", ");
}

export function slotDayKey(slot: Timeslot, timeZone: string) {
  return new Intl.DateTimeFormat("en-CA", { timeZone, dateStyle: "short" }).format(
    new Date(slot.startTime),
  );
}

export function formatSlotDay(slot: Timeslot, timeZone: string) {
  return new Intl.DateTimeFormat("en-GB", {
    timeZone,
    weekday: "short",
    day: "numeric",
    month: "short",
  }).format(new Date(slot.startTime));
}

export function formatSlotTime(slot: Timeslot, timeZone: string) {
  return new Intl.DateTimeFormat("en-GB", {
    timeZone,
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(slot.startTime));
}

export function formatSlot(slot: Timeslot, timeZone: string) {
  return `${formatSlotDay(slot, timeZone)} at ${formatSlotTime(slot, timeZone)}`;
}
