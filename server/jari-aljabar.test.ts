import { describe, expect, it } from "vitest";
import { appRouter } from "./routers";
import { COOKIE_NAME } from "../shared/const";
import type { TrpcContext } from "./_core/context";

type AuthenticatedUser = NonNullable<TrpcContext["user"]>;

function createAuthContext(role: "user" | "admin" | "teacher" = "user"): { ctx: TrpcContext; clearedCookies: any[] } {
  const clearedCookies: any[] = [];
  const user: AuthenticatedUser = {
    id: 1,
    openId: "test-user-openid",
    email: "test@example.com",
    name: "Test User",
    loginMethod: "manus",
    role,
    createdAt: new Date(),
    updatedAt: new Date(),
    lastSignedIn: new Date(),
  };
  const ctx: TrpcContext = {
    user,
    req: { protocol: "https", headers: {} } as TrpcContext["req"],
    res: {
      clearCookie: (name: string, options: Record<string, unknown>) => {
        clearedCookies.push({ name, options });
      },
    } as TrpcContext["res"],
  };
  return { ctx, clearedCookies };
}

function createPublicContext(): TrpcContext {
  return {
    user: null,
    req: { protocol: "https", headers: {} } as TrpcContext["req"],
    res: {
      clearCookie: () => {},
    } as TrpcContext["res"],
  };
}

describe("auth.logout", () => {
  it("clears the session cookie and reports success", async () => {
    const { ctx, clearedCookies } = createAuthContext();
    const caller = appRouter.createCaller(ctx);
    const result = await caller.auth.logout();
    expect(result).toEqual({ success: true });
    expect(clearedCookies).toHaveLength(1);
    expect(clearedCookies[0]?.name).toBe(COOKIE_NAME);
    expect(clearedCookies[0]?.options).toMatchObject({
      maxAge: -1,
      secure: true,
      sameSite: "none",
      httpOnly: true,
      path: "/",
    });
  });
});

describe("auth.me", () => {
  it("returns null for unauthenticated users", async () => {
    const ctx = createPublicContext();
    const caller = appRouter.createCaller(ctx);
    const result = await caller.auth.me();
    expect(result).toBeNull();
  });

  it("returns user for authenticated users", async () => {
    const { ctx } = createAuthContext();
    const caller = appRouter.createCaller(ctx);
    const result = await caller.auth.me();
    expect(result).not.toBeNull();
    expect(result?.name).toBe("Test User");
  });
});

describe("levels.list", () => {
  it("returns levels array (public procedure)", async () => {
    const ctx = createPublicContext();
    const caller = appRouter.createCaller(ctx);
    // This will try to connect to DB; if DB is available, returns array
    const result = await caller.levels.list();
    expect(Array.isArray(result)).toBe(true);
  });
});

describe("badges.list", () => {
  it("returns badges array (public procedure)", async () => {
    const ctx = createPublicContext();
    const caller = appRouter.createCaller(ctx);
    const result = await caller.badges.list();
    expect(Array.isArray(result)).toBe(true);
  });
});

describe("exercises.getByLevel", () => {
  it("returns exercises for a level WITHOUT authentication (publicProcedure)", async () => {
    // Bug fix: exercises.getByLevel must work without auth (publicProcedure)
    // Previously the frontend was blocking this with enabled: isAuthenticated
    const ctx = createPublicContext(); // unauthenticated context
    const caller = appRouter.createCaller(ctx);
    const result = await caller.exercises.getByLevel({ levelId: 1, isAssessment: false });
    expect(Array.isArray(result)).toBe(true);
    // If DB is available, should return actual exercises WITHOUT the answer key
    if (result.length > 0) {
      expect(result[0]).toHaveProperty("id");
      expect(result[0]).toHaveProperty("question");
      expect(result[0]).not.toHaveProperty("correctAnswer");
      expect(Array.isArray(result[0].options)).toBe(true);
      expect(result[0].options.length).toBeGreaterThanOrEqual(2);
      expect(result[0].isAssessment).toBe(false);
    }
  });

  it("returns assessment questions for a level WITHOUT authentication", async () => {
    const ctx = createPublicContext();
    const caller = appRouter.createCaller(ctx);
    // exercises.getByLevel with isAssessment=true should also work as public
    const result = await caller.exercises.getByLevel({ levelId: 1, isAssessment: true });
    expect(Array.isArray(result)).toBe(true);
    if (result.length > 0) {
      expect(result[0]).not.toHaveProperty("correctAnswer");
      expect(result[0].isAssessment).toBe(true);
    }
  });

  it("levels.getById works WITHOUT authentication (publicProcedure)", async () => {
    // Bug fix: levels.getById must work without auth (publicProcedure)
    // The procedure may throw "Level not found" if DB has no data in test env
    const ctx = createPublicContext();
    const caller = appRouter.createCaller(ctx);
    try {
      const result = await caller.levels.getById({ id: 1 });
      // If DB available, should return level data
      expect(result).toHaveProperty("id");
      expect(result).toHaveProperty("name");
    } catch (err: any) {
      // Acceptable: DB not available or level doesn't exist in test env
      // The key point is that it does NOT throw UNAUTHORIZED
      expect(err.message).not.toContain("UNAUTHORIZED");
      expect(err.message).not.toContain("Unauthorized");
    }
  });
});

describe("admin procedures", () => {
  it("throws forbidden for non-admin users", async () => {
    const { ctx } = createAuthContext("user");
    const caller = appRouter.createCaller(ctx);
    await expect(caller.admin.getUsers()).rejects.toThrow("Forbidden");
  });
});
