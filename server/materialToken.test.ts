import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";

let tokenModule: typeof import("./materialToken");

beforeEach(async () => {
  vi.resetModules();
  process.env.JWT_SECRET = "test-secret-for-material-token";
  tokenModule = await import("./materialToken");
});

afterAll(() => {
  delete process.env.JWT_SECRET;
});

describe("material view token", () => {
  it("creates a token that verifies with the right payload", () => {
    const now = 1_800_000_000_000;
    const { token, expiresAt } = tokenModule.createMaterialViewToken(42, 7, now);
    expect(expiresAt).toBe(now + tokenModule.MATERIAL_VIEW_TOKEN_TTL_MS);
    expect(tokenModule.verifyMaterialViewToken(token, now + 1)).toEqual({
      materialId: 42,
      userId: 7,
      expiresAt,
    });
  });

  it("rejects a tampered signature", () => {
    const { token } = tokenModule.createMaterialViewToken(42, 7);
    const [materialId, userId, expiry, hmac] = Buffer.from(token, "base64url").toString("utf-8").split(":");
    const replacement = hmac.startsWith("a") ? "b" : "a";
    const tampered = Buffer.from(`${materialId}:${userId}:${expiry}:${replacement}${hmac.slice(1)}`).toString("base64url");
    expect(tokenModule.verifyMaterialViewToken(tampered)).toBeNull();
  });

  it("rejects an expired token", () => {
    const now = 1_800_000_000_000;
    const { token, expiresAt } = tokenModule.createMaterialViewToken(42, 7, now);
    expect(tokenModule.verifyMaterialViewToken(token, expiresAt + 1)).toBeNull();
  });

  it("rejects a token signed with a different secret", async () => {
    const { token } = tokenModule.createMaterialViewToken(42, 7);
    vi.resetModules();
    process.env.JWT_SECRET = "a-different-secret";
    const otherModule = await import("./materialToken");
    expect(otherModule.verifyMaterialViewToken(token)).toBeNull();
  });
});
