import { randomBytes } from "node:crypto";
import { TRPCError } from "@trpc/server";
import {
  BILLING_RESOURCE_TYPES,
  type BankAccount,
  type BillingGrant,
  type BillingResourceRef,
  type BillingResourceType,
  type Enrollment,
  type EnrollmentGrant,
  type Order,
  type OrderEvent,
  type OrderItem,
  type OrderStatus,
  type PaymentProof,
  type Product,
  type ProductGrant,
} from "../../drizzle/billingSchema";
import {
  BILLING_LIMITS,
  BILLING_PRODUCT_TYPES,
  type BillingOrderStatus,
  type BillingProductType,
} from "./constants";
import type { BillingRepository } from "./repository";

export type BillingActor = {
  id: number;
  role: string;
  name?: string | null;
  email?: string | null;
};

export type AccessReason =
  | "staff_bypass"
  | "free"
  | "all_access"
  | "level_grant"
  | "direct_grant"
  | "access_required";

export type AccessResult = {
  resourceType: BillingResourceType;
  resourceId: number;
  allowed: boolean;
  gated: boolean;
  reason: AccessReason;
};

export type AccessCheckInput = {
  resourceType: BillingResourceType;
  resourceId: number;
  parentLevelId?: number | null;
};

export type BillingProductInput = {
  code?: string;
  slug?: string;
  name: string;
  description?: string | null;
  productType: BillingProductType;
  price: number;
  accessDurationDays?: number | null;
  isActive?: boolean;
  isPublic?: boolean;
  sortOrder?: number;
  grants: BillingResourceRef[];
};

export type BillingProductUpdateInput = Partial<BillingProductInput> & {
  id: number;
};

export type BillingEnrollmentInput = {
  userId: number;
  productId?: number | null;
  resource?: BillingResourceRef | null;
  startsAt?: string;
  durationDays?: number | null;
  extendFromCurrent?: boolean;
  note?: string | null;
};

export type BillingProofInput = {
  storageKey: string;
  originalName: string;
  mimeType: string;
  fileSize: number;
  checksumSha256?: string | null;
  senderName?: string | null;
  note?: string | null;
};

export type BillingServiceOptions = {
  now?: () => Date;
  resourceExists?: (
    resourceType: BillingResourceType,
    resourceId: number,
  ) => Promise<boolean>;
  getLessonLevelId?: (lessonId: number) => Promise<number | null>;
  userExists?: (userId: number) => Promise<boolean>;
  getUserSummary?: (
    userId: number,
  ) => Promise<{ id: number; name: string | null; email: string | null } | null>;
};

export function billingFail(
  message: string,
  code: "BAD_REQUEST" | "FORBIDDEN" | "NOT_FOUND" | "CONFLICT" | "UNAUTHORIZED" = "FORBIDDEN",
): never {
  throw new TRPCError({ code, message });
}

const grantKey = (grant: BillingGrant) =>
  `${grant.resourceType}:${grant.resourceId}`;

export function isAllowedProofMime(mimeType: string): boolean {
  return (BILLING_LIMITS.allowedProofMimeTypes as readonly string[]).includes(
    mimeType,
  );
}

function slugify(text: string): string {
  return (
    text
      .toLowerCase()
      .normalize("NFKD")
      .replace(/[^\w\s-]/g, "")
      .trim()
      .replace(/[\s_]+/g, "-")
      .replace(/-+/g, "-")
      .slice(0, 150) || "produk"
  );
}

function randomSuffix(length = 6): string {
  return randomBytes(Math.ceil(length / 2))
    .toString("hex")
    .slice(0, length)
    .toUpperCase();
}

