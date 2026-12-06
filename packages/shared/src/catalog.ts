import {
  AT_TIMESLOT_LABEL,
  AUSTRIA_PRODUCT_TAG,
  ELIZABETH_FLEXCO_PRODUCT_ID,
  GENERIC_PRODUCT_TAG,
  JOSHUA_NIE_APPLICATION_PRODUCT_ID,
  JOSHUA_NIE_PERSONAL_DATA_PRODUCT_ID,
  NON_AT_TIMESLOT_LABEL,
  NOTARITY_BOOKING_FORM_ID,
  NOTARITY_BOOKING_FORM_SLUG,
  ROBERT_POWER_OF_ATTORNEY_PRODUCT_ID,
  SPAIN_NIE_PRODUCT_TAG,
} from "./constants.js";
import type { BookingForm, ProductFixture } from "./schemas.js";

/**
 * Offline copy of the products behind the `start-vienna-hackathon` booking
 * form, as documented by Notarity for the START Hack Vienna 2026 challenge.
 *
 * Ids, tags, base fees and the shipping fee are the documented staging values.
 * The apostille fee of the signature notarisation and the express shipping
 * fee were not part of the challenge material and are illustrative figures:
 * in live mode the price always comes from Notarity's pricing endpoint, never
 * from this list.
 */
export const productFixtures: ProductFixture[] = [
  {
    id: JOSHUA_NIE_APPLICATION_PRODUCT_ID,
    key: "nie_number_application",
    tag: SPAIN_NIE_PRODUCT_TAG,
    title: "NIE number application",
    description:
      "Power of attorney for a Spanish foreigner identity number, notarised and apostilled.",
    baseFee: 55000,
    apostilleRequired: true,
    showApostille: true,
    apostillePrice: 0,
    showFileUpload: true,
    fileUploadRequired: true,
    showProofOfRepresentation: false,
    hardCopySupported: true,
    instantNotarisationSupported: false,
  },
  {
    id: JOSHUA_NIE_PERSONAL_DATA_PRODUCT_ID,
    key: "nie_personal_data",
    title: "NIE Personal Data",
    description: "The personal data form that accompanies every NIE application.",
    baseFee: 0,
    apostilleRequired: false,
    showApostille: false,
    apostillePrice: 0,
    showFileUpload: true,
    fileUploadRequired: true,
    showProofOfRepresentation: false,
    hardCopySupported: false,
    instantNotarisationSupported: false,
  },
  {
    id: ROBERT_POWER_OF_ATTORNEY_PRODUCT_ID,
    key: "signature_notarisation",
    tag: GENERIC_PRODUCT_TAG,
    title: "Signature notarisation",
    description:
      "A notary certifies your signature on a document such as a power of attorney, declaration or authorisation.",
    baseFee: 12000,
    apostilleRequired: false,
    showApostille: true,
    apostillePrice: 9000,
    showFileUpload: true,
    fileUploadRequired: false,
    showProofOfRepresentation: true,
    hardCopySupported: true,
    instantNotarisationSupported: false,
  },
  {
    id: ELIZABETH_FLEXCO_PRODUCT_ID,
    key: "flexco_incorporation",
    tag: AUSTRIA_PRODUCT_TAG,
    title: "FlexCo Incorporation",
    description: "Notarial deed for founding an Austrian flexible company (FlexCo).",
    baseFee: 0,
    apostilleRequired: false,
    showApostille: false,
    apostillePrice: 0,
    showFileUpload: true,
    fileUploadRequired: true,
    showProofOfRepresentation: false,
    hardCopySupported: false,
    instantNotarisationSupported: false,
  },
];

export function productById(id: string) {
  return productFixtures.find((product) => product.id === id);
}

export function productByKey(key: string) {
  return productFixtures.find((product) => product.key === key);
}

/**
 * The booking form as a declarative, page-based schema: the same tree of
 * components and conditions that `GET /booking-form/slug` returns, reduced to
 * the parts that decide a booking. Nothing about countries or products is
 * hard-coded elsewhere: the route for a booking is found by walking this tree.
 */
export const bookingFormFixture: BookingForm = {
  id: NOTARITY_BOOKING_FORM_ID,
  slug: NOTARITY_BOOKING_FORM_SLUG,
  options: { shippingFee: 3000, expressShippingFee: 6000 },
  pages: [
    {
      title: "Product",
      components: [
        { type: "countryPicker", accessor: "destinationCountry" },
        {
          type: "condition",
          condition: "ISDEFINED",
          compare: "destinationCountry",
          components: [
            {
              type: "condition",
              condition: "INCLUDES",
              compare: "destinationCountry",
              value: ["AT"],
              components: [
                {
                  type: "productPicker",
                  accessor: "products",
                  props: { tags: [AUSTRIA_PRODUCT_TAG] },
                },
              ],
              elseComponents: [
                {
                  type: "condition",
                  condition: "EQUAL",
                  compare: "destinationCountry",
                  value: "ES",
                  components: [
                    {
                      type: "productPicker",
                      accessor: "products",
                      props: { tags: [SPAIN_NIE_PRODUCT_TAG, GENERIC_PRODUCT_TAG] },
                    },
                    {
                      type: "condition",
                      condition: "INTERSECTS",
                      compare: "products.id",
                      value: [JOSHUA_NIE_APPLICATION_PRODUCT_ID],
                      components: [
                        {
                          type: "singleProduct",
                          accessor: "products",
                          props: { _product: JOSHUA_NIE_PERSONAL_DATA_PRODUCT_ID },
                        },
                      ],
                    },
                  ],
                  elseComponents: [
                    {
                      type: "productPicker",
                      accessor: "products",
                      props: { tags: [GENERIC_PRODUCT_TAG] },
                    },
                  ],
                },
              ],
            },
          ],
        },
      ],
    },
    {
      title: "Appointment",
      components: [
        { type: "participants", accessor: "participants" },
        {
          type: "condition",
          condition: "EQUAL",
          compare: "destinationCountry",
          value: "AT",
          components: [
            {
              type: "timeSlots",
              accessor: "timeslots",
              props: { timeslotLabel: AT_TIMESLOT_LABEL },
            },
          ],
          elseComponents: [
            {
              type: "timeSlots",
              accessor: "timeslots",
              props: { timeslotLabel: NON_AT_TIMESLOT_LABEL },
            },
          ],
        },
      ],
    },
    {
      title: "Contact Info",
      components: [
        { type: "billingDetails", accessor: "billingDetails" },
        { type: "contactDetails", accessor: "contactDetails" },
        { type: "hardCopy", accessor: "hardCopy" },
        {
          type: "condition",
          condition: "ISTRUE",
          compare: "hardCopy.hardCopy",
          components: [{ type: "shippingDetails", accessor: "shippingDetails" }],
        },
      ],
    },
    {
      title: "Summary",
      components: [
        { type: "summary" },
        { type: "preferredNotary", accessor: "preferredNotary" },
        { type: "newsletter", accessor: "newsletter" },
        { type: "confirmTC" },
      ],
    },
  ],
};
