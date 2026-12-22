import { describe, expect, it } from "vitest";
import type { TrpcContext } from "../_core/context";
import { createBillingRouter } from "./router";
import { createMemoryBillingRepository } from "./memoryRepository";
import { createBillingService, type BillingActor } from "./service";

function userContext(role: "user" | "admin" | "teacher" = "user", id = 1): TrpcContext {
  return {
    user: {
      id,
      openId: `test-${id}`,
      name: role === "admin" ? "Admin" : "Test User",
      email: `${role}-${id}@test.local`,
      loginMethod: "test",
      role,
      schoolId: null,
      totalPoints: 0,
      currentLevelId: 1,
      verificationStatus: "pending",
      subscriptionType: "trial",
      verifiedAt: null,
      verifiedBy: null,
      verificationNote: null,
      biodataCompleted: false,
      createdAt: new Date(),
      updatedAt: new Date(),
      lastSignedIn: new Date(),
    },
    req: { protocol: "https", headers: {} } as TrpcContext["req"],
    res: { clearCookie: () => {} } as TrpcContext["res"],
  };
}

function publicContext(): TrpcContext {
  return {
    user: null,
    req: { protocol: "https", headers: {} } as TrpcContext["req"],
    res: { clearCookie: () => {} } as TrpcContext["res"],
  };
}

function createRouterHarness() {
  let nowMs = Date.parse("2026-12-22T03:00:00.000Z");
  const repo = createMemoryBillingRepository();
  const service = createBillingService(repo, {
    now: () => new Date(nowMs),
    resourceExists: async (resourceType, resourceId) => {
      if (resourceType === "all") return resourceId === 0;
      if (resourceType === "level" || resourceType === "assessment") {
        return [9, 10, 14].includes(resourceId);
      }
      if (resourceType === "lesson") return [101, 102, 103].includes(resourceId);
      return false;
    },
    getLessonLevelId: async lessonId => ([101, 102, 103].includes(lessonId) ? 9 : null),
    userExists: async userId => [1, 2, 5].includes(userId),
    getUserSummary: async userId => ({ id: userId, name: "Test User", email: `${userId}@test.local` }),
  });
  const router = createBillingRouter(async () => service);
  return { service, repo, router };
}

const ADMIN_INPUT = {
  name: "Akses Level TK1",
  productType: "single" as const,
  price: 25000,
  accessDurationDays: null,
  grants: [{ resourceType: "level" as const, resourceId: 9 }],
};

