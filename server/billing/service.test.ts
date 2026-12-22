import { describe, expect, it } from "vitest";
import { createMemoryBillingRepository } from "./memoryRepository";
import {
  createBillingService,
  type BillingActor,
  type BillingProductInput,
} from "./service";

const ADMIN: BillingActor = { id: 4, role: "admin", name: "Admin", email: "admin@test" };
const RINA: BillingActor = { id: 1, role: "user", name: "Rina", email: "rina@test" };
const BUDI: BillingActor = { id: 2, role: "user", name: "Budi", email: "budi@test" };
const TEACHER: BillingActor = { id: 5, role: "teacher", name: "Guru", email: "guru@test" };

const KNOWN_LEVELS = new Set([9, 10, 14]);
const KNOWN_LESSONS: Record<number, number> = { 101: 9, 102: 9, 103: 9 };

function createHarness() {
  let currentMs = Date.parse("2026-12-22T03:00:00.000Z");
  const repo = createMemoryBillingRepository();
  const service = createBillingService(repo, {
    now: () => new Date(currentMs),
    resourceExists: async (resourceType, resourceId) => {
      if (resourceType === "all") return resourceId === 0;
      if (resourceType === "level" || resourceType === "assessment") return KNOWN_LEVELS.has(resourceId);
      if (resourceType === "lesson") return resourceId in KNOWN_LESSONS;
      if (resourceType === "video") return resourceId === 501;
      if (resourceType === "material") return resourceId === 601;
      return false;
    },
    getLessonLevelId: async lessonId => KNOWN_LESSONS[lessonId] ?? null,
    userExists: async userId => [1, 2, 4, 5].includes(userId),
    getUserSummary: async userId =>
      [
        { id: 1, name: "Rina Putri", email: "rina@test" },
        { id: 2, name: "Budi Santoso", email: "budi@test" },
        { id: 4, name: "Admin", email: "admin@test" },
      ].find(user => user.id === userId) ?? null,
  });
  return {
    repo,
    service,
    advanceHours: (hours: number) => {
      currentMs += hours * 60 * 60 * 1000;
    },
    now: () => new Date(currentMs),
  };
}

async function addProduct(
  service: ReturnType<typeof createHarness>["service"],
  overrides: Partial<BillingProductInput> = {},
) {
  const input: BillingProductInput = {
    name: "Akses Level TK1",
    productType: "single",
    price: 25000,
    accessDurationDays: null,
    grants: [{ resourceType: "level", resourceId: 9 }],
    ...overrides,
  };
  return (await service.createProduct(ADMIN, input)).product;
}

async function addBank(
  service: ReturnType<typeof createHarness>["service"],
  bankName = "BCA",
  accountNumber = "1234567890",
) {
  return (
    await service.createBankAccount(ADMIN, {
      bankName,
      accountNumber,
      accountHolder: "PT Menara Sains dan Teknologi",
    })
  ).account;
}