export function createBillingService(
  repo: BillingRepository,
  options: BillingServiceOptions = {},
) {
  const now = options.now ?? (() => new Date());
  const userExists = options.userExists;
  const getUserSummary = options.getUserSummary;
  const resourceExists = options.resourceExists;
  const getLessonLevelId = options.getLessonLevelId;

  function requireAdmin(actor: BillingActor | null | undefined): BillingActor {
    if (!actor) billingFail("Silakan masuk terlebih dahulu.", "UNAUTHORIZED");
    if (actor.role !== "admin") {
      billingFail("Hanya admin yang dapat melakukan aksi ini.");
    }
    return actor;
  }

  function validateDuration(
    value: unknown,
    fieldName = "accessDurationDays",
  ): number | null {
    if (value === null || value === undefined) return null;
    if (
      typeof value !== "number" ||
      !Number.isInteger(value) ||
      value < 1 ||
      value > BILLING_LIMITS.maxDurationDays
    ) {
      billingFail(
        `${fieldName} harus bilangan bulat 1–${BILLING_LIMITS.maxDurationDays}, atau null untuk permanen.`,
        "BAD_REQUEST",
      );
    }
    return value;
  }

  function validateReason(value: unknown): string {
    const reason = typeof value === "string" ? value.trim() : "";
    if (!reason) billingFail("Alasan wajib diisi.", "BAD_REQUEST");
    if (reason.length > 500) {
      billingFail("Alasan maksimal 500 karakter.", "BAD_REQUEST");
    }
    return reason;
  }

  async function validateGrant(
    grant: BillingGrant,
    allowAll: boolean,
  ): Promise<BillingGrant> {
    if (!grant || typeof grant !== "object") {
      billingFail("Cakupan tidak valid.", "BAD_REQUEST");
    }
    if (!BILLING_RESOURCE_TYPES.includes(grant.resourceType)) {
      billingFail(
        `resourceType tidak dikenal: ${String(grant.resourceType)}`,
        "BAD_REQUEST",
      );
    }
    const resourceId = grant.resourceId;
    if (
      typeof resourceId !== "number" ||
      !Number.isInteger(resourceId) ||
      resourceId < 0
    ) {
      billingFail("resourceId harus bilangan bulat >= 0.", "BAD_REQUEST");
    }
    if (grant.resourceType === "all") {
      if (!allowAll) {
        billingFail(
          "Grant all hanya boleh dipakai produk all_access.",
          "BAD_REQUEST",
        );
      }
      if (resourceId !== 0) {
        billingFail("resourceId untuk grant all harus 0.", "BAD_REQUEST");
      }
      return { resourceType: "all", resourceId: 0 };
    }
    if (resourceExists && !(await resourceExists(grant.resourceType, resourceId))) {
      billingFail(
        `Cakupan ${grant.resourceType} #${resourceId} tidak ditemukan.`,
        "BAD_REQUEST",
      );
    }
    return { resourceType: grant.resourceType, resourceId };
  }

  async function validateGrants(
    productType: BillingProductType,
    grants: BillingGrant[] | undefined | null,
  ): Promise<BillingGrant[]> {
    if (!(BILLING_PRODUCT_TYPES as readonly string[]).includes(productType)) {
      billingFail(
        "productType harus single, bundle, atau all_access.",
        "BAD_REQUEST",
      );
    }
    if (!Array.isArray(grants) || grants.length === 0) {
      billingFail("Minimal satu cakupan (grants) diperlukan.", "BAD_REQUEST");
    }
    if (productType === "all_access") {
      if (
        grants.length !== 1 ||
        grants[0]?.resourceType !== "all" ||
        grants[0]?.resourceId !== 0
      ) {
        billingFail(
          "Produk all_access harus memiliki tepat satu grant all:0.",
          "BAD_REQUEST",
        );
      }
      return [{ resourceType: "all", resourceId: 0 }];
    }
    const normalized: BillingGrant[] = [];
    const seen = new Set<string>();
    for (const raw of grants) {
      const grant = await validateGrant(raw, false);
      const key = grantKey(grant);
      if (seen.has(key)) {
        billingFail(`Cakupan ganda: ${key}.`, "BAD_REQUEST");
      }
      seen.add(key);
      normalized.push(grant);
    }
    if (productType === "single" && normalized.length !== 1) {
      billingFail("Produk single harus memiliki tepat satu cakupan.", "BAD_REQUEST");
    }
    return normalized;
  }

  async function productGrantsOf(
    productId: number,
    r: BillingRepository = repo,
  ): Promise<BillingGrant[]> {
    return (await r.list("productGrants", { productId })).map(g => ({
      resourceType: g.resourceType,
      resourceId: g.resourceId,
    }));
  }

  function serializeProduct(
    product: Product,
    grants: BillingGrant[],
  ) {
    return {
      ...product,
      grants,
      durationLabel:
        product.accessDurationDays === null
          ? "Permanen"
          : `${product.accessDurationDays} hari`,
    };
  }

  function enrollmentStatus(
    enrollment: Enrollment,
    nowMs: number,
  ): "active" | "scheduled" | "expired" | "revoked" {
    if (enrollment.revokedAt) return "revoked";
    if (enrollment.startsAt.getTime() > nowMs) return "scheduled";
    if (enrollment.expiresAt && enrollment.expiresAt.getTime() <= nowMs) {
      return "expired";
    }
    return "active";
  }

  function serializeEnrollment(
    enrollment: Enrollment,
    grants: EnrollmentGrant[],
    products: Product[],
    nowMs: number = now().getTime(),
  ) {
    return {
      ...enrollment,
      productName:
        products.find(p => p.id === enrollment.productId)?.name ?? null,
      status: enrollmentStatus(enrollment, nowMs),
      grants: grants.map(g => ({
        resourceType: g.resourceType,
        resourceId: g.resourceId,
      })),
    };
  }

  async function serializeOrder(
    order: Order,
    { admin = false, r = repo }: { admin?: boolean; r?: BillingRepository } = {},
  ) {
    const [items, proofs, events] = await Promise.all([
      r.list("orderItems", { orderId: order.id }),
      r.list("paymentProofs", { orderId: order.id }),
      r.list("orderEvents", { orderId: order.id }),
    ]);
    items.sort((a, b) => a.id - b.id);
    proofs.sort(
      (a, b) => a.uploadedAt.getTime() - b.uploadedAt.getTime() || a.id - b.id,
    );
    events.sort(
      (a, b) => a.createdAt.getTime() - b.createdAt.getTime() || a.id - b.id,
    );
    const result: Record<string, unknown> = {
      ...order,
      items,
      proofs: proofs.map(p => ({
        id: p.id,
        originalName: p.originalName,
        mimeType: p.mimeType,
        fileSize: p.fileSize,
        senderName: p.senderName,
        note: p.note,
        uploadedAt: p.uploadedAt,
        viewUrl: `/api/billing/proofs/${p.id}/content`,
      })),
      events,
    };
    if (admin && getUserSummary) {
      result.buyer = await getUserSummary(order.userId);
    }
    return result;
  }

  async function addEvent(
    r: BillingRepository,
    orderId: number,
    event: {
      fromStatus: string | null;
      toStatus: string;
      actorRole: "user" | "admin" | "system";
      actorId?: number | null;
      proofId?: number | null;
      note?: string | null;
    },
  ) {
    const at = now();
    await r.insert("orderEvents", {
      orderId,
      fromStatus: event.fromStatus,
      toStatus: event.toStatus,
      actorRole: event.actorRole,
      actorId: event.actorId ?? null,
      proofId: event.proofId ?? null,
      note: event.note ?? null,
      createdAt: at,
    });
    return at;
  }

  async function expirePendingOrders(r: BillingRepository = repo) {
    const nowMs = now().getTime();
    const pending = await r.list("orders", { status: "pending_payment" });
    for (const order of pending) {
      if (!order.expiresAt || order.expiresAt.getTime() > nowMs) continue;
      await r.update("orders", order.id, {
        status: "expired",
        updatedAt: now(),
      });
      await addEvent(r, order.id, {
        fromStatus: "pending_payment",
        toStatus: "expired",
        actorRole: "system",
        note: "Batas waktu pembayaran terlewati",
      });
    }
  }

  async function findOrderByNo(orderNo: string, r: BillingRepository = repo) {
    return (await r.list("orders", { orderNo }))[0];
  }

  async function loadAccessState(actor: BillingActor | null | undefined) {
    const allProducts = await repo.list("products");
    const activePublicProducts = allProducts.filter(
      p => p.isActive && p.isPublic,
    );
    const publicProductIds = new Set(activePublicProducts.map(p => p.id));
    const allProductGrants = await repo.list("productGrants");
    const publishedGrants = new Set<string>();
    for (const grant of allProductGrants) {
      if (publicProductIds.has(grant.productId)) publishedGrants.add(grantKey(grant));
    }

    const staffBypass =
      !!actor && ["admin", "teacher", "school_manager"].includes(actor.role);
    const activeGrants = new Set<string>();
    if (actor && !staffBypass) {
      const nowMs = now().getTime();
      const enrollments = await repo.list("enrollments", { userId: actor.id });
      const activeIds = new Set(
        enrollments
          .filter(
            e =>
              !e.revokedAt &&
              e.startsAt.getTime() <= nowMs &&
              (!e.expiresAt || e.expiresAt.getTime() > nowMs),
          )
          .map(e => e.id),
      );
      if (activeIds.size > 0) {
        const allEnrollmentGrants = await repo.list("enrollmentGrants");
        for (const grant of allEnrollmentGrants) {
          if (activeIds.has(grant.enrollmentId)) activeGrants.add(grantKey(grant));
        }
      }
    }
    return { publishedGrants, activeGrants, staffBypass };
  }

  function matchGrant(
    grants: Set<string>,
    input: { resourceType: BillingResourceType; resourceId: number },
    parentLevelId: number | null,
  ): "all" | "level" | "direct" | null {
    if (grants.has("all:0")) return "all";
    if (input.resourceType === "level") {
      return grants.has(`level:${input.resourceId}`) ? "level" : null;
    }
    if (input.resourceType === "lesson") {
      if (parentLevelId !== null && grants.has(`level:${parentLevelId}`)) {
        return "level";
      }
      return grants.has(`lesson:${input.resourceId}`) ? "direct" : null;
    }
    if (input.resourceType === "assessment") {
      if (grants.has(`level:${input.resourceId}`)) return "level";
      return grants.has(`assessment:${input.resourceId}`) ? "direct" : null;
    }
    return grants.has(grantKey(input)) ? "direct" : null;
  }

  async function parentLevelFor(input: AccessCheckInput): Promise<number | null> {
    if (input.resourceType !== "lesson") return null;
    if (input.parentLevelId !== undefined && input.parentLevelId !== null) {
      return input.parentLevelId;
    }
    return getLessonLevelId ? await getLessonLevelId(input.resourceId) : null;
  }

  function resolveAccess(
    state: Awaited<ReturnType<typeof loadAccessState>>,
    input: AccessCheckInput,
    parentLevelId: number | null,
  ): AccessResult {
    if (state.staffBypass) {
      return {
        resourceType: input.resourceType,
        resourceId: input.resourceId,
        allowed: true,
        gated: true,
        reason: "staff_bypass",
      };
    }
    const gated = matchGrant(state.publishedGrants, input, parentLevelId) !== null;
    if (!gated) {
      return {
        resourceType: input.resourceType,
        resourceId: input.resourceId,
        allowed: true,
        gated: false,
        reason: "free",
      };
    }
    const kind = matchGrant(state.activeGrants, input, parentLevelId);
    return {
      resourceType: input.resourceType,
      resourceId: input.resourceId,
      allowed: kind !== null,
      gated: true,
      reason:
        kind === "all"
          ? "all_access"
          : kind === "level"
            ? "level_grant"
            : kind === "direct"
              ? "direct_grant"
              : "access_required",
    };
  }

  async function checkAccess(
    actor: BillingActor | null | undefined,
    input: AccessCheckInput,
  ): Promise<AccessResult> {
    const parentLevelId = await parentLevelFor(input);
    const state = await loadAccessState(actor);
    return resolveAccess(state, input, parentLevelId);
  }

  async function checkMany(
    actor: BillingActor | null | undefined,
    inputs: AccessCheckInput[],
  ): Promise<AccessResult[]> {
    const state = await loadAccessState(actor);
    const results: AccessResult[] = [];
    for (const input of inputs) {
      const parentLevelId = await parentLevelFor(input);
      results.push(resolveAccess(state, input, parentLevelId));
    }
    return results;
  }

  async function buildProductValues(
    input: Partial<BillingProductInput>,
    existing: Product | null,
    existingGrants: BillingGrant[] | null,
  ) {
    const name = String(input.name ?? existing?.name ?? "").trim();
    if (!name || name.length > 150) {
      billingFail("name wajib diisi, maksimal 150 karakter.", "BAD_REQUEST");
    }
    const productType = (input.productType ??
      existing?.productType) as BillingProductType;
    if (!(BILLING_PRODUCT_TYPES as readonly string[]).includes(productType)) {
      billingFail("productType harus single, bundle, atau all_access.", "BAD_REQUEST");
    }
    const price = input.price ?? existing?.price;
    if (typeof price !== "number" || !Number.isInteger(price) || price < 1) {
      billingFail("price harus bilangan bulat rupiah minimal 1.", "BAD_REQUEST");
    }
    const accessDurationDays =
      input.accessDurationDays !== undefined
        ? validateDuration(input.accessDurationDays)
        : (existing?.accessDurationDays ?? null);
    if (input.accessDurationDays !== undefined) validateDuration(accessDurationDays);

    const isActive = input.isActive ?? existing?.isActive ?? true;
    const isPublic = input.isPublic ?? existing?.isPublic ?? true;
    if (typeof isActive !== "boolean" || typeof isPublic !== "boolean") {
      billingFail("isActive dan isPublic harus boolean.", "BAD_REQUEST");
    }
    const rawSort = input.sortOrder ?? existing?.sortOrder ?? 0;
    if (!Number.isInteger(rawSort)) {
      billingFail("sortOrder harus bilangan bulat.", "BAD_REQUEST");
    }
    const rawGrants =
      input.grants !== undefined ? input.grants : (existingGrants ?? undefined);
    const grants = await validateGrants(productType, rawGrants);
    const description =
      input.description !== undefined
        ? input.description === null
          ? null
          : String(input.description)
        : (existing?.description ?? null);
    return {
      name,
      description,
      productType,
      price,
      accessDurationDays,
      isActive,
      isPublic,
      sortOrder: rawSort,
      grants,
    };
  }

  async function assertUniqueProductFields(
    values: { code?: string; slug?: string },
    excludeId: number | null,
    r: BillingRepository,
  ) {
    const products = await r.list("products");
    if (values.code && products.some(p => p.id !== excludeId && p.code === values.code)) {
      billingFail("code produk sudah dipakai.", "CONFLICT");
    }
    if (values.slug && products.some(p => p.id !== excludeId && p.slug === values.slug)) {
      billingFail("slug produk sudah dipakai.", "CONFLICT");
    }
  }

  async function createUniqueSlug(name: string, r: BillingRepository) {
    const products = await r.list("products");
    const taken = new Set(products.map(p => p.slug));
    const base = slugify(name);
    if (!taken.has(base)) return base;
    for (let i = 0; i < 10; i++) {
      const candidate = `${base}-${randomBytes(2).toString("hex")}`;
      if (!taken.has(candidate)) return candidate;
    }
    billingFail("Tidak dapat membuat slug unik. Coba nama lain.", "CONFLICT");
  }

  async function createUniqueCode(name: string, r: BillingRepository) {
    const products = await r.list("products");
    const taken = new Set(products.map(p => p.code));
    const base = slugify(name).slice(0, 45) || "produk";
    for (let i = 0; i < 10; i++) {
      const candidate = `${base}-${randomBytes(2).toString("hex")}`;
      if (!taken.has(candidate)) return candidate;
    }
    billingFail("Tidak dapat membuat kode produk unik. Coba nama lain.", "CONFLICT");
  }

  async function getSerializedEnrollments(
    enrollments: Enrollment[],
  ): Promise<ReturnType<typeof serializeEnrollment>[]> {
    const [products, allGrants] = await Promise.all([
      repo.list("products"),
      repo.list("enrollmentGrants"),
    ]);
    const nowMs = now().getTime();
    return enrollments.map(enrollment =>
      serializeEnrollment(
        enrollment,
        allGrants.filter(g => g.enrollmentId === enrollment.id),
        products,
        nowMs,
      ),
    );
  }

  return {
    // ── Katalog publik ──────────────────────────────────────────────────────
    async listCatalog(input: { q?: string; productType?: string } = {}) {
      if (
        input.productType &&
        !(BILLING_PRODUCT_TYPES as readonly string[]).includes(input.productType)
      ) {
        billingFail("productType tidak dikenal.", "BAD_REQUEST");
      }
      const [products, grants] = await Promise.all([
        repo.list("products"),
        repo.list("productGrants"),
      ]);
      const q = (input.q ?? "").trim().toLowerCase();
      let visible = products.filter(p => p.isActive && p.isPublic);
      if (input.productType) {
        visible = visible.filter(p => p.productType === input.productType);
      }
      if (q) {
        visible = visible.filter(p =>
          [p.name, p.description ?? "", p.slug].some(text =>
            text.toLowerCase().includes(q),
          ),
        );
      }
      visible.sort((a, b) => a.sortOrder - b.sortOrder || a.id - b.id);
      return {
        products: visible.map(p =>
          serializeProduct(
            p,
            grants
              .filter(g => g.productId === p.id)
              .map(g => ({ resourceType: g.resourceType, resourceId: g.resourceId })),
          ),
        ),
      };
    },

    async getCatalogProduct(slug: string) {
      const products = (await repo.list("products", { slug })).filter(
        p => p.isActive && p.isPublic,
      );
      const product = products[0];
      if (!product) billingFail("Produk tidak ditemukan.", "NOT_FOUND");
      return {
        product: serializeProduct(product, await productGrantsOf(product.id)),
      };
    },

    // ── Akses pengguna ──────────────────────────────────────────────────────
    async resourceExists(
      resourceType: BillingResourceType,
      resourceId: number,
    ): Promise<boolean> {
      if (resourceType === "all") return resourceId === 0;
      return resourceExists ? resourceExists(resourceType, resourceId) : true;
    },

    async checkAccess(
      actor: BillingActor | null | undefined,
      input: AccessCheckInput,
    ): Promise<AccessResult> {
      if (resourceExists && !(await resourceExists(input.resourceType, input.resourceId))) {
        billingFail("Resource tidak ditemukan.", "NOT_FOUND");
      }
      return checkAccess(actor, input);
    },

    checkMany,

    async getMyAccess(actor: BillingActor) {
      await expirePendingOrders();
      const nowMs = now().getTime();
      const products = await repo.list("products");
      const enrollments = (await repo.list("enrollments", { userId: actor.id }))
        .filter(
          e =>
            !e.revokedAt &&
            e.startsAt.getTime() <= nowMs &&
            (!e.expiresAt || e.expiresAt.getTime() > nowMs),
        )
        .sort((a, b) => b.id - a.id);
      const allGrants = await repo.list("enrollmentGrants");
      const effective = new Set<string>();
      for (const g of allGrants) {
        if (enrollments.some(e => e.id === g.enrollmentId)) effective.add(grantKey(g));
      }
      return {
        userId: actor.id,
        staffBypass: ["admin", "teacher", "school_manager"].includes(actor.role),
        activeEnrollments: enrollments.map(e =>
          serializeEnrollment(
            e,
            allGrants.filter(g => g.enrollmentId === e.id),
            products,
            nowMs,
          ),
        ),
        effectiveGrants: Array.from(effective).map(key => {
          const [resourceType, resourceId] = key.split(":");
          return {
            resourceType: resourceType as BillingResourceType,
            resourceId: Number(resourceId),
          };
        }),
      };
    },

    // ── Pesanan pengguna ────────────────────────────────────────────────────
    async createOrder(
      actor: BillingActor,
      input: { productId: number; note?: string },
    ) {
      await expirePendingOrders();
      const product = await repo.get("products", input.productId);
      if (!product || !product.isActive || !product.isPublic) {
        billingFail("Produk tidak ditemukan atau sedang tidak dijual.", "NOT_FOUND");
      }
      const nowDate = now();
      const nowMs = nowDate.getTime();
      const allUserEnrollments = await repo.list("enrollments", {
        userId: actor.id,
      });
      const hasLifetime = allUserEnrollments.some(
        e =>
          e.productId === product.id &&
          !e.revokedAt &&
          e.expiresAt === null,
      );
      if (hasLifetime) {
        billingFail("Akses permanen untuk produk ini sudah aktif.", "CONFLICT");
      }

      const pendingOrders = await repo.list("orders", {
        userId: actor.id,
        status: "pending_payment",
      });
      for (const pending of pendingOrders) {
        const items = await repo.list("orderItems", { orderId: pending.id });
        if (items.some(i => i.productId === product.id)) {
          return { order: await serializeOrder(pending), resumed: true };
        }
      }

      const grants = await productGrantsOf(product.id);
      const note =
        typeof input.note === "string" && input.note.trim()
          ? input.note.trim().slice(0, 500)
          : null;
      const expiresAt = new Date(
        nowMs + BILLING_LIMITS.paymentWindowHours * 60 * 60 * 1000,
      );

      const orderId = await repo.transaction(async r => {
        let orderNo = "";
        for (let i = 0; i < 20; i++) {
          const d = nowDate;
          const date = `${String(d.getUTCFullYear()).slice(-2)}${String(
            d.getUTCMonth() + 1,
          ).padStart(2, "0")}${String(d.getUTCDate()).padStart(2, "0")}`;
          const candidate = `MSG-${date}-${randomSuffix(6)}`;
          if (!(await findOrderByNo(candidate, r))) {
            orderNo = candidate;
            break;
          }
        }
        if (!orderNo) billingFail("Gagal membuat nomor pesanan unik.", "CONFLICT");
        const id = await r.insert("orders", {
          orderNo,
          userId: actor.id,
          status: "pending_payment",
          subtotal: product.price,
          discountTotal: 0,
          total: product.price,
          buyerNote: note,
          expiresAt,
          paymentSubmittedAt: null,
          reviewedAt: null,
          reviewedBy: null,
          rejectionReason: null,
          createdAt: nowDate,
          updatedAt: nowDate,
        });
        await r.insert("orderItems", {
          orderId: id,
          productId: product.id,
          productName: product.name,
          productType: product.productType,
          unitPrice: product.price,
          quantity: 1,
          lineTotal: product.price,
          accessDurationDays: product.accessDurationDays,
          grantSnapshot: grants,
          createdAt: nowDate,
        });
        await addEvent(r, id, {
          fromStatus: null,
          toStatus: "pending_payment",
          actorRole: "user",
          actorId: actor.id,
          note: "Pesanan dibuat",
        });
        return id;
      });
      const order = await repo.get("orders", orderId);
      return { order: await serializeOrder(order!), resumed: false };
    },

    async listMyOrders(
      actor: BillingActor,
      input: { status?: BillingOrderStatus } = {},
    ) {
      await expirePendingOrders();
      let orders = await repo.list("orders", { userId: actor.id });
      if (input.status) orders = orders.filter(o => o.status === input.status);
      orders.sort(
        (a, b) => b.createdAt.getTime() - a.createdAt.getTime() || b.id - a.id,
      );
      return {
        orders: await Promise.all(orders.map(o => serializeOrder(o))),
      };
    },

    async getOrder(actor: BillingActor, orderNo: string) {
      await expirePendingOrders();
      const order = await findOrderByNo(orderNo);
      if (!order || (order.userId !== actor.id && actor.role !== "admin")) {
        billingFail("Pesanan tidak ditemukan.", "NOT_FOUND");
      }
      return {
        order: await serializeOrder(order, { admin: actor.role === "admin" }),
      };
    },

    async cancelOrder(
      actor: BillingActor,
      input: { orderNo: string; note?: string },
    ) {
      await expirePendingOrders();
      return repo.transaction(async r => {
        const found = await findOrderByNo(input.orderNo, r);
        if (!found || (found.userId !== actor.id && actor.role !== "admin")) {
          billingFail("Pesanan tidak ditemukan.", "NOT_FOUND");
        }
        const order = await r.lock("orders", found.id);
        if (!order) billingFail("Pesanan tidak ditemukan.", "NOT_FOUND");
        const isOwner = order.userId === actor.id;
        const isAdmin = actor.role === "admin";
        if (isOwner && !isAdmin && order.status !== "pending_payment") {
          billingFail(
            "Pengguna hanya dapat membatalkan pesanan yang belum diunggah buktinya.",
            "CONFLICT",
          );
        }
        if (!["pending_payment", "payment_review", "rejected"].includes(order.status)) {
          billingFail(
            `Pesanan berstatus ${order.status} tidak dapat dibatalkan.`,
            "CONFLICT",
          );
        }
        const nowDate = now();
        const fromStatus = order.status;
        await r.update("orders", order.id, {
          status: "cancelled",
          updatedAt: nowDate,
        });
        await addEvent(r, order.id, {
          fromStatus,
          toStatus: "cancelled",
          actorRole: isAdmin && !isOwner ? "admin" : "user",
          actorId: actor.id,
          note:
            typeof input.note === "string" && input.note.trim()
              ? input.note.trim().slice(0, 500)
              : "Dibatalkan",
        });
        const updated = await r.get("orders", order.id);
        return { order: await serializeOrder(updated!, { admin: isAdmin, r }) };
      });
    },

    async assertCanUploadProof(actor: BillingActor, orderNo: string) {
      await expirePendingOrders();
      const order = await findOrderByNo(orderNo);
      if (!order || order.userId !== actor.id) {
        billingFail("Pesanan tidak ditemukan.", "NOT_FOUND");
      }
      if (["approved", "cancelled", "expired"].includes(order.status)) {
        billingFail(
          `Pesanan berstatus ${order.status} tidak dapat menerima bukti baru.`,
          "CONFLICT",
        );
      }
      return { orderNo: order.orderNo, status: order.status };
    },

    async submitProof(
      actor: BillingActor,
      orderNo: string,
      input: BillingProofInput,
    ) {
      const filename = String(input.originalName ?? "").trim();
      if (!filename) billingFail("Nama file bukti wajib ada.", "BAD_REQUEST");
      if (!isAllowedProofMime(input.mimeType)) {
        billingFail(
          "Tipe bukti tidak didukung. Gunakan JPG, PNG, WebP, atau PDF.",
          "BAD_REQUEST",
        );
      }
      if (
        !Number.isInteger(input.fileSize) ||
        input.fileSize <= 0 ||
        input.fileSize > BILLING_LIMITS.proofMaxBytes
      ) {
        billingFail("Ukuran bukti maksimal 5 MB.", "BAD_REQUEST");
      }
      if (!input.storageKey || !input.storageKey.trim()) {
        billingFail("Penyimpanan bukti tidak valid.", "BAD_REQUEST");
      }
      const senderName =
        typeof input.senderName === "string" && input.senderName.trim()
          ? input.senderName.trim().slice(0, 150)
          : null;
      const note =
        typeof input.note === "string" && input.note.trim()
          ? input.note.trim().slice(0, 500)
          : null;
      if (senderName && senderName.length > 150) {
        billingFail("Nama pengirim maksimal 150 karakter.", "BAD_REQUEST");
      }

      await expirePendingOrders();
      const result = await repo.transaction(async r => {
        const found = await findOrderByNo(orderNo, r);
        if (!found || found.userId !== actor.id) {
          billingFail("Pesanan tidak ditemukan.", "NOT_FOUND");
        }
        const order = await r.lock("orders", found.id);
        if (!order) billingFail("Pesanan tidak ditemukan.", "NOT_FOUND");
        const nowMs = now().getTime();
        if (order.status === "pending_payment" && order.expiresAt && order.expiresAt.getTime() <= nowMs) {
          billingFail("Pesanan sudah kedaluwarsa. Buat pesanan baru atau hubungi admin.", "CONFLICT");
        }
        if (["approved", "cancelled", "expired"].includes(order.status)) {
          billingFail(
            `Pesanan berstatus ${order.status} tidak dapat menerima bukti baru.`,
            "CONFLICT",
          );
        }
        const uploadedAt = now();
        const fromStatus = order.status;
        const proofId = await r.insert("paymentProofs", {
          orderId: order.id,
          uploadedBy: actor.id,
          storageKey: input.storageKey,
          originalName: filename.slice(0, 255),
          mimeType: input.mimeType,
          fileSize: input.fileSize,
          checksumSha256: input.checksumSha256 ?? null,
          senderName,
          note,
          uploadedAt,
        });
        await r.update("orders", order.id, {
          status: "payment_review",
          paymentSubmittedAt: uploadedAt,
          rejectionReason: null,
          updatedAt: uploadedAt,
        });
        await addEvent(r, order.id, {
          fromStatus,
          toStatus: "payment_review",
          actorRole: "user",
          actorId: actor.id,
          proofId,
          note: fromStatus === "rejected" ? "Unggah ulang bukti" : "Bukti diunggah",
        });
        const updated = await r.get("orders", order.id);
        return { proofId, order: updated! };
      });

      const orderBundle = await serializeOrder(result.order);
      const proof = (await repo.get("paymentProofs", result.proofId))!;
      return {
        order: orderBundle,
        proof: {
          id: proof.id,
          originalName: proof.originalName,
          mimeType: proof.mimeType,
          fileSize: proof.fileSize,
          senderName: proof.senderName,
          note: proof.note,
          uploadedAt: proof.uploadedAt,
          viewUrl: `/api/billing/proofs/${proof.id}/content`,
        },
      };
    },

    async getProofForContent(actor: BillingActor, proofId: number) {
      const proof = await repo.get("paymentProofs", proofId);
      if (!proof) billingFail("Bukti tidak ditemukan.", "NOT_FOUND");
      const order = await repo.get("orders", proof.orderId);
      if (!order) billingFail("Bukti tidak ditemukan.", "NOT_FOUND");
      if (actor.role !== "admin" && order.userId !== actor.id) {
        billingFail("Bukti tidak ditemukan.", "NOT_FOUND");
      }
      return { proof, order };
    },

    // ── Admin: pesanan & verifikasi ─────────────────────────────────────────
    async listAdminOrders(
      actor: BillingActor,
      input: { status?: string; q?: string } = {},
    ) {
      requireAdmin(actor);
      await expirePendingOrders();
      let orders = await repo.list("orders");
      if (input.status && input.status !== "all") {
        orders = orders.filter(o => o.status === input.status);
      }
      if (input.status === "payment_review") {
        orders.sort(
          (a, b) =>
            (a.paymentSubmittedAt?.getTime() ?? 0) -
              (b.paymentSubmittedAt?.getTime() ?? 0) || a.id - b.id,
        );
      } else {
        orders.sort(
          (a, b) => b.createdAt.getTime() - a.createdAt.getTime() || b.id - a.id,
        );
      }
      const bundles = await Promise.all(
        orders.map(o => serializeOrder(o, { admin: true })),
      );
      const q = (input.q ?? "").trim().toLowerCase();
      if (!q) return { orders: bundles };
      return {
        orders: bundles.filter(order => {
          const buyer = order.buyer as
            | { name?: string | null; email?: string | null }
            | null
            | undefined;
          return (
            String((order as any).orderNo).toLowerCase().includes(q) ||
            String(buyer?.name ?? "").toLowerCase().includes(q) ||
            String(buyer?.email ?? "").toLowerCase().includes(q)
          );
        }),
      };
    },

    async getAdminOrder(actor: BillingActor, orderNo: string) {
      requireAdmin(actor);
      await expirePendingOrders();
      const order = await findOrderByNo(orderNo);
      if (!order) billingFail("Pesanan tidak ditemukan.", "NOT_FOUND");
      return { order: await serializeOrder(order, { admin: true }) };
    },

    async approveOrder(
      actor: BillingActor,
      input: { orderNo: string; note?: string },
    ) {
      const admin = requireAdmin(actor);
      await expirePendingOrders();
      const outcome = await repo.transaction(async r => {
        const found = await findOrderByNo(input.orderNo, r);
        if (!found) billingFail("Pesanan tidak ditemukan.", "NOT_FOUND");
        const order = await r.lock("orders", found.id);
        if (!order) billingFail("Pesanan tidak ditemukan.", "NOT_FOUND");
        if (order.status === "approved") return { idempotent: true };
        if (order.status !== "payment_review") {
          billingFail(
            `Hanya pesanan berstatus payment_review yang dapat disetujui (saat ini: ${order.status}).`,
            "CONFLICT",
          );
        }
        const items = await r.list("orderItems", { orderId: order.id });
        const nowDate = now();
        const nowMs = nowDate.getTime();
        const allEnrollments = await r.list("enrollments");
        for (const item of items) {
          if (allEnrollments.some(e => e.orderItemId === item.id)) continue;
          const lifetime = allEnrollments.some(
            e =>
              e.userId === order.userId &&
              e.productId === item.productId &&
              !e.revokedAt &&
              e.expiresAt === null,
          );
          if (lifetime) continue;
          const activeSame = allEnrollments.filter(
            e =>
              e.userId === order.userId &&
              e.productId === item.productId &&
              !e.revokedAt &&
              e.expiresAt !== null &&
              e.expiresAt.getTime() > nowMs,
          );
          const startsAtMs = Math.max(
            nowMs,
            ...activeSame.map(e => e.expiresAt!.getTime()),
          );
          const enrollmentId = await r.insert("enrollments", {
            userId: order.userId,
            productId: item.productId,
            orderItemId: item.id,
            source: "purchase",
            grantedBy: null,
            startsAt: new Date(startsAtMs),
            expiresAt:
              item.accessDurationDays === null
                ? null
                : new Date(
                    startsAtMs + item.accessDurationDays * 24 * 60 * 60 * 1000,
                  ),
            revokedAt: null,
            revokedBy: null,
            revokeReason: null,
            note: `Dari pesanan ${order.orderNo}`,
            createdAt: nowDate,
            updatedAt: nowDate,
          });
          for (const grant of item.grantSnapshot) {
            await r.insert("enrollmentGrants", {
              enrollmentId,
              resourceType: grant.resourceType,
              resourceId: grant.resourceId,
              createdAt: nowDate,
            });
          }
        }
        const proofs = await r.list("paymentProofs", { orderId: order.id });
        proofs.sort(
          (a, b) => a.uploadedAt.getTime() - b.uploadedAt.getTime() || a.id - b.id,
        );
        const latestProofId = proofs.at(-1)?.id ?? null;
        await r.update("orders", order.id, {
          status: "approved",
          reviewedAt: nowDate,
          reviewedBy: admin.id,
          rejectionReason: null,
          updatedAt: nowDate,
        });
        await addEvent(r, order.id, {
          fromStatus: order.status,
          toStatus: "approved",
          actorRole: "admin",
          actorId: admin.id,
          proofId: latestProofId,
          note:
            typeof input.note === "string" && input.note.trim()
              ? input.note.trim().slice(0, 500)
              : "Transfer terverifikasi",
        });
        return { idempotent: false };
      });

      const order = (await findOrderByNo(input.orderNo))!;
      const items = await repo.list("orderItems", { orderId: order.id });
      const itemIds = new Set(items.map(i => i.id));
      const enrollments = (await repo.list("enrollments")).filter(
        e => e.orderItemId !== null && itemIds.has(e.orderItemId),
      );
      return {
        order: await serializeOrder(order, { admin: true }),
        enrollments: await getSerializedEnrollments(enrollments),
        idempotent: outcome.idempotent,
      };
    },

    async rejectOrder(
      actor: BillingActor,
      input: { orderNo: string; reason: string },
    ) {
      const admin = requireAdmin(actor);
      const reason = validateReason(input.reason);
      await expirePendingOrders();
      const orderId = await repo.transaction(async r => {
        const found = await findOrderByNo(input.orderNo, r);
        if (!found) billingFail("Pesanan tidak ditemukan.", "NOT_FOUND");
        const order = await r.lock("orders", found.id);
        if (!order) billingFail("Pesanan tidak ditemukan.", "NOT_FOUND");
        if (order.status !== "payment_review") {
          billingFail(
            `Hanya pesanan berstatus payment_review yang dapat ditolak (saat ini: ${order.status}).`,
            "CONFLICT",
          );
        }
        const proofs = await r.list("paymentProofs", { orderId: order.id });
        proofs.sort(
          (a, b) => a.uploadedAt.getTime() - b.uploadedAt.getTime() || a.id - b.id,
        );
        const nowDate = now();
        await r.update("orders", order.id, {
          status: "rejected",
          reviewedAt: nowDate,
          reviewedBy: admin.id,
          rejectionReason: reason,
          updatedAt: nowDate,
        });
        await addEvent(r, order.id, {
          fromStatus: order.status,
          toStatus: "rejected",
          actorRole: "admin",
          actorId: admin.id,
          proofId: proofs.at(-1)?.id ?? null,
          note: reason,
        });
        return order.id;
      });
      const order = (await repo.get("orders", orderId))!;
      return { order: await serializeOrder(order, { admin: true }) };
    },

    // ── Admin: produk & harga ───────────────────────────────────────────────
    async listAdminProducts(actor: BillingActor) {
      requireAdmin(actor);
      const [products, grants] = await Promise.all([
        repo.list("products"),
        repo.list("productGrants"),
      ]);
      products.sort((a, b) => a.sortOrder - b.sortOrder || a.id - b.id);
      return {
        products: products.map(p =>
          serializeProduct(
            p,
            grants
              .filter(g => g.productId === p.id)
              .map(g => ({ resourceType: g.resourceType, resourceId: g.resourceId })),
          ),
        ),
      };
    },

    async createProduct(actor: BillingActor, input: BillingProductInput) {
      requireAdmin(actor);
      const values = await buildProductValues(input, null, null);
      const nowDate = now();
      const productId = await repo.transaction(async r => {
        const code =
          typeof input.code === "string" && input.code.trim()
            ? input.code.trim().slice(0, 64)
            : await createUniqueCode(values.name, r);
        if (!/^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(code)) {
          billingFail("code hanya boleh huruf, angka, titik, underscore, dan tanda minus.", "BAD_REQUEST");
        }
        let slug: string;
        if (typeof input.slug === "string" && input.slug.trim()) {
          slug = input.slug.trim();
          if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug) || slug.length > 180) {
            billingFail("slug hanya huruf kecil, angka, dan tanda minus.", "BAD_REQUEST");
          }
        } else {
          slug = await createUniqueSlug(values.name, r);
        }
        await assertUniqueProductFields({ code, slug }, null, r);
        const id = await r.insert("products", {
          code,
          slug,
          name: values.name,
          description: values.description,
          productType: values.productType,
          price: values.price,
          accessDurationDays: values.accessDurationDays,
          isActive: values.isActive,
          isPublic: values.isPublic,
          sortOrder: values.sortOrder,
          createdBy: actor.id,
          createdAt: nowDate,
          updatedAt: nowDate,
        });
        for (const grant of values.grants) {
          await r.insert("productGrants", {
            productId: id,
            resourceType: grant.resourceType,
            resourceId: grant.resourceId,
            createdAt: nowDate,
          });
        }
        return id;
      });
      const product = (await repo.get("products", productId))!;
      return {
        product: serializeProduct(product, await productGrantsOf(productId)),
      };
    },

    async updateProduct(actor: BillingActor, input: BillingProductUpdateInput) {
      requireAdmin(actor);
      const nowDate = now();
      const productId = await repo.transaction(async r => {
        const current = await r.lock("products", input.id);
        if (!current) billingFail("Produk tidak ditemukan.", "NOT_FOUND");
        const existingGrants = await productGrantsOf(current.id, r);
        const values = await buildProductValues(
          input,
          current,
          existingGrants,
        );
        const code =
          input.code !== undefined
            ? String(input.code ?? "").trim().slice(0, 64)
            : current.code;
        if (!code || !/^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(code)) {
          billingFail("code tidak valid.", "BAD_REQUEST");
        }
        const slug = input.slug !== undefined ? String(input.slug ?? "").trim() : current.slug;
        if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug) || slug.length > 180) {
          billingFail("slug hanya huruf kecil, angka, dan tanda minus.", "BAD_REQUEST");
        }
        await assertUniqueProductFields({ code, slug }, current.id, r);
        await r.update("products", current.id, {
          code,
          slug,
          name: values.name,
          description: values.description,
          productType: values.productType,
          price: values.price,
          accessDurationDays: values.accessDurationDays,
          isActive: values.isActive,
          isPublic: values.isPublic,
          sortOrder: values.sortOrder,
          updatedAt: nowDate,
        });
        if (input.grants !== undefined) {
          const oldGrants = await r.list("productGrants", {
            productId: current.id,
          });
          for (const oldGrant of oldGrants) {
            await r.remove("productGrants", oldGrant.id);
          }
          for (const grant of values.grants) {
            await r.insert("productGrants", {
              productId: current.id,
              resourceType: grant.resourceType,
              resourceId: grant.resourceId,
              createdAt: nowDate,
            });
          }
        }
        return current.id;
      });
      const product = (await repo.get("products", productId))!;
      return {
        product: serializeProduct(product, await productGrantsOf(productId)),
      };
    },

    // ── Admin: enrollment manual ────────────────────────────────────────────
    async listUserEnrollments(actor: BillingActor, userId: number) {
      requireAdmin(actor);
      if (userExists && !(await userExists(userId))) {
        billingFail("Pengguna tidak ditemukan.", "NOT_FOUND");
      }
      const enrollments = (await repo.list("enrollments", { userId })).sort(
        (a, b) => b.id - a.id,
      );
      const summary = getUserSummary ? await getUserSummary(userId) : null;
      return {
        user: summary ?? { id: userId },
        enrollments: await getSerializedEnrollments(enrollments),
      };
    },

    async grantEnrollment(
      actor: BillingActor,
      input: BillingEnrollmentInput,
    ) {
      const admin = requireAdmin(actor);
      if (!Number.isInteger(input.userId) || input.userId <= 0) {
        billingFail("userId tidak valid.", "BAD_REQUEST");
      }
      if (userExists && !(await userExists(input.userId))) {
        billingFail("Pengguna tidak ditemukan.", "NOT_FOUND");
      }
      const hasProduct = input.productId !== undefined && input.productId !== null;
      const hasResource = input.resource !== undefined && input.resource !== null;
      if (hasProduct === hasResource) {
        billingFail("Pilih tepat satu: productId atau resource.", "BAD_REQUEST");
      }
      let product: Product | null = null;
      let grants: BillingGrant[];
      let durationDays: number | null;
      if (hasProduct) {
        product = (await repo.get("products", input.productId!)) ?? null;
        if (!product) billingFail("Produk tidak ditemukan.", "NOT_FOUND");
        grants = await productGrantsOf(product.id);
        durationDays =
          input.durationDays !== undefined
            ? validateDuration(input.durationDays)
            : product.accessDurationDays;
      } else {
        const raw = input.resource!;
        if (!raw || raw.resourceType === "all") {
          billingFail("Cakupan konten langsung tidak valid.", "BAD_REQUEST");
        }
        grants = [await validateGrant(raw, false)];
        if (input.durationDays === undefined) {
          billingFail(
            "durationDays wajib untuk enrollment konten langsung (null = permanen).",
            "BAD_REQUEST",
          );
        }
        durationDays = validateDuration(input.durationDays);
      }

      const nowDate = now();
      const nowMs = nowDate.getTime();
      let startsAtMs = nowMs;
      if (input.startsAt !== undefined) {
        startsAtMs = Date.parse(input.startsAt);
        if (!Number.isFinite(startsAtMs)) {
          billingFail("startsAt harus tanggal ISO yang valid.", "BAD_REQUEST");
        }
      }
      if (durationDays !== null && startsAtMs + durationDays * 86400000 <= startsAtMs) {
        billingFail("Durasi tidak valid.", "BAD_REQUEST");
      }

      if (product && input.extendFromCurrent) {
        const existing = (await repo.list("enrollments", { userId: input.userId })).filter(
          e =>
            e.productId === product!.id &&
            !e.revokedAt &&
            (e.expiresAt === null || e.expiresAt.getTime() > nowMs),
        );
        if (existing.some(e => e.expiresAt === null)) {
          billingFail("Pengguna sudah memiliki akses permanen untuk produk ini.", "CONFLICT");
        }
        if (existing.length) {
          startsAtMs = Math.max(
            startsAtMs,
            ...existing.map(e => e.expiresAt!.getTime()),
          );
        }
      }

      const enrollmentId = await repo.transaction(async r => {
        const id = await r.insert("enrollments", {
          userId: input.userId,
          productId: product?.id ?? null,
          orderItemId: null,
          source: "admin_grant",
          grantedBy: admin.id,
          startsAt: new Date(startsAtMs),
          expiresAt:
            durationDays === null
              ? null
              : new Date(startsAtMs + durationDays * 86400000),
          revokedAt: null,
          revokedBy: null,
          revokeReason: null,
          note:
            typeof input.note === "string" && input.note.trim()
              ? input.note.trim().slice(0, 500)
              : null,
          createdAt: nowDate,
          updatedAt: nowDate,
        });
        for (const grant of grants) {
          await r.insert("enrollmentGrants", {
            enrollmentId: id,
            resourceType: grant.resourceType,
            resourceId: grant.resourceId,
            createdAt: nowDate,
          });
        }
        return id;
      });
      const [enrollment] = await getSerializedEnrollments([
        (await repo.get("enrollments", enrollmentId))!,
      ]);
      return { enrollment };
    },

    async revokeEnrollment(
      actor: BillingActor,
      enrollmentId: number,
      reasonInput: string,
    ) {
      const admin = requireAdmin(actor);
      const reason = validateReason(reasonInput);
      const nowDate = now();
      const enrollmentIdToLoad = await repo.transaction(async r => {
        const enrollment = await r.lock("enrollments", enrollmentId);
        if (!enrollment) billingFail("Enrollment tidak ditemukan.", "NOT_FOUND");
        if (enrollment.revokedAt) return { id: enrollment.id, idempotent: true };
        await r.update("enrollments", enrollment.id, {
          revokedAt: nowDate,
          revokedBy: admin.id,
          revokeReason: reason,
          updatedAt: nowDate,
        });
        return { id: enrollment.id, idempotent: false };
      });
      const [enrollment] = await getSerializedEnrollments([
        (await repo.get("enrollments", enrollmentIdToLoad.id))!,
      ]);
      return { enrollment, idempotent: enrollmentIdToLoad.idempotent };
    },

    // ── Rekening bank ───────────────────────────────────────────────────────
    async listActiveBankAccounts() {
      const accounts = (await repo.list("bankAccounts", { isActive: true })).sort(
        (a, b) => a.sortOrder - b.sortOrder || a.id - b.id,
      );
      return { accounts };
    },

    async listAdminBankAccounts(actor: BillingActor) {
      requireAdmin(actor);
      const accounts = (await repo.list("bankAccounts")).sort(
        (a, b) => a.sortOrder - b.sortOrder || a.id - b.id,
      );
      return { accounts };
    },

    async createBankAccount(
      actor: BillingActor,
      input: {
        bankName: string;
        accountNumber: string;
        accountHolder: string;
        branch?: string | null;
        notes?: string | null;
        isActive?: boolean;
        sortOrder?: number;
      },
    ) {
      const admin = requireAdmin(actor);
      const values = normalizeBankAccountInput(input, null);
      const existing = await repo.list("bankAccounts");
      if (
        existing.some(
          a =>
            a.bankName === values.bankName &&
            a.accountNumber === values.accountNumber,
        )
      ) {
        billingFail("Rekening dengan bank dan nomor yang sama sudah ada.", "CONFLICT");
      }
      const nowDate = now();
      const id = await repo.insert("bankAccounts", {
        ...values,
        createdBy: admin.id,
        createdAt: nowDate,
        updatedAt: nowDate,
      });
      return { account: (await repo.get("bankAccounts", id))! };
    },

    async updateBankAccount(
      actor: BillingActor,
      id: number,
      input: Partial<{
        bankName: string;
        accountNumber: string;
        accountHolder: string;
        branch: string | null;
        notes: string | null;
        isActive: boolean;
        sortOrder: number;
      }>,
    ) {
      requireAdmin(actor);
      const account = await repo.get("bankAccounts", id);
      if (!account) billingFail("Rekening bank tidak ditemukan.", "NOT_FOUND");
      const values = normalizeBankAccountInput(input, account);
      const existing = await repo.list("bankAccounts");
      if (
        existing.some(
          a =>
            a.id !== id &&
            a.bankName === values.bankName &&
            a.accountNumber === values.accountNumber,
        )
      ) {
        billingFail("Rekening dengan bank dan nomor yang sama sudah ada.", "CONFLICT");
      }
      await repo.update("bankAccounts", id, {
        ...values,
        updatedAt: now(),
      });
      return { account: (await repo.get("bankAccounts", id))! };
    },
  };
}

