import { describe, expect, it } from "vitest";
import { detectProofMimeType, extensionForProofMime } from "./proofFile";

describe("proof file signature detection", () => {
  it("detects JPEG, PNG, WebP, and PDF from magic bytes", () => {
    expect(detectProofMimeType(Buffer.from([0xff, 0xd8, 0xff, 0x00]))).toBe("image/jpeg");
    expect(detectProofMimeType(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))).toBe("image/png");
    expect(detectProofMimeType(Buffer.from("RIFF1234WEBP", "ascii"))).toBe("image/webp");
    expect(detectProofMimeType(Buffer.from("%PDF-1.7", "ascii"))).toBe("application/pdf");
  });

  it("rejects a text/HTML/script file with a fake extension", () => {
    expect(detectProofMimeType(Buffer.from("<html><script>alert(1)</script>", "ascii"))).toBeNull();
    expect(detectProofMimeType(Buffer.from("hello world", "ascii"))).toBeNull();
    expect(detectProofMimeType(Buffer.from([0x25, 0x50]))).toBeNull();
  });

  it("returns safe file extensions", () => {
    expect(extensionForProofMime("image/jpeg")).toBe("jpg");
    expect(extensionForProofMime("image/png")).toBe("png");
    expect(extensionForProofMime("image/webp")).toBe("webp");
    expect(extensionForProofMime("application/pdf")).toBe("pdf");
    expect(extensionForProofMime("text/html")).toBe("bin");
  });
});