describe("billing catalog & product pricing", () => {
  it("admin can create, price, publish, and hide products", async () => {
    const { service } = createHarness();
    const product = await addProduct(service);
    expect(product.price).toBe(25000);
    expect(product.durationLabel).toBe("Permanen");
    expect(product.grants).toEqual([{ resourceType: "level", resourceId: 9 }]);

    const catalog = await service.listCatalog();
    expect(catalog.products.map(p => p.id)).toContain(product.id);
    expect((await service.listCatalog({ q: "tk1" })).products).toHaveLength(1);
    expect(
      (await service.listCatalog({ productType: "bundle" })).products,
    ).toHaveLength(0);

    const updated = await service.updateProduct(ADMIN, { id: product.id, price: 30000 });
    expect(updated.product.price).toBe(30000);
    expect((await service.getCatalogProduct(product.slug)).product.price).toBe(30000);

    await service.updateProduct(ADMIN, { id: product.id, isActive: false });
    expect((await service.listCatalog()).products).toHaveLength(0);
    await expect(service.getCatalogProduct(product.slug)).rejects.toMatchObject({
      code: "NOT_FOUND",
    });
    expect((await service.listAdminProducts(ADMIN)).products).toHaveLength(1);
  });

  it("validates product types, grants, price, duration, and resource existence", async () => {
    const { service } = createHarness();
    const invalid = async (overrides: Partial<BillingProductInput>) =>
      service.createProduct(ADMIN, {
        name: "Produk",
        productType: "single",
        price: 10000,
        accessDurationDays: null,
        grants: [{ resourceType: "level", resourceId: 9 }],
        ...overrides,
      });

    await expect(invalid({ price: 0 })).rejects.toMatchObject({ code: "BAD_REQUEST" });
    await expect(invalid({ productType: "all_access" })).rejects.toMatchObject({
      code: "BAD_REQUEST",
    });
    await expect(
      invalid({
        productType: "single",
        grants: [
          { resourceType: "level", resourceId: 9 },
          { resourceType: "level", resourceId: 10 },
        ],
      }),
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });
    await expect(invalid({ grants: [{ resourceType: "level", resourceId: 999 }] })).rejects.toMatchObject({
      code: "BAD_REQUEST",
    });
    await expect(invalid({ accessDurationDays: 0 })).rejects.toMatchObject({
      code: "BAD_REQUEST",
    });

    const allAccess = await invalid({
      name: "All Access 30 Hari",
      productType: "all_access",
      price: 49000,
      accessDurationDays: 30,
      grants: [{ resourceType: "all", resourceId: 0 }],
    });
    expect(allAccess.product.grants).toEqual([{ resourceType: "all", resourceId: 0 }]);

    const bundle = await invalid({
      name: "Bundel TK1 + Ujian TK2",
      productType: "bundle",
      price: 35000,
      accessDurationDays: 30,
      grants: [
        { resourceType: "level", resourceId: 9 },
        { resourceType: "assessment", resourceId: 10 },
      ],
    });
    expect(bundle.product.grants).toHaveLength(2);

    await expect(
      service.createProduct(TEACHER, {
        name: "Guru bukan admin",
        productType: "single",
        price: 1000,
        accessDurationDays: null,
        grants: [{ resourceType: "level", resourceId: 9 }],
      }),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
  });
});

