import {
  boolean,
  index,
  int,
  json,
  mysqlEnum,
  mysqlTable,
  text,
  timestamp,
  uniqueIndex,
  varchar,
} from "drizzle-orm/mysql-core";

export const BILLING_RESOURCE_TYPES = [
  "all",
  "level",
  "lesson",
  "assessment",
  "video",
  "material",
  "extra_exercise",
  "other_subject",
  "teacher_exercise",
] as const;

export type BillingResourceType = (typeof BILLING_RESOURCE_TYPES)[number];
export type BillingResourceRef = {
  resourceType: BillingResourceType;
  resourceId: number;
};

export type OrderStatus =
  | "pending_payment"
  | "payment_review"
  | "rejected"
  | "approved"
  | "cancelled"
  | "expired";

export const products = mysqlTable("products", {
  id: int("id").autoincrement().primaryKey(),
  code: varchar("code", { length: 64 }).notNull(),
  name: varchar("name", { length: 150 }).notNull(),
  slug: varchar("slug", { length: 180 }).notNull(),
  description: text("description"),
  productType: mysqlEnum("productType", ["single", "bundle", "all_access"])
    .notNull()
    .default("single"),
  price: int("price").notNull().default(0),
  accessDurationDays: int("accessDurationDays"),
  isActive: boolean("isActive").notNull().default(true),
  isPublic: boolean("isPublic").notNull().default(true),
  sortOrder: int("sortOrder").notNull().default(0),
  createdBy: int("createdBy"),
  createdAt: timestamp("createdAt").notNull().defaultNow(),
  updatedAt: timestamp("updatedAt").notNull().defaultNow().onUpdateNow(),
}, table => [
  uniqueIndex("products_code_unique").on(table.code),
  uniqueIndex("products_slug_unique").on(table.slug),
  index("idx_products_catalog").on(table.isActive, table.isPublic, table.productType, table.sortOrder),
]);

export type Product = typeof products.$inferSelect;
export type InsertProduct = typeof products.$inferInsert;

export const productGrants = mysqlTable("product_grants", {
  id: int("id").autoincrement().primaryKey(),
  productId: int("productId").notNull().references(() => products.id, { onDelete: "cascade" }),
  resourceType: mysqlEnum("resourceType", BILLING_RESOURCE_TYPES).notNull(),
  resourceId: int("resourceId").notNull().default(0),
  createdAt: timestamp("createdAt").notNull().defaultNow(),
}, table => [
  uniqueIndex("uniq_product_grants_resource").on(table.productId, table.resourceType, table.resourceId),
  index("idx_product_grants_lookup").on(table.resourceType, table.resourceId),
]);

export type ProductGrant = typeof productGrants.$inferSelect;

export const bankAccounts = mysqlTable("bank_accounts", {
  id: int("id").autoincrement().primaryKey(),
  bankName: varchar("bankName", { length: 100 }).notNull(),
  accountNumber: varchar("accountNumber", { length: 50 }).notNull(),
  accountHolder: varchar("accountHolder", { length: 150 }).notNull(),
  branch: varchar("branch", { length: 150 }),
  notes: varchar("notes", { length: 255 }),
  isActive: boolean("isActive").notNull().default(true),
  sortOrder: int("sortOrder").notNull().default(0),
  createdBy: int("createdBy"),
  createdAt: timestamp("createdAt").notNull().defaultNow(),
  updatedAt: timestamp("updatedAt").notNull().defaultNow().onUpdateNow(),
}, table => [
  uniqueIndex("bank_accounts_bank_number_unique").on(table.bankName, table.accountNumber),
  index("idx_bank_accounts_active").on(table.isActive, table.sortOrder),
]);

export type BankAccount = typeof bankAccounts.$inferSelect;

export const orders = mysqlTable("orders", {
  id: int("id").autoincrement().primaryKey(),
  orderNo: varchar("orderNo", { length: 32 }).notNull(),
  userId: int("userId").notNull(),
  status: mysqlEnum("status", [
    "pending_payment",
    "payment_review",
    "rejected",
    "approved",
    "cancelled",
    "expired",
  ]).notNull().default("pending_payment"),
  subtotal: int("subtotal").notNull(),
  discountTotal: int("discountTotal").notNull().default(0),
  total: int("total").notNull(),
  buyerNote: varchar("buyerNote", { length: 500 }),
  expiresAt: timestamp("expiresAt"),
  paymentSubmittedAt: timestamp("paymentSubmittedAt"),
  reviewedAt: timestamp("reviewedAt"),
  reviewedBy: int("reviewedBy"),
  rejectionReason: varchar("rejectionReason", { length: 500 }),
  createdAt: timestamp("createdAt").notNull().defaultNow(),
  updatedAt: timestamp("updatedAt").notNull().defaultNow().onUpdateNow(),
}, table => [
  uniqueIndex("orders_orderNo_unique").on(table.orderNo),
  index("idx_orders_user_created").on(table.userId, table.createdAt),
  index("idx_orders_status_submitted").on(table.status, table.paymentSubmittedAt),
  index("idx_orders_status_expires").on(table.status, table.expiresAt),
]);

