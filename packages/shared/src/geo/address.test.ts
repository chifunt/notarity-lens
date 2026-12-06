import { describe, expect, it } from "vitest";
import { isCompleteAddress, parseAddress } from "./address.js";
import { countryCodeFromText, countryName } from "./countries.js";

describe("parseAddress", () => {
  it.each([
    [
      "350 5th Avenue, New York, NY 10118, USA",
      { address: "350 5th Avenue", city: "New York", stateProvince: "NY", zipCode: "10118", countryCode: "US" },
    ],
    [
      "Carrer de Mallorca 401, 08013 Barcelona, Spain",
      { address: "Carrer de Mallorca 401", city: "Barcelona", stateProvince: "", zipCode: "08013", countryCode: "ES" },
    ],
    [
      "Savanorių pr. 120, Kaunas, 44148, Kauno apskr., Lithuania",
      { address: "Savanorių pr. 120", city: "Kaunas", stateProvince: "Kauno apskr.", zipCode: "44148", countryCode: "LT" },
    ],
    [
      "14 Finsbury Square, London EC2A 1HP, United Kingdom",
      { address: "14 Finsbury Square", city: "London", stateProvince: "", zipCode: "EC2A 1HP", countryCode: "GB" },
    ],
    [
      "Prinsengracht 263, 1016 GV Amsterdam, Netherlands",
      { address: "Prinsengracht 263", city: "Amsterdam", stateProvince: "", zipCode: "1016 GV", countryCode: "NL" },
    ],
    [
      "2-1 Marunouchi, Chiyoda-ku, Tokyo 100-0005, Japan",
      { address: "2-1 Marunouchi, Chiyoda-ku", city: "Tokyo", stateProvince: "", zipCode: "100-0005", countryCode: "JP" },
    ],
    [
      "88 Harbour Street, Toronto, ON M5J 2G2, Canada",
      { address: "88 Harbour Street", city: "Toronto", stateProvince: "ON", zipCode: "M5J 2G2", countryCode: "CA" },
    ],
    [
      "Via Torino 15, 20123 Milano, Italy.",
      { address: "Via Torino 15", city: "Milano", stateProvince: "", zipCode: "20123", countryCode: "IT" },
    ],
  ])("splits %s", (input, expected) => {
    expect(parseAddress(input)).toEqual(expected);
    expect(isCompleteAddress(parseAddress(input))).toBe(true);
  });

  it("treats a place without a street as incomplete", () => {
    const parsed = parseAddress("Barcelona, Spain");
    expect(parsed).toMatchObject({ address: "", city: "Barcelona", countryCode: "ES" });
    expect(isCompleteAddress(parsed)).toBe(false);
  });

  it("returns empty fields for nothing", () => {
    expect(parseAddress(undefined)).toEqual({ address: "", zipCode: "", city: "", stateProvince: "" });
  });
});

describe("countries", () => {
  it("resolves names, native spellings and codes", () => {
    expect(countryCodeFromText("Spain")).toBe("ES");
    expect(countryCodeFromText("españa")).toBe("ES");
    expect(countryCodeFromText("U.S.A.")).toBe("US");
    expect(countryCodeFromText("the Netherlands")).toBe("NL");
    expect(countryCodeFromText("at")).toBe("AT");
    expect(countryCodeFromText("Atlantis")).toBeUndefined();
    expect(countryName("LT")).toBe("Lithuania");
  });
});
