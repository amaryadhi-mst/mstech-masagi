import crypto from "node:crypto";
import { ENV } from "./_core/env";

export const MATERIAL_VIEW_TOKEN_TTL_MS = 5 * 60 * 1000;

function getSigningSecret(): string {
  if (!ENV.cookieSecret) {
    throw new Error("JWT_SECRET belum dikonfigurasi; token materi tidak dapat dibuat");
  }
  return ENV.cookieSecret;
}

function sign(payload: string): string {
  return crypto.createHmac("sha256", getSigningSecret()).update(payload).digest("hex");
}

/**
 * Short-lived signed token for streaming one material file into an iframe.
 * Format (before base64url): materialId:userId:expiryMs:hmacSha256.
 */
export function createMaterialViewToken(
  materialId: number,
  userId: number,
  now: number = Date.now(),
): { token: string; expiresAt: number } {
  const expiresAt = now + MATERIAL_VIEW_TOKEN_TTL_MS;
  const payload = `${materialId}:${userId}:${expiresAt}`;
  const token = Buffer.from(`${payload}:${sign(payload)}`).toString("base64url");
  return { token, expiresAt };
}

export type MaterialViewTokenPayload = {
  materialId: number;
  userId: number;
  expiresAt: number;
};

export function verifyMaterialViewToken(
  token: string,
  now: number = Date.now(),
): MaterialViewTokenPayload | null {
  try {
    const decoded = Buffer.from(token, "base64url").toString("utf-8");
    const parts = decoded.split(":");
    if (parts.length !== 4) return null;
    const [materialIdRaw, userIdRaw, expiryRaw, receivedHmac] = parts;
    if (!/^\d+$/.test(materialIdRaw) || !/^\d+$/.test(userIdRaw) || !/^\d+$/.test(expiryRaw)) return null;

    const materialId = Number(materialIdRaw);
    const userId = Number(userIdRaw);
    const expiresAt = Number(expiryRaw);
    if (!Number.isSafeInteger(materialId) || !Number.isSafeInteger(userId) || !Number.isSafeInteger(expiresAt)) return null;
    if (now > expiresAt) return null;

    const expected = Buffer.from(sign(`${materialId}:${userId}:${expiresAt}`), "hex");
    const received = Buffer.from(receivedHmac, "hex");
    if (expected.length !== received.length || !crypto.timingSafeEqual(expected, received)) return null;

    return { materialId, userId, expiresAt };
  } catch {
    return null;
  }
}
