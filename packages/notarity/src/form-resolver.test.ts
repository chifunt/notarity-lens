import { describe, expect, it } from "vitest";
import {
  AT_TIMESLOT_LABEL,
  ELIZABETH_FLEXCO_PRODUCT_ID,
  JOSHUA_NIE_APPLICATION_PRODUCT_ID,
  JOSHUA_NIE_PERSONAL_DATA_PRODUCT_ID,
  NON_AT_TIMESLOT_LABEL,
  ROBERT_POWER_OF_ATTORNEY_PRODUCT_ID,
} from "@notarity-lens/shared";
import { evaluateCondition, getByPath } from "./condition-engine.js";
import { resolveBookingForm, resolveRoute } from "./form-resolver.js";

describe("condition engine", () => {
  it("reads nested values through arrays", () => {
    const state = { products: [{ id: "a" }, { id: "b" }] };
    expect(getByPath(state, "products.id")).toEqual(["a", "b"]);
    expect(getByPath({ hardCopy: { hardCopy: true } }, "hardCopy.hardCopy")).toBe(true);
  });

  it("supports every operator the booking form uses", () => {
    const state = {
      destinationCountry: "ES",
      products: [{ id: JOSHUA_NIE_APPLICATION_PRODUCT_ID }],
      hardCopy: { hardCopy: true },
    };
    expect(evaluateCondition({ condition: "ISDEFINED", compare: "destinationCountry" }, state)).toBe(true);
    expect(evaluateCondition({ condition: "ISDEFINED", compare: "missing" }, state)).toBe(false);
    expect(evaluateCondition({ condition: "EQUAL", compare: "destinationCountry", value: "ES" }, state)).toBe(true);
    expect(evaluateCondition({ condition: "INCLUDES", compare: "destinationCountry", value: ["AT"] }, state)).toBe(false);
    expect(
      evaluateCondition(
        { condition: "INTERSECTS", compare: "products.id", value: [JOSHUA_NIE_APPLICATION_PRODUCT_ID] },
        state,
      ),
    ).toBe(true);
    expect(evaluateCondition({ condition: "ISTRUE", compare: "hardCopy.hardCopy" }, state)).toBe(true);
  });
});

describe("booking form walk", () => {
  it("shows no product picker until a country is chosen", () => {
    expect(resolveBookingForm({}).productTags).toEqual([]);
  });

  it("offers only Austrian products for Austria, with the Austrian timeslot label", () => {
    const route = resolveRoute("AT", ELIZABETH_FLEXCO_PRODUCT_ID);
    expect(route.availableProducts.map((product) => product.id)).toEqual([ELIZABETH_FLEXCO_PRODUCT_ID]);
    expect(route.timeslotLabel).toBe(AT_TIMESLOT_LABEL);
    expect(route.offered).toBe(true);
  });

  it("adds NIE Personal Data by itself once the NIE application is picked for Spain", () => {
    const route = resolveRoute("ES", JOSHUA_NIE_APPLICATION_PRODUCT_ID);
    expect(route.products.map((product) => product.id)).toEqual([
      JOSHUA_NIE_APPLICATION_PRODUCT_ID,
      JOSHUA_NIE_PERSONAL_DATA_PRODUCT_ID,
    ]);
    expect(route.autoAddedProductIds).toEqual([JOSHUA_NIE_PERSONAL_DATA_PRODUCT_ID]);
    expect(route.timeslotLabel).toBe(NON_AT_TIMESLOT_LABEL);
  });

  it("does not add the companion for a plain signature notarisation in Spain", () => {
    const route = resolveRoute("ES", ROBERT_POWER_OF_ATTORNEY_PRODUCT_ID);
    expect(route.products.map((product) => product.id)).toEqual([ROBERT_POWER_OF_ATTORNEY_PRODUCT_ID]);
  });

  it("offers only the general product everywhere else", () => {
    const route = resolveRoute("LT", ROBERT_POWER_OF_ATTORNEY_PRODUCT_ID);
    expect(route.availableProducts.map((product) => product.id)).toEqual([
      ROBERT_POWER_OF_ATTORNEY_PRODUCT_ID,
    ]);
    expect(route.offered).toBe(true);
  });

  it("reports a product that the country does not offer", () => {
    const route = resolveRoute("DE", JOSHUA_NIE_APPLICATION_PRODUCT_ID);
    expect(route.offered).toBe(false);
    expect(route.products).toEqual([]);
  });

  it("asks for shipping details only when a hard copy is wanted", () => {
    expect(resolveBookingForm({ destinationCountry: "ES", hardCopy: { hardCopy: true } }).asksShipping).toBe(true);
    expect(resolveBookingForm({ destinationCountry: "ES", hardCopy: { hardCopy: false } }).asksShipping).toBe(false);
  });
});