export type Order = typeof orders.$inferSelect;

export const orderItems = mysqlTable("order_items", {
  id: int("id").autoincrement().primaryKey(),
  orderId: int("orderId").notNull().references(() => orders.id, { onDelete: "cascade" }),
  productId: int("productId").notNull().references(() => products.id, { onDelete: "restrict" }),
  productName: varchar("productName", { length: 150 }).notNull(),
  productType: mysqlEnum("productType", ["single", "bundle", "all_access"]).notNull(),
  unitPrice: int("unitPrice").notNull(),
  quantity: int("quantity").notNull().default(1),
  lineTotal: int("lineTotal").notNull(),
  accessDurationDays: int("accessDurationDays"),
  grantSnapshot: json("grantSnapshot").$type<BillingResourceRef[]>().notNull(),
  createdAt: timestamp("createdAt").notNull().defaultNow(),
}, table => [
  index("idx_order_items_order").on(table.orderId),
  index("idx_order_items_product").on(table.productId),
]);

export type OrderItem = typeof orderItems.$inferSelect;

export const paymentProofs = mysqlTable("payment_proofs", {
  id: int("id").autoincrement().primaryKey(),
  orderId: int("orderId").notNull().references(() => orders.id, { onDelete: "cascade" }),
  uploadedBy: int("uploadedBy").notNull(),
  storageKey: varchar("storageKey", { length: 500 }).notNull(),
  originalName: varchar("originalName", { length: 255 }).notNull(),
  mimeType: varchar("mimeType", { length: 100 }).notNull(),
  fileSize: int("fileSize").notNull(),
  checksumSha256: varchar("checksumSha256", { length: 64 }),
  senderName: varchar("senderName", { length: 150 }),
  note: varchar("note", { length: 500 }),
  uploadedAt: timestamp("uploadedAt").notNull().defaultNow(),
}, table => [
  index("idx_payment_proofs_order_time").on(table.orderId, table.uploadedAt),
  index("idx_payment_proofs_uploader").on(table.uploadedBy),
]);

export type PaymentProof = typeof paymentProofs.$inferSelect;

export const orderEvents = mysqlTable("order_events", {
  id: int("id").autoincrement().primaryKey(),
  orderId: int("orderId").notNull().references(() => orders.id, { onDelete: "cascade" }),
  fromStatus: varchar("fromStatus", { length: 32 }),
  toStatus: varchar("toStatus", { length: 32 }).notNull(),
  actorRole: mysqlEnum("actorRole", ["user", "admin", "system"]).notNull(),
  actorId: int("actorId"),
  proofId: int("proofId"),
  note: varchar("note", { length: 500 }),
  createdAt: timestamp("createdAt").notNull().defaultNow(),
}, table => [
  index("idx_order_events_order_time").on(table.orderId, table.createdAt),
  index("idx_order_events_actor").on(table.actorId),
]);

export type OrderEvent = typeof orderEvents.$inferSelect;

export const enrollments = mysqlTable("enrollments", {
  id: int("id").autoincrement().primaryKey(),
  userId: int("userId").notNull(),
  productId: int("productId").references(() => products.id, { onDelete: "set null" }),
  orderItemId: int("orderItemId").references(() => orderItems.id, { onDelete: "set null" }),
  source: mysqlEnum("source", ["purchase", "admin_grant", "migration", "promo"]).notNull(),
  grantedBy: int("grantedBy"),
  startsAt: timestamp("startsAt").notNull().defaultNow(),
  expiresAt: timestamp("expiresAt"),
  revokedAt: timestamp("revokedAt"),
  revokedBy: int("revokedBy"),
  revokeReason: varchar("revokeReason", { length: 500 }),
  note: varchar("note", { length: 500 }),
  createdAt: timestamp("createdAt").notNull().defaultNow(),
  updatedAt: timestamp("updatedAt").notNull().defaultNow().onUpdateNow(),
}, table => [
  uniqueIndex("enrollments_orderItem_unique").on(table.orderItemId),
  index("idx_enrollments_user_active").on(table.userId, table.revokedAt, table.startsAt, table.expiresAt),
  index("idx_enrollments_product").on(table.productId),
  index("idx_enrollments_source").on(table.source),
]);

export type Enrollment = typeof enrollments.$inferSelect;

export const enrollmentGrants = mysqlTable("enrollment_grants", {
  id: int("id").autoincrement().primaryKey(),
  enrollmentId: int("enrollmentId").notNull().references(() => enrollments.id, { onDelete: "cascade" }),
  resourceType: mysqlEnum("resourceType", BILLING_RESOURCE_TYPES).notNull(),
  resourceId: int("resourceId").notNull().default(0),
  createdAt: timestamp("createdAt").notNull().defaultNow(),
}, table => [
  uniqueIndex("uniq_enrollment_grants_resource").on(table.enrollmentId, table.resourceType, table.resourceId),
  index("idx_enrollment_grants_lookup").on(table.resourceType, table.resourceId),
]);

export type EnrollmentGrant = typeof enrollmentGrants.$inferSelect;

export type BillingGrant = Pick<ProductGrant, "resourceType" | "resourceId">;