describe("access gating & enrollment semantics", () => {
  it("content is free until an active public product covers it", async () => {
    const { service } = createHarness();
    expect((await service.checkAccess(RINA, { resourceType: "level", resourceId: 9 }))).toMatchObject({
      allowed: true,
      gated: false,
      reason: "free",
    });
    expect((await service.checkAccess(null, { resourceType: "lesson", resourceId: 101 }))).toMatchObject({
      allowed: true,
      gated: false,
    });

    const product = await addProduct(service);
    expect((await service.checkAccess(RINA, { resourceType: "level", resourceId: 9 }))).toMatchObject({
      allowed: false,
      gated: true,
      reason: "access_required",
    });
    expect(
      (await service.checkAccess(RINA, {
        resourceType: "lesson",
        resourceId: 101,
        parentLevelId: 9,
      })).allowed,
    ).toBe(false);
    // Level 10 tidak dijual oleh produk level 9, jadi tetap gratis.
    expect((await service.checkAccess(RINA, { resourceType: "level", resourceId: 10 }))).toMatchObject({
      allowed: true,
      gated: false,
      reason: "free",
    });
    // Guru/admin/manajer bypass.
    expect((await service.checkAccess(TEACHER, { resourceType: "level", resourceId: 9 }))).toMatchObject({
      allowed: true,
      reason: "staff_bypass",
    });

    await service.updateProduct(ADMIN, { id: product.id, isActive: false });
    expect((await service.checkAccess(RINA, { resourceType: "level", resourceId: 9 }))).toMatchObject({
      allowed: true,
      gated: false,
      reason: "free",
    });
  });

  it("manual enrollment grants only its coverage; revoke immediately closes access", async () => {
    const { service, repo } = createHarness();
    const levelProduct = await addProduct(service);

    const granted = (
      await service.grantEnrollment(ADMIN, {
        userId: RINA.id,
        productId: levelProduct.id,
        note: "Siswa mitra",
      })
    ).enrollment;
    expect(granted).toMatchObject({
      userId: RINA.id,
      productId: levelProduct.id,
      source: "admin_grant",
      grantedBy: ADMIN.id,
      status: "active",
      expiresAt: null,
    });
    expect(granted.grants).toEqual([{ resourceType: "level", resourceId: 9 }]);
    expect((await service.checkAccess(RINA, { resourceType: "level", resourceId: 9 }))).toMatchObject({
      allowed: true,
      reason: "level_grant",
    });
    expect(
      (await service.checkAccess(RINA, {
        resourceType: "lesson",
        resourceId: 101,
        parentLevelId: 9,
      })).allowed,
    ).toBe(true);

    // Grantlesson langsung untuk Budi hanya membuka lesson itu.
    const direct = (
      await service.grantEnrollment(ADMIN, {
        userId: BUDI.id,
        resource: { resourceType: "lesson", resourceId: 103 },
        durationDays: 7,
      })
    ).enrollment;
    expect(direct.source).toBe("admin_grant");
    expect(direct.expiresAt).not.toBeNull();
    expect(
      (await service.checkAccess(BUDI, {
        resourceType: "lesson",
        resourceId: 103,
        parentLevelId: 9,
      })),
    ).toMatchObject({ allowed: true, reason: "direct_grant" });
    expect(
      (await service.checkAccess(BUDI, {
        resourceType: "lesson",
        resourceId: 101,
        parentLevelId: 9,
      })).allowed,
    ).toBe(false);
    expect((await service.checkAccess(BUDI, { resourceType: "level", resourceId: 9 })).allowed).toBe(false);

    await expect(
      service.revokeEnrollment(ADMIN, direct.id, ""),
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });
    const revoked = await service.revokeEnrollment(ADMIN, direct.id, "Salah peserta");
    expect(revoked.enrollment).toMatchObject({
      status: "revoked",
      revokedBy: ADMIN.id,
      revokeReason: "Salah peserta",
    });
    expect(
      (await service.checkAccess(BUDI, {
        resourceType: "lesson",
        resourceId: 103,
        parentLevelId: 9,
      })).allowed,
    ).toBe(false);
    const again = await service.revokeEnrollment(ADMIN, direct.id, "Salah peserta");
    expect(again.idempotent).toBe(true);
    expect((await repo.list("enrollments")).find(e => e.id === direct.id)).toBeTruthy();

    await expect(
      service.grantEnrollment(TEACHER, { userId: RINA.id, productId: levelProduct.id }),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(
      service.grantEnrollment(ADMIN, {
        userId: RINA.id,
        resource: { resourceType: "lesson", resourceId: 103 },
      }),
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });
    await expect(
      service.grantEnrollment(ADMIN, {
        userId: 999,
        productId: levelProduct.id,
      }),
    ).rejects.toMatchObject({ code: "NOT_FOUND" });
  });

  it("separately priced exam only gates the exam; direct assessment grant opens it", async () => {
    const { service } = createHarness();
    await addProduct(service, {
      name: "Ujian Level TK2",
      price: 15000,
      accessDurationDays: 30,
      grants: [{ resourceType: "assessment", resourceId: 10 }],
    });
    expect((await service.checkAccess(RINA, { resourceType: "level", resourceId: 10 }))).toMatchObject({
      allowed: true,
      gated: false,
    });
    expect((await service.checkAccess(RINA, { resourceType: "assessment", resourceId: 10 }))).toMatchObject({
      allowed: false,
      gated: true,
    });
    await service.grantEnrollment(ADMIN, {
      userId: RINA.id,
      resource: { resourceType: "assessment", resourceId: 10 },
      durationDays: null,
    });
    expect((await service.checkAccess(RINA, { resourceType: "assessment", resourceId: 10 }))).toMatchObject({
      allowed: true,
      reason: "direct_grant",
    });
    expect((await service.checkAccess(RINA, { resourceType: "level", resourceId: 10 })).gated).toBe(false);
  });

  it("scheduled and expiring manual enrollments follow startsAt/expiresAt", async () => {
    const { service, advanceHours } = createHarness();
    await addProduct(service, {
      name: "Akses Level TK2",
      price: 20000,
      accessDurationDays: 30,
      grants: [{ resourceType: "level", resourceId: 10 }],
    });
    const start = "2026-12-24T03:00:00.000Z";
    const scheduled = (
      await service.grantEnrollment(ADMIN, {
        userId: RINA.id,
        resource: { resourceType: "level", resourceId: 10 },
        startsAt: start,
        durationDays: 7,
      })
    ).enrollment;
    expect(scheduled.status).toBe("scheduled");
    expect((await service.checkAccess(RINA, { resourceType: "level", resourceId: 10 })).allowed).toBe(false);
    advanceHours(48.5);
    expect((await service.checkAccess(RINA, { resourceType: "level", resourceId: 10 })).allowed).toBe(true);
    advanceHours(7 * 24);
    expect((await service.checkAccess(RINA, { resourceType: "level", resourceId: 10 }))).toMatchObject({
      allowed: false,
      gated: true,
    });
  });
});

