import {
  bookingFormFixture,
  productFixtures,
  type BookingForm,
  type BookingFormComponent,
  type ProductFixture,
} from "@notarity-lens/shared";
import { evaluateCondition, type Condition } from "./condition-engine.js";

export type FormState = {
  destinationCountry?: string;
  products?: Array<{ id: string }>;
  hardCopy?: { hardCopy: boolean };
  [key: string]: unknown;
};

export type ResolvedBookingForm = {
  /** Every component the form shows for this state, in page order. */
  visible: BookingFormComponent[];
  /** Tags of the product pickers that are shown. */
  productTags: string[];
  /** Products the form adds by itself (`singleProduct`). */
  autoProductIds: string[];
  /** Opaque timeslot label of the shown `timeSlots` component. */
  timeslotLabel?: string;
  /** Whether the form asks for shipping details. */
  asksShipping: boolean;
};

function walk(
  components: BookingFormComponent[],
  state: FormState,
  visible: BookingFormComponent[],
) {
  for (const component of components) {
    if (component.type !== "condition") {
      visible.push(component);
      continue;
    }

    const passes = evaluateCondition(
      {
        condition: component.condition,
        compare: component.compare,
        value: component.value,
      } as Condition,
      state,
    );
    walk(passes ? (component.components ?? []) : (component.elseComponents ?? []), state, visible);
  }
}

/**
 * Evaluates the booking form for one state of the answers: which components
 * are shown once every `condition` has been applied.
 */
export function resolveBookingForm(
  state: FormState,
  form: BookingForm = bookingFormFixture,
): ResolvedBookingForm {
  const visible: BookingFormComponent[] = [];
  for (const page of form.pages) walk(page.components, state, visible);

  const productTags = visible
    .filter((component) => component.type === "productPicker")
    .flatMap((component) => (component.props?.tags as string[] | undefined) ?? []);
  const autoProductIds = visible
    .filter((component) => component.type === "singleProduct")
    .flatMap((component) =>
      typeof component.props?._product === "string" ? [component.props._product] : [],
    );
  const timeslotLabel = visible.find((component) => component.type === "timeSlots")?.props
    ?.timeslotLabel as string | undefined;

  return {
    visible,
    productTags: [...new Set(productTags)],
    autoProductIds: [...new Set(autoProductIds)],
    timeslotLabel,
    asksShipping: visible.some((component) => component.type === "shippingDetails"),
  };
}

export type BookingRoute = {
  destinationCountry: string;
  /** Products the person may pick for this country. */
  availableProducts: ProductFixture[];
  /** The picked product followed by the ones the form adds by itself. */
  products: ProductFixture[];
  autoAddedProductIds: string[];
  timeslotLabel?: string;
  /** False when the wanted product is not offered for this country. */
  offered: boolean;
};

/**
 * Finds the booking route for a country and a wanted product by asking the
 * form twice: once to learn what may be picked, then again with the pick in
 * place to learn what the form adds and which timeslot label applies.
 */
export function resolveRoute(
  destinationCountry: string,
  productId: string | undefined,
  form: BookingForm = bookingFormFixture,
  catalog: ProductFixture[] = productFixtures,
): BookingRoute {
  const open = resolveBookingForm({ destinationCountry, products: [] }, form);
  const availableProducts = catalog.filter(
    (product) => product.tag !== undefined && open.productTags.includes(product.tag),
  );
  const picked = availableProducts.find((product) => product.id === productId);

  const withPick = resolveBookingForm(
    { destinationCountry, products: picked ? [{ id: picked.id }] : [] },
    form,
  );
  const autoAdded = withPick.autoProductIds.flatMap((id) => {
    const product = catalog.find((candidate) => candidate.id === id);
    return product ? [product] : [];
  });

  return {
    destinationCountry,
    availableProducts,
    products: picked ? [picked, ...autoAdded] : [],
    autoAddedProductIds: autoAdded.map((product) => product.id),
    timeslotLabel: withPick.timeslotLabel,
    offered: Boolean(picked),
  };
}
