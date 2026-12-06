import { z } from "zod";

export const HealthResponseSchema = z.object({
  ok: z.literal(true),
});

export type HealthResponse = z.infer<typeof HealthResponseSchema>;

export const FieldStatusSchema = z.enum([
  "inferred",
  "confirmed",
  "needs_review",
  "conflict",
  "missing",
  "edited",
  "not_applicable",
]);

export type FieldStatus = z.infer<typeof FieldStatusSchema>;

export const EvidenceRefSchema = z.object({
  id: z.string(),
  documentId: z.string(),
  filename: z.string(),
  page: z.number().int().positive().optional(),
  quote: z.string(),
  bbox: z
    .object({
      x: z.number(),
      y: z.number(),
      width: z.number(),
      height: z.number(),
    })
    .optional(),
  confidence: z.number().min(0).max(1).optional(),
  source: z.enum(["pdf_text", "ocr", "llm", "rule", "fixture"]),
});

export type EvidenceRef = z.infer<typeof EvidenceRefSchema>;

export const InferredFieldSchema = z.object({
  key: z.string(),
  label: z.string(),
  value: z.unknown(),
  status: FieldStatusSchema,
  confidence: z.number().min(0).max(1).optional(),
  evidence: z.array(EvidenceRefSchema).default([]),
  explanation: z.string().optional(),
  requiresConfirmation: z.boolean().default(false),
  /** For a conflict: the values the documents are torn between. */
  options: z.array(z.string()).optional(),
});

export type InferredField<T = unknown> = Omit<
  z.infer<typeof InferredFieldSchema>,
  "value"
> & {
  value: T;
};

export const ExtractedDocumentSchema = z.object({
  id: z.string(),
  filename: z.string(),
  canonicalName: z.string(),
  mimeType: z.string(),
  size: z.number().int().nonnegative(),
  textByPage: z
    .array(
      z.object({
        page: z.number().int().positive(),
        text: z.string(),
      }),
    )
    .default([]),
  extractionStatus: z.enum(["pending", "extracted", "fixture", "failed"]),
});

export type ExtractedDocument = z.infer<typeof ExtractedDocumentSchema>;

export const AddressSchema = z.object({
  firstName: z.string(),
  lastName: z.string(),
  business: z.boolean(),
  email: z.string().email(),
  phoneNumber: z.string(),
  address: z.string(),
  zipCode: z.string(),
  city: z.string(),
  stateProvince: z.string(),
  countryCode: z.string().length(2),
  businessDetails: z
    .object({
      companyName: z.string(),
      vat: z.string(),
    })
    .optional(),
});

export type Address = z.infer<typeof AddressSchema>;

export const ContactDetailsSchema = AddressSchema.omit({
  address: true,
  zipCode: true,
  city: true,
  stateProvince: true,
  countryCode: true,
}).extend({
  contactDetailsSameAsBillingDetails: z.boolean(),
});

export type ContactDetails = z.infer<typeof ContactDetailsSchema>;

export const ShippingDetailsSchema = AddressSchema.extend({
  shippingDetailsSameAsBillingDetails: z.boolean(),
});

export type ShippingDetails = z.infer<typeof ShippingDetailsSchema>;

export const PriceLineSchema = z.object({
  name: z.string(),
  amount: z.number(),
  pricePerUnit: z.number(),
  net: z.number(),
  _product: z.string().optional(),
  identifier: z.union([z.string(), z.number()]).optional(),
  pricingEnabled: z.boolean().optional(),
});

export type PriceLine = z.infer<typeof PriceLineSchema>;

export const NotarityProductSelectionSchema = z.object({
  id: z.string(),
  apostille: z.boolean().nullable(),
  userInput: z.string(),
  documentsNotReadyYet: z.boolean(),
  needHelpDrafting: z.boolean(),
  proofOfRepresentation: z.boolean().nullable(),
  files: z.array(z.string()),
});

export type NotarityProductSelection = z.infer<typeof NotarityProductSelectionSchema>;

export const ParticipantSchema = z.object({
  email: z.string().email(),
  client: z.boolean(),
  supervisor: z.boolean(),
});

export type Participant = z.infer<typeof ParticipantSchema>;

export const AppointmentPayloadSchema = z.object({
  _bookingForm: z.string(),
  language: z.string(),
  origin: z.string(),
  confirmedPrice: z.number().optional(),
  hardCopy: z.object({
    expressShipping: z.boolean(),
    hardCopy: z.boolean(),
  }),
  newsletter: z.boolean(),
  mode: z.enum(["debug", "live"]),
  _appointmentRequestDraft: z.string(),
  destinationCountry: z.string().length(2),
  products: z.array(NotarityProductSelectionSchema),
  participants: z.array(ParticipantSchema),
  timeslots: z.array(z.string()),
  instantNotarisationSupported: z.boolean(),
  instant: z.boolean(),
  timezone: z.string(),
  billingDetails: AddressSchema,
  contactDetails: ContactDetailsSchema,
  shippingDetails: ShippingDetailsSchema.optional(),
  preferredNotary: z.string(),
});

export type AppointmentPayload = z.infer<typeof AppointmentPayloadSchema>;

export const ProductFixtureSchema = z.object({
  id: z.string(),
  /** Stable semantic name the reader uses; never sent to Notarity. */
  key: z.string(),
  tag: z.string().optional(),
  title: z.string(),
  description: z.string(),
  baseFee: z.number().int().nonnegative(),
  apostilleRequired: z.boolean(),
  showApostille: z.boolean(),
  apostillePrice: z.number().int().nonnegative(),
  showFileUpload: z.boolean(),
  fileUploadRequired: z.boolean(),
  showProofOfRepresentation: z.boolean(),
  hardCopySupported: z.boolean(),
  instantNotarisationSupported: z.boolean(),
});

export type ProductFixture = z.infer<typeof ProductFixtureSchema>;

export type BookingFormComponent = {
  type: string;
  accessor?: string;
  props?: Record<string, unknown>;
  condition?: "ISDEFINED" | "INCLUDES" | "EQUAL" | "INTERSECTS" | "ISTRUE";
  compare?: string;
  value?: unknown;
  components?: BookingFormComponent[];
  elseComponents?: BookingFormComponent[];
};

export type BookingForm = {
  id: string;
  slug: string;
  options: { shippingFee: number; expressShippingFee: number };
  pages: Array<{ title: string; components: BookingFormComponent[] }>;
};

export const TimeslotSchema = z.object({
  id: z.string(),
  startTime: z.string(),
  endTime: z.string(),
  available: z.number().int().nonnegative(),
  taken: z.number().int().nonnegative(),
  _timeslotLabel: z.string(),
  deleted: z.boolean(),
});

export type Timeslot = z.infer<typeof TimeslotSchema>;

export const DocumentFactExtractionSchema = z.object({
  persona: z.string().optional(),
  documents: z.array(ExtractedDocumentSchema),
  countryOfUse: InferredFieldSchema,
  products: z.array(InferredFieldSchema),
  people: z.array(InferredFieldSchema),
  billingAddress: InferredFieldSchema.optional(),
  shippingAddress: InferredFieldSchema.optional(),
  hardCopy: InferredFieldSchema.optional(),
  apostille: InferredFieldSchema.optional(),
  uncertainties: z.array(z.string()).default([]),
  /** What each uploaded document is, keyed by document id. */
  documentKinds: z.record(z.string(), z.string()).optional(),
});

export type DocumentFactExtraction = z.infer<typeof DocumentFactExtractionSchema>;