describe("manual transfer order flow & admin verification", () => {
  it("creates order snapshots, validates proof, rejects, re-uploads, and approves idempotently", async () => {
    const { service, repo } = createHarness();
    const product = await addProduct(service);
    const bank = await addBank(service, "BCA", "1234567890");
    expect(bank.isActive).toBe(true);
    expect((await service.listActiveBankAccounts()).accounts).toHaveLength(1);

    const created = await service.createOrder(RINA, { productId: product.id });
    expect(created.resumed).toBe(false);
    const order = created.order as any;
    expect(order.orderNo).toMatch(/^MSG-\d{6}-[0-9A-F]{6}$/);
    expect(order).toMatchObject({
      status: "pending_payment",
      subtotal: 25000,
      total: 25000,
    });
    expect(order.items).toHaveLength(1);
    expect(order.items[0]).toMatchObject({
      productId: product.id,
      unitPrice: 25000,
      accessDurationDays: null,
    });
    expect(order.items[0].grantSnapshot).toEqual([{ resourceType: "level", resourceId: 9 }]);
    expect(order.expiresAt).toBeInstanceOf(Date);
    expect(order.proofs).toEqual([]);
    expect(order.events.map((e: any) => e.toStatus)).toEqual(["pending_payment"]);

    const resumed = await service.createOrder(RINA, { productId: product.id });
    expect(resumed.resumed).toBe(true);
    expect((resumed.order as any).orderNo).toBe(order.orderNo);
    expect((await repo.list("orders")).length).toBe(1);

    // Perubahan harga setelah checkout tidak mengubah snapshot order lama.
    await service.updateProduct(ADMIN, { id: product.id, price: 30000 });
    expect(((await service.getOrder(RINA, order.orderNo)).order as any).total).toBe(25000);

    await expect(
      service.submitProof(RINA, order.orderNo, {
        storageKey: "k/1",
        originalName: "bukti.txt",
        mimeType: "text/plain",
        fileSize: 100,
      }),
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });
    await expect(
      service.submitProof(RINA, order.orderNo, {
        storageKey: "k/1",
        originalName: "bukti.jpg",
        mimeType: "image/jpeg",
        fileSize: 6 * 1024 * 1024,
      }),
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });
    await expect(
      service.submitProof(BUDI, order.orderNo, {
        storageKey: "k/1",
        originalName: "bukti.jpg",
        mimeType: "image/jpeg",
        fileSize: 1000,
      }),
    ).rejects.toMatchObject({ code: "NOT_FOUND" });
    await expect(service.getOrder(BUDI, order.orderNo)).rejects.toMatchObject({
      code: "NOT_FOUND",
    });
    await expect(service.assertCanUploadProof(RINA, order.orderNo)).resolves.toMatchObject({
      status: "pending_payment",
    });

    const proof1 = await service.submitProof(RINA, order.orderNo, {
      storageKey: "k/proof-1.jpg",
      originalName: "bukti.jpg",
      mimeType: "image/jpeg",
      fileSize: 245120,
      senderName: "Rina P.",
    });
    expect(proof1.order).toMatchObject({ status: "payment_review" });
    expect((proof1.order as any).proofs).toHaveLength(1);
    expect((proof1.order as any).proofs[0]).not.toHaveProperty("storageKey");
    expect((proof1.order as any).proofs[0].viewUrl).toBe(
      `/api/billing/proofs/${proof1.proof.id}/content`,
    );
    const proofView = await service.getProofForContent(RINA, proof1.proof.id);
    expect(proofView.proof.storageKey).toBe("k/proof-1.jpg");
    await expect(service.getProofForContent(BUDI, proof1.proof.id)).rejects.toMatchObject({
      code: "NOT_FOUND",
    });
    expect((await service.getProofForContent(ADMIN, proof1.proof.id)).proof.id).toBe(proof1.proof.id);

    await expect(
      service.listAdminOrders(RINA as any, { status: "payment_review" }),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
    const queue = await service.listAdminOrders(ADMIN, { status: "payment_review" });
    expect(queue.orders.map((o: any) => o.orderNo)).toContain(order.orderNo);
    expect((queue.orders[0] as any).buyer).toEqual({
      id: RINA.id,
      name: "Rina Putri",
      email: "rina@test",
    });

    await expect(
      service.rejectOrder(ADMIN, { orderNo: order.orderNo, reason: "   " }),
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });
    const rejected = await service.rejectOrder(ADMIN, {
      orderNo: order.orderNo,
      reason: "Nominal transfer tidak sesuai",
    });
    expect(rejected.order).toMatchObject({
      status: "rejected",
      rejectionReason: "Nominal transfer tidak sesuai",
      reviewedBy: ADMIN.id,
    });

    const proof2 = await service.submitProof(RINA, order.orderNo, {
      storageKey: "k/proof-2.jpg",
      originalName: "bukti-benar.jpg",
      mimeType: "image/jpeg",
      fileSize: 280000,
      senderName: "Rina Putri",
    });
    expect(proof2.order).toMatchObject({ status: "payment_review", rejectionReason: null });
    expect((proof2.order as any).proofs).toHaveLength(2);
    expect((proof2.order as any).events.at(-1).note).toBe("Unggah ulang bukti");

    await expect(
      service.approveOrder(BUDI, { orderNo: order.orderNo }),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
    const approved = await service.approveOrder(ADMIN, {
      orderNo: order.orderNo,
      note: "Sudah dicek",
    });
    expect(approved).toMatchObject({ idempotent: false });
    expect(approved.order).toMatchObject({
      status: "approved",
      reviewedBy: ADMIN.id,
      rejectionReason: null,
    });
    expect(approved.enrollments).toHaveLength(1);
    expect(approved.enrollments[0]).toMatchObject({
      userId: RINA.id,
      productId: product.id,
      source: "purchase",
      status: "active",
      expiresAt: null,
    });
    expect(approved.enrollments[0].grants).toEqual([{ resourceType: "level", resourceId: 9 }]);
    expect((await service.checkAccess(RINA, { resourceType: "level", resourceId: 9 }))).toMatchObject({
      allowed: true,
      reason: "level_grant",
    });
    expect(
      (await service.checkAccess(RINA, {
        resourceType: "level",
        resourceId: 9,
      })).allowed,
    ).toBe(true);

    const approvedAgain = await service.approveOrder(ADMIN, {
      orderNo: order.orderNo,
    });
    expect(approvedAgain.idempotent).toBe(true);
    expect(
      (await repo.list("enrollments")).filter(e => e.userId === RINA.id),
    ).toHaveLength(1);
    await expect(
      service.submitProof(RINA, order.orderNo, {
        storageKey: "k/3",
        originalName: "lagi.jpg",
        mimeType: "image/jpeg",
        fileSize: 1000,
      }),
    ).rejects.toMatchObject({ code: "CONFLICT" });
  });

  it("expires unpaid orders and cancels according to role/status rules", async () => {
    const { service, advanceHours } = createHarness();
    const product = await addProduct(service);

    const first = await service.createOrder(RINA, { productId: product.id });
    const firstNo = (first.order as any).orderNo as string;

    // User hanya bisa membatalkan pending_payment.
    const second = await service.createOrder(BUDI, { productId: product.id });
    const secondNo = (second.order as any).orderNo as string;
    await service.submitProof(BUDI, secondNo, {
      storageKey: "k/budi.jpg",
      originalName: "budi.jpg",
      mimeType: "image/jpeg",
      fileSize: 1000,
    });
    await expect(
      service.cancelOrder(BUDI, { orderNo: secondNo }),
    ).rejects.toMatchObject({ code: "CONFLICT" });
    const adminCancel = await service.cancelOrder(ADMIN, {
      orderNo: secondNo,
      note: "Salah transfer",
    });
    expect(adminCancel.order).toMatchObject({ status: "cancelled" });
    expect((adminCancel.order as any).events.at(-1).actorRole).toBe("admin");
    await expect(
      service.submitProof(BUDI, secondNo, {
        storageKey: "k/x.jpg",
        originalName: "x.jpg",
        mimeType: "image/jpeg",
        fileSize: 1000,
      }),
    ).rejects.toMatchObject({ code: "CONFLICT" });

    advanceHours(25);
    const myOrders = await service.listMyOrders(RINA);
    const expired = (myOrders.orders as any[]).find(o => o.orderNo === firstNo);
    expect(expired.status).toBe("expired");
    expect(expired.events.some((e: any) => e.toStatus === "expired" && e.actorRole === "system")).toBe(true);
    await expect(
      service.submitProof(RINA, firstNo, {
        storageKey: "k/late.jpg",
        originalName: "late.jpg",
        mimeType: "image/jpeg",
        fileSize: 1000,
      }),
    ).rejects.toMatchObject({ code: "CONFLICT" });

    const third = await service.createOrder(RINA, { productId: product.id });
    expect((third.order as any).orderNo).not.toBe(firstNo);
    const cancelled = await service.cancelOrder(RINA, {
      orderNo: (third.order as any).orderNo,
      note: "Salah pilih",
    });
    expect(cancelled.order).toMatchObject({ status: "cancelled" });
    expect((cancelled.order as any).events.at(-1).actorRole).toBe("user");
  });

  it("stacks renewal for the same product and blocks duplicate lifetime purchase", async () => {
    const { service, repo, advanceHours } = createHarness();
    const timed = await addProduct(service, {
      name: "Akses SD3 30 Hari",
      price: 45000,
      accessDurationDays: 30,
      grants: [{ resourceType: "level", resourceId: 14 }],
    });

    async function buyAndApprove(actor: BillingActor, productId: number) {
      const created = await service.createOrder(actor, { productId });
      const no = (created.order as any).orderNo as string;
      await service.submitProof(actor, no, {
        storageKey: `k/${no}.jpg`,
        originalName: "bukti.jpg",
        mimeType: "image/jpeg",
        fileSize: 1000,
      });
      return service.approveOrder(ADMIN, { orderNo: no });
    }

    const first = await buyAndApprove(RINA, timed.id);
    const firstEnrollment = first.enrollments[0];
    expect(firstEnrollment.expiresAt).not.toBeNull();
    expect(firstEnrollment.startsAt.getTime()).toBe(Date.parse("2026-12-22T03:00:00.000Z"));
    const firstExpiry = new Date(firstEnrollment.expiresAt).getTime();
    expect(firstExpiry - firstEnrollment.startsAt.getTime()).toBe(30 * 86400000);

    advanceHours(1);
    const second = await buyAndApprove(RINA, timed.id);
    const secondEnrollment = second.enrollments[0];
    expect(new Date(secondEnrollment.startsAt).getTime()).toBe(firstExpiry);
    expect(new Date(secondEnrollment.expiresAt).getTime()).toBe(firstExpiry + 30 * 86400000);
    expect((await repo.list("enrollments")).filter(e => e.userId === RINA.id)).toHaveLength(2);

    const permanent = await addProduct(service, {
      name: "Akses TK2 Permanen",
      price: 99000,
      accessDurationDays: null,
      grants: [{ resourceType: "level", resourceId: 10 }],
    });
    const lifetime = await buyAndApprove(RINA, permanent.id);
    expect(lifetime.enrollments[0].expiresAt).toBeNull();
    await expect(
      service.createOrder(RINA, { productId: permanent.id }),
    ).rejects.toMatchObject({ code: "CONFLICT" });
    await expect(
      service.grantEnrollment(ADMIN, {
        userId: RINA.id,
        productId: permanent.id,
        extendFromCurrent: true,
      }),
    ).rejects.toMatchObject({ code: "CONFLICT" });
  });
});

