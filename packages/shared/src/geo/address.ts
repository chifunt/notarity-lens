import { countryCodeFromText } from "./countries.js";

export type ParsedAddress = {
  address: string;
  zipCode: string;
  city: string;
  stateProvince: string;
  countryCode?: string;
};

// Postal codes as they are written in the countries the gazetteer covers:
// 10118, 08013, 100-0005, 1012 AB, EC2A 1HP, M5J 2G2, LT-44148, 12345-6789.
const POSTAL_CODE =
  /(?<![\p{L}\p{N}])(?:[A-Z]\d[A-Z]\s?\d[A-Z]\d|[A-Z]{1,2}\d[A-Z\d]?\s*\d[A-Z]{2}|[A-Z]{2}-\d{4,5}|\d{4}\s?[A-Z]{2}(?![\p{L}])|\d{3}-\d{4}|\d{5}-\d{4}|\d{4,5})(?![\p{L}\p{N}])/u;

const STATE_CODE = /(?<![\p{L}])[A-Z]{2}(?![\p{L}])/u;

function tidy(value: string) {
  // Full stops stay: "Savanorių pr." and "Kauno apskr." are abbreviations.
  return value.replace(/\s+/g, " ").replace(/^[\s,;]+|[\s,;]+$/g, "");
}

/**
 * Splits a one-line postal address into the fields the booking payload needs.
 *
 * Works right-to-left, because the end of an address is the regular part:
 * country, then the segment carrying the postal code (which usually also holds
 * the city or the state), then whatever is left is the street.
 */
export function parseAddress(value: unknown): ParsedAddress {
  const empty: ParsedAddress = { address: "", zipCode: "", city: "", stateProvince: "" };
  if (typeof value !== "string" || !tidy(value)) return empty;

  const parts = tidy(value)
    .replace(/(?<=\p{L}{4})\.$/u, "")
    .split(",")
    .map(tidy)
    .filter(Boolean);

  let countryCode: string | undefined;
  const last = parts.at(-1);
  if (last) {
    const direct = countryCodeFromText(last);
    if (direct && !/^[A-Za-z]{2}$/.test(last)) {
      countryCode = direct;
      parts.pop();
    } else if (direct && parts.length > 2) {
      // A bare two-letter tail ("…, Barcelona, ES") is a country only when
      // the address has enough other segments to carry city and street.
      countryCode = direct;
      parts.pop();
    }
  }

  let zipCode = "";
  let city = "";
  let stateProvince = "";

  // Look for the postal code from the end; the street segment (index 0) is
  // searched last so a house number is not mistaken for a postal code.
  let zipIndex = -1;
  for (let index = parts.length - 1; index >= 0; index -= 1) {
    const match = parts[index]?.match(POSTAL_CODE);
    if (!match) continue;
    if (index === 0 && parts.length > 1) continue;
    zipIndex = index;
    zipCode = match[0];
    let rest = tidy((parts[index] ?? "").replace(match[0], " "));
    const state = rest.match(STATE_CODE);
    if (state && rest.length <= 3) {
      stateProvince = state[0];
      rest = "";
    } else if (state && new RegExp(`\\s${state[0]}$`).test(rest)) {
      stateProvince = state[0];
      rest = tidy(rest.slice(0, -2));
    }
    if (rest) city = rest;
    parts.splice(index, 1);
    break;
  }

  if (zipIndex !== -1 && !city) {
    // "Kaunas, 44148, Kauno apskr." – city sits before the code, region after.
    const after = parts[zipIndex];
    const before = zipIndex > 0 ? parts[zipIndex - 1] : undefined;
    if (before && zipIndex - 1 > 0) {
      city = before;
      parts.splice(zipIndex - 1, 1);
      if (after && !stateProvince) {
        stateProvince = after;
        parts.splice(zipIndex - 1, 1);
      }
    } else if (after) {
      city = after;
      parts.splice(zipIndex, 1);
    } else if (before && parts.length > 1) {
      city = before;
      parts.splice(zipIndex - 1, 1);
    }
  }

  if (zipIndex === -1 && parts.length > 1) {
    city = parts.pop() ?? "";
  } else if (zipIndex === -1 && parts.length === 1 && countryCode) {
    // "Barcelona, Spain": a place, not a street.
    city = parts.pop() ?? "";
  }

  if (!stateProvince && parts.length > 1) {
    const tail = parts.at(-1) ?? "";
    if (/^[A-Z]{2}$/.test(tail)) {
      stateProvince = tail;
      parts.pop();
    }
  }

  return {
    address: parts.join(", "),
    zipCode,
    city,
    stateProvince,
    countryCode,
  };
}

/** True when the address is complete enough to bill or ship to. */
export function isCompleteAddress(parsed: ParsedAddress) {
  return Boolean(parsed.address && parsed.city && parsed.countryCode);
}