describe("billing tRPC router", () => {
  it("public catalog is readable; non-admin cannot manage products", async () => {
    const { router } = createRouterHarness();
    const admin = router.createCaller(userContext("admin", 4));
    const publicCaller = router.createCaller(publicContext());
    const user = router.createCaller(userContext("user", 1));

    await expect(publicCaller.catalog.list()).resolves.toEqual({ products: [] });
    const created = await admin.admin.products.create(ADMIN_INPUT);
    expect(created.product.price).toBe(25000);
    const catalog = await publicCaller.catalog.list({ q: "tk1" });
    expect(catalog.products).toHaveLength(1);
    expect((await publicCaller.catalog.getBySlug({ slug: created.product.slug })).product.id).toBe(
      created.product.id,
    );

    await expect(
      user.admin.products.create({ ...ADMIN_INPUT, price: 1000 }),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(
      router.createCaller(userContext("teacher", 5)).admin.products.create(ADMIN_INPUT),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(publicCaller.catalog.getBySlug({ slug: "tidak-ada" })).rejects.toMatchObject({
      code: "NOT_FOUND",
    });
  });

  it("requires login for orders, rejects spoofed fields, and wires approve to access", async () => {
    const { router, service } = createRouterHarness();
    const admin = router.createCaller(userContext("admin", 4));
    const user = router.createCaller(userContext("user", 1));
    const guest = router.createCaller(publicContext());
    const teacher = router.createCaller(userContext("teacher", 5));

    const product = (await admin.admin.products.create(ADMIN_INPUT)).product;
    await expect(guest.orders.create({ productId: product.id })).rejects.toMatchObject({
      code: "UNAUTHORIZED",
    });
    await expect(
      user.orders.create({ productId: product.id, total: 1 } as any),
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });

    const before = await user.access.check({ resourceType: "level", resourceId: 9 });
    expect(before).toMatchObject({ allowed: false, gated: true, reason: "access_required" });
    expect(await teacher.access.check({ resourceType: "level", resourceId: 9 })).toMatchObject({
      allowed: true,
      reason: "staff_bypass",
    });
    expect(
      await service.checkAccess({ id: 1, role: "user" } as BillingActor, {
        resourceType: "level",
        resourceId: 9,
      }),
    ).toMatchObject({ allowed: false });

    const created = await user.orders.create({ productId: product.id, note: "Belajar TK1" });
    const order = created.order as any;
    expect(created.resumed).toBe(false);
    expect(order.total).toBe(25000);
    expect(order.items[0].unitPrice).toBe(25000);
    expect(order.status).toBe("pending_payment");
    expect((await user.orders.myList()).orders).toHaveLength(1);
    expect((await user.orders.get({ orderNo: order.orderNo })).order.orderNo).toBe(order.orderNo);

    const proof = await service.submitProof(
      { id: 1, role: "user" } as BillingActor,
      order.orderNo,
      {
        storageKey: "k/test.jpg",
        originalName: "bukti.jpg",
        mimeType: "image/jpeg",
        fileSize: 120000,
      },
    );
    expect(proof.order).toMatchObject({ status: "payment_review" });
    expect((await admin.admin.orders.list({ status: "payment_review" })).orders).toHaveLength(1);
    await expect(
      user.admin.orders.approve({ orderNo: order.orderNo }),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(
      admin.admin.orders.reject({ orderNo: order.orderNo, reason: "   " }),
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });

    const approved = await admin.admin.orders.approve({ orderNo: order.orderNo });
    expect(approved.idempotent).toBe(false);
    expect(approved.order.status).toBe("approved");
    expect(approved.enrollments).toHaveLength(1);
    const after = await user.access.check({ resourceType: "level", resourceId: 9 });
    expect(after).toMatchObject({ allowed: true, reason: "level_grant" });
    const again = await admin.admin.orders.approve({ orderNo: order.orderNo });
    expect(again.idempotent).toBe(true);
  });

  it("admin can grant/revoke manual enrollment and manage bank accounts", async () => {
    const { router } = createRouterHarness();
    const admin = router.createCaller(userContext("admin", 4));
    const user = router.createCaller(userContext("user", 1));
    const teacher = router.createCaller(userContext("teacher", 5));

    const product = (
      await admin.admin.products.create({
        name: "Akses Level TK2",
        productType: "single",
        price: 20000,
        accessDurationDays: 30,
        grants: [{ resourceType: "level", resourceId: 10 }],
      })
    ).product;

    expect((await user.access.check({ resourceType: "level", resourceId: 10 })).allowed).toBe(false);
    const granted = await admin.admin.enrollments.grant({
      userId: 1,
      resource: { resourceType: "level", resourceId: 10 },
      durationDays: 7,
      note: "Program remedial",
    });
    expect(granted.enrollment).toMatchObject({ source: "admin_grant", status: "active" });
    expect((await user.access.check({ resourceType: "level", resourceId: 10 }))).toMatchObject({
      allowed: true,
      reason: "level_grant",
    });
    const listed = await admin.admin.enrollments.listByUser({ userId: 1 });
    expect(listed.enrollments).toHaveLength(1);
    expect(listed.enrollments[0].productId).toBeNull();

    await expect(
      teacher.admin.enrollments.grant({ userId: 1, productId: product.id }),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(
      admin.admin.enrollments.grant({ userId: 1, productId: product.id, resource: { resourceType: "level", resourceId: 10 } }),
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });
    const revoked = await admin.admin.enrollments.revoke({
      enrollmentId: granted.enrollment.id,
      reason: "Sudah selesai",
    });
    expect(revoked.enrollment.status).toBe("revoked");
    expect((await user.access.check({ resourceType: "level", resourceId: 10 })).allowed).toBe(false);

    await expect(
      teacher.admin.bankAccounts.create({
        bankName: "BCA",
        accountNumber: "123",
        accountHolder: "PT MST",
      }),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
    const bank = await admin.admin.bankAccounts.create({
      bankName: "BCA",
      accountNumber: "1234567890",
      accountHolder: "PT Menara Sains dan Teknologi",
    });
    expect(bank.account.isActive).toBe(true);
    expect((await user.bankAccounts.listActive()).accounts).toHaveLength(1);
    await admin.admin.bankAccounts.update({ id: bank.account.id, isActive: false });
    expect((await user.bankAccounts.listActive()).accounts).toHaveLength(0);
  });
});