describe("bank accounts and admin enrollment extensions", () => {
  it("manages active/inactive bank accounts and validates duplicates", async () => {
    const { service } = createHarness();
    const bca = await addBank(service, "BCA", "1234567890");
    const mandiri = await addBank(service, "Mandiri", "9876543210");
    expect(mandiri.isActive).toBe(true);
    expect(
      (await service.listActiveBankAccounts()).accounts.map(a => a.id),
    ).toEqual([bca.id, mandiri.id]);

    await expect(addBank(service, "BCA", "1234567890")).rejects.toMatchObject({
      code: "CONFLICT",
    });
    const updated = await service.updateBankAccount(ADMIN, bca.id, { isActive: false });
    expect(updated.account.isActive).toBe(false);
    expect(
      (await service.listActiveBankAccounts()).accounts.map(a => a.id),
    ).toEqual([mandiri.id]);
    expect((await service.listAdminBankAccounts(ADMIN)).accounts).toHaveLength(2);
    await expect(
      service.createBankAccount(TEACHER, {
        bankName: "BRI",
        accountNumber: "1",
        accountHolder: "X",
      }),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
  });

  it("extends manual enrollment from current expiry and lists a user's enrollments", async () => {
    const { service } = createHarness();
    const product = await addProduct(service, {
      name: "Akses SD3 30 Hari",
      price: 45000,
      accessDurationDays: 30,
      grants: [{ resourceType: "level", resourceId: 14 }],
    });
    const first = (
      await service.grantEnrollment(ADMIN, {
        userId: RINA.id,
        productId: product.id,
        note: "Batch 1",
      })
    ).enrollment;
    const firstExpiry = first.expiresAt!.getTime();
    const second = (
      await service.grantEnrollment(ADMIN, {
        userId: RINA.id,
        productId: product.id,
        extendFromCurrent: true,
        note: "Perpanjangan",
      })
    ).enrollment;
    expect(second.startsAt.getTime()).toBe(firstExpiry);
    expect(second.expiresAt!.getTime()).toBe(firstExpiry + 30 * 86400000);

    const listed = await service.listUserEnrollments(ADMIN, RINA.id);
    expect(listed.user).toMatchObject({ id: RINA.id, name: "Rina Putri" });
    expect(listed.enrollments).toHaveLength(2);
    expect(listed.enrollments.map(e => e.note)).toEqual(["Perpanjangan", "Batch 1"]);
    expect(listed.enrollments.every(e => e.source === "admin_grant")).toBe(true);
  });
});
