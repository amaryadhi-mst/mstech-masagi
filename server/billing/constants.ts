export const BILLING_LIMITS = {
  paymentWindowHours: 24,
  proofMaxBytes: 5 * 1024 * 1024,
  allowedProofMimeTypes: [
    "image/jpeg",
    "image/png",
    "image/webp",
    "application/pdf",
  ] as const,
  maxDurationDays: 3650,
} as const;

export const BILLING_PRODUCT_TYPES = [
  "single",
  "bundle",
  "all_access",
] as const;

export const BILLING_ORDER_STATUSES = [
  "pending_payment",
  "payment_review",
  "rejected",
  "approved",
  "cancelled",
  "expired",
] as const;

export type BillingProductType = (typeof BILLING_PRODUCT_TYPES)[number];
export type BillingOrderStatus = (typeof BILLING_ORDER_STATUSES)[number];