function normalizeBankAccountInput(
  input: Partial<{
    bankName: string;
    accountNumber: string;
    accountHolder: string;
    branch: string | null;
    notes: string | null;
    isActive: boolean;
    sortOrder: number;
  }>,
  existing: BankAccount | null,
) {
  const bankName = String(input.bankName ?? existing?.bankName ?? "").trim();
  const accountNumber = String(
    input.accountNumber ?? existing?.accountNumber ?? "",
  ).trim();
  const accountHolder = String(
    input.accountHolder ?? existing?.accountHolder ?? "",
  ).trim();
  if (!bankName || !accountNumber || !accountHolder) {
    billingFail(
      "bankName, accountNumber, dan accountHolder wajib diisi.",
      "BAD_REQUEST",
    );
  }
  if (bankName.length > 100 || accountNumber.length > 50 || accountHolder.length > 150) {
    billingFail("Data rekening terlalu panjang.", "BAD_REQUEST");
  }
  const isActive = input.isActive ?? existing?.isActive ?? true;
  if (typeof isActive !== "boolean") {
    billingFail("isActive harus boolean.", "BAD_REQUEST");
  }
  const sortOrder = input.sortOrder ?? existing?.sortOrder ?? 0;
  if (!Number.isInteger(sortOrder)) {
    billingFail("sortOrder harus bilangan bulat.", "BAD_REQUEST");
  }
  return {
    bankName,
    accountNumber,
    accountHolder,
    branch:
      input.branch !== undefined
        ? input.branch
          ? String(input.branch).trim().slice(0, 150)
          : null
        : (existing?.branch ?? null),
    notes:
      input.notes !== undefined
        ? input.notes
          ? String(input.notes).trim().slice(0, 255)
          : null
        : (existing?.notes ?? null),
    isActive,
    sortOrder,
  };
}

export type BillingService = ReturnType<typeof createBillingService>;
