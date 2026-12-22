import { beforeEach, describe, expect, it, vi } from "vitest";
import type { TrpcContext } from "../_core/context";

const billingMock = vi.hoisted(() => ({
  checkAccess: vi.fn(),
  checkMany: vi.fn(),
}));

vi.mock("./index", () => ({
  getBillingServiceOrNull: vi.fn(async () => billingMock),
  getBillingService: vi.fn(async () => billingMock),
}));

vi.mock("../db", async importOriginal => {
  const actual = await importOriginal<typeof import("../db")>();
  return {
    ...actual,
    getLevelById: vi.fn(),
    getExercisesByLevel: vi.fn(),
    getExerciseById: vi.fn(),
  };
});

import { appRouter } from "../routers";
import * as db from "../db";

function publicContext(): TrpcContext {
  return {
    user: null,
    req: { protocol: "https", headers: {} } as TrpcContext["req"],
    res: { clearCookie: () => {} } as TrpcContext["res"],
  };
}

beforeEach(() => {
  vi.clearAllMocks();
});

describe("billing access enforcement on existing content endpoints", () => {
  it("strips locked lesson content and keeps only granted lessons readable", async () => {
    vi.mocked(db.getLevelById).mockResolvedValue({
      id: 9,
      code: "TK1",
      name: "TK1",
      lessons: [
        { id: 101, levelId: 9, title: "Boleh", content: { steps: ["rahasia 101"] } },
        { id: 102, levelId: 9, title: "Terkunci", content: { steps: ["rahasia 102"] } },
      ],
    } as any);
    billingMock.checkMany.mockResolvedValue([
      { resourceType: "level", resourceId: 9, allowed: false, gated: true, reason: "access_required" },
      { resourceType: "lesson", resourceId: 101, allowed: true, gated: true, reason: "direct_grant" },
      { resourceType: "lesson", resourceId: 102, allowed: false, gated: true, reason: "access_required" },
    ]);

    const caller = appRouter.createCaller(publicContext());
    const result: any = await caller.levels.getById({ id: 9 });
    expect(result.access).toMatchObject({ allowed: false, reason: "access_required" });
    expect(result.lessons[0]).toMatchObject({ id: 101, locked: false, access: { allowed: true } });
    expect(result.lessons[0].content).toEqual({ steps: ["rahasia 101"] });
    expect(result.lessons[1]).toMatchObject({ id: 102, locked: true, content: null });
    expect(result.lessons[1].access.allowed).toBe(false);
    expect(billingMock.checkMany).toHaveBeenCalledWith(null, [
      { resourceType: "level", resourceId: 9 },
      { resourceType: "lesson", resourceId: 101, parentLevelId: 9 },
      { resourceType: "lesson", resourceId: 102, parentLevelId: 9 },
    ]);
  });

  it("rejects a locked practice request and returns no questions", async () => {
    vi.mocked(db.getExercisesByLevel).mockResolvedValue([
      { id: 5, levelId: 9, question: "1 + 1 = ?", correctAnswer: 2, options: [2, 3], isAssessment: false },
    ] as any);
    billingMock.checkAccess.mockResolvedValue({
      resourceType: "level",
      resourceId: 9,
      allowed: false,
      gated: true,
      reason: "access_required",
    });
    const caller = appRouter.createCaller(publicContext());
    await expect(
      caller.exercises.getByLevel({ levelId: 9, isAssessment: false }),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });

    billingMock.checkAccess.mockResolvedValue({
      resourceType: "level",
      resourceId: 9,
      allowed: true,
      gated: true,
      reason: "level_grant",
    });
    const result: any = await caller.exercises.getByLevel({ levelId: 9, isAssessment: false });
    expect(result).toHaveLength(1);
    expect(result[0]).not.toHaveProperty("correctAnswer");
    expect(result[0].options).toEqual([2, 3]);
  });

  it("checks exam access separately before serving assessment questions", async () => {
    vi.mocked(db.getExercisesByLevel).mockResolvedValue([
      { id: 6, levelId: 9, question: "2 + 2 = ?", correctAnswer: 4, options: [4, 5], isAssessment: true },
    ] as any);
    billingMock.checkAccess.mockResolvedValue({
      resourceType: "assessment",
      resourceId: 9,
      allowed: false,
      gated: true,
      reason: "access_required",
    });
    const caller = appRouter.createCaller({
      ...publicContext(),
      user: {
        id: 1,
        openId: "test",
        name: "Test",
        email: "test@test.local",
        loginMethod: "test",
        role: "user",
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
    });
    await expect(caller.assessment.getQuestions({ levelId: 9 })).rejects.toMatchObject({
      code: "FORBIDDEN",
    });
    expect(billingMock.checkAccess).toHaveBeenCalledWith(
      expect.objectContaining({ id: 1, role: "user" }),
      { resourceType: "assessment", resourceId: 9, parentLevelId: undefined },
    );
  });
});
