import "dotenv/config";
import { createHash, randomUUID } from "node:crypto";
import express from "express";
import { createServer } from "http";
import net from "net";
import multer from "multer";
import { Readable } from "stream";
import { createExpressMiddleware } from "@trpc/server/adapters/express";
import { registerOAuthRoutes } from "./oauth";
import { appRouter } from "../routers";
import { createContext } from "./context";
import { serveStatic, setupVite } from "./vite";
import { storageGet, storagePut } from "../storage";
import { getDb } from "../db";
import { teacherMaterials, users } from "../../drizzle/schema";
import { eq, and } from "drizzle-orm";
import { sdk } from "./sdk";
import { verifyMaterialViewToken } from "../materialToken";
import { canManageContent } from "../../shared/roles";
import { TRPCError } from "@trpc/server";
import { getBillingService, getBillingServiceOrNull } from "../billing";
import { BILLING_LIMITS } from "../billing/constants";
import {
  detectProofMimeType,
  extensionForProofMime,
} from "../billing/proofFile";

function sendBillingRestError(res: express.Response, error: unknown) {
  if (error instanceof TRPCError) {
    const status =
      error.code === "UNAUTHORIZED"
        ? 401
        : error.code === "FORBIDDEN"
          ? 403
          : error.code === "NOT_FOUND"
            ? 404
            : error.code === "CONFLICT"
              ? 409
              : error.code === "BAD_REQUEST"
                ? 400
                : 500;
    return res.status(status).json({
      ok: false,
      error: { code: error.code, message: error.message },
    });
  }
  console.error("[Billing] REST error:", error);
  return res.status(500).json({
    ok: false,
    error: { code: "INTERNAL_SERVER_ERROR", message: "Terjadi kesalahan pada server." },
  });
}

function isPortAvailable(port: number): Promise<boolean> {
  return new Promise(resolve => {
    const server = net.createServer();
    server.listen(port, () => {
      server.close(() => resolve(true));
    });
    server.on("error", () => resolve(false));
  });
}

async function findAvailablePort(startPort: number = 3000): Promise<number> {
  for (let port = startPort; port < startPort + 20; port++) {
    if (await isPortAvailable(port)) {
      return port;
    }
  }
  throw new Error(`No available port found starting from ${startPort}`);
}

async function startServer() {
  const app = express();
  const server = createServer(app);
  // Configure body parser with larger size limit for file uploads
  app.use(express.json({ limit: "50mb" }));
  app.use(express.urlencoded({ limit: "50mb", extended: true }));
  // OAuth callback under /api/oauth/callback
  registerOAuthRoutes(app);

  // File upload endpoint for teacher/admin materials
  const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 20 * 1024 * 1024 } });
  const ALLOWED_MATERIAL_MIME: Record<string, string> = {
    pdf: "application/pdf",
    ppt: "application/vnd.ms-powerpoint",
    pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
    doc: "application/msword",
    docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  };
  app.post("/api/upload/material", upload.single("file"), async (req: any, res: any) => {
    try {
      // Verify session
      let user: any;
      try { user = await sdk.authenticateRequest(req); } catch { return res.status(403).json({ error: 'Unauthorized' }); }
      if (!user || !canManageContent(user.role)) {
        return res.status(403).json({ error: 'Forbidden' });
      }
      if (!req.file) return res.status(400).json({ error: 'No file uploaded' });
      const ext = req.file.originalname.split('.').pop()?.toLowerCase() || '';
      const contentType = ALLOWED_MATERIAL_MIME[ext];
      if (!contentType) {
        return res.status(400).json({ error: 'Tipe file tidak didukung. Gunakan PDF, PPT, PPTX, DOC, atau DOCX.' });
      }
      const key = `materials/${Date.now()}-${Math.random().toString(36).slice(2)}.${ext}`;
      // Use the extension's known MIME type instead of trusting the browser's
      // Content-Type, which could otherwise be used to serve HTML/SVG inline.
      const { url } = await storagePut(key, req.file.buffer, contentType);
      return res.json({ url, key, filename: req.file.originalname });
    } catch (err: any) {
      console.error('[Upload] Error:', err);
      return res.status(500).json({ error: err.message || 'Upload failed' });
    }
  });
  // File proxy endpoint for students - streams file content without exposing raw S3 URL
  app.get("/api/material/view/:id", async (req: any, res: any) => {
    try {
      // Verify session - must be logged in
      let user: any;
      try { user = await sdk.authenticateRequest(req); } catch { return res.status(401).json({ error: 'Login required' }); }
      if (!user) return res.status(401).json({ error: 'Login required' });

      const materialId = parseInt(req.params.id);
      if (isNaN(materialId)) return res.status(400).json({ error: 'Invalid material ID' });

      const db = await getDb();
      if (!db) return res.status(500).json({ error: 'Database unavailable' });

      // Fetch material from DB
      const rows = await db.select().from(teacherMaterials)
        .where(and(
          eq(teacherMaterials.id, materialId),
          eq(teacherMaterials.isActive, true),
          eq(teacherMaterials.status, "approved"),
        ));
      if (!rows.length) return res.status(404).json({ error: 'Material not found' });

      const material = rows[0];
      const billing = await getBillingServiceOrNull();
      if (billing) {
        const access = await billing.checkAccess(user, { resourceType: "material", resourceId: materialId });
        if (!access.allowed) {
          return res.status(403).json({ error: "Akses diperlukan. Silakan beli produk atau hubungi admin." });
        }
      }
      const fileUrl = material.fileUrl;

      // Stream file from S3 to browser with inline disposition (no download)
      const response = await fetch(fileUrl);
      if (!response.ok) return res.status(502).json({ error: 'Failed to fetch file' });

      const contentType = response.headers.get('content-type') || 'application/octet-stream';
      res.setHeader('Content-Type', contentType);
      res.setHeader('Content-Disposition', 'inline'); // inline = view in browser, not download
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Cache-Control', 'private, max-age=300');
      // Pipe the response body to client
      const readable = Readable.fromWeb(response.body as any);
      readable.pipe(res);
    } catch (err: any) {
      console.error('[MaterialProxy] Error:', err);
      return res.status(500).json({ error: err.message || 'Proxy error' });
    }
  });

  // Token-based file proxy endpoint for iframe embedding (token from materials.getViewToken)
  app.get("/api/material/token-view", async (req: any, res: any) => {
    try {
      const tokenParam = req.query.token as string;
      if (!tokenParam) return res.status(400).json({ error: 'Token required' });
      // Verify expiry and HMAC signature with the configured secret only.
      const tokenPayload = verifyMaterialViewToken(tokenParam);
      if (!tokenPayload) return res.status(401).json({ error: 'Token tidak valid atau sudah kedaluwarsa' });
      const materialId = tokenPayload.materialId;
      const db = await getDb();
      if (!db) return res.status(500).json({ error: 'Database unavailable' });
      const rows = await db.select().from(teacherMaterials)
        .where(and(
          eq(teacherMaterials.id, materialId),
          eq(teacherMaterials.isActive, true),
          eq(teacherMaterials.status, "approved"),
        ));
      if (!rows.length) return res.status(404).json({ error: 'Material not found' });
      const [materialUser] = await db.select().from(users).where(eq(users.id, tokenPayload.userId)).limit(1);
      if (!materialUser) return res.status(401).json({ error: "Sesi tidak valid" });
      const billing = await getBillingServiceOrNull();
      if (billing) {
        const access = await billing.checkAccess(materialUser, { resourceType: "material", resourceId: materialId });
        if (!access.allowed) {
          return res.status(403).json({ error: "Akses diperlukan. Silakan beli produk atau hubungi admin." });
        }
      }
      const fileUrl = rows[0].fileUrl;
      const response = await fetch(fileUrl);
      if (!response.ok) return res.status(502).json({ error: 'Failed to fetch file' });
      const contentType = response.headers.get('content-type') || 'application/pdf';
      res.setHeader('Content-Type', contentType);
      res.setHeader('Content-Disposition', 'inline');
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Cache-Control', 'private, max-age=300');
      const readable = Readable.fromWeb(response.body as any);
      readable.pipe(res);
    } catch (err: any) {
      console.error('[TokenProxy] Error:', err);
      return res.status(500).json({ error: err.message || 'Proxy error' });
    }
  });

  // ─── BILLING: bukti transfer privat ───────────────────────────────────────
  const proofUpload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: BILLING_LIMITS.proofMaxBytes },
  });
  app.post(
    "/api/billing/orders/:orderNo/proofs",
    (req: any, res: any, next: any) => {
      proofUpload.single("file")(req, res, (err: any) => {
        if (err) {
          const tooLarge = err?.code === "LIMIT_FILE_SIZE";
          return res.status(400).json({
            ok: false,
            error: {
              code: "BAD_REQUEST",
              message: tooLarge
                ? "Ukuran bukti maksimal 5 MB."
                : "Upload bukti tidak valid.",
            },
          });
        }
        next();
      });
    },
    async (req: any, res: any) => {
      try {
        let user: any;
        try {
          user = await sdk.authenticateRequest(req);
        } catch {
          return res.status(401).json({ ok: false, error: { code: "UNAUTHORIZED", message: "Silakan masuk terlebih dahulu." } });
        }
        if (!user) {
          return res.status(401).json({ ok: false, error: { code: "UNAUTHORIZED", message: "Silakan masuk terlebih dahulu." } });
        }
        if (!req.file) {
          return res.status(400).json({ ok: false, error: { code: "BAD_REQUEST", message: "File bukti wajib diunggah pada field 'file'." } });
        }
        const mimeType = detectProofMimeType(req.file.buffer);
        if (!mimeType) {
          return res.status(400).json({
            ok: false,
            error: { code: "BAD_REQUEST", message: "Tipe bukti tidak didukung. Gunakan JPG, PNG, WebP, atau PDF." },
          });
        }
        const billing = await getBillingService();
        await billing.assertCanUploadProof(user, req.params.orderNo);
        const objectKey = `billing/proofs/${req.params.orderNo}/${Date.now()}-${randomUUID()}.${extensionForProofMime(mimeType)}`;
        const checksumSha256 = createHash("sha256").update(req.file.buffer).digest("hex");
        const stored = await storagePut(objectKey, req.file.buffer, mimeType);
        const result = await billing.submitProof(user, req.params.orderNo, {
          storageKey: stored.key,
          originalName: req.file.originalname,
          mimeType,
          fileSize: req.file.size,
          checksumSha256,
          senderName: typeof req.body?.senderName === "string" ? req.body.senderName : null,
          note: typeof req.body?.note === "string" ? req.body.note : null,
        });
        return res.status(201).json({ ok: true, data: result });
      } catch (error) {
        return sendBillingRestError(res, error);
      }
    },
  );

  app.get("/api/billing/proofs/:proofId/content", async (req: any, res: any) => {
    try {
      let user: any;
      try {
        user = await sdk.authenticateRequest(req);
      } catch {
        return res.status(401).json({ ok: false, error: { code: "UNAUTHORIZED", message: "Silakan masuk terlebih dahulu." } });
      }
      if (!user) {
        return res.status(401).json({ ok: false, error: { code: "UNAUTHORIZED", message: "Silakan masuk terlebih dahulu." } });
      }
      const proofId = Number(req.params.proofId);
      if (!Number.isInteger(proofId) || proofId <= 0) {
        return res.status(400).json({ ok: false, error: { code: "BAD_REQUEST", message: "ID bukti tidak valid." } });
      }
      const billing = await getBillingService();
      const { proof } = await billing.getProofForContent(user, proofId);
      const { url } = await storageGet(proof.storageKey);
      const response = await fetch(url);
      if (!response.ok || !response.body) {
        return res.status(502).json({ ok: false, error: { code: "BAD_GATEWAY", message: "Gagal mengambil file bukti." } });
      }
      res.setHeader("Content-Type", proof.mimeType);
      res.setHeader("Content-Disposition", "inline");
      res.setHeader("X-Content-Type-Options", "nosniff");
      res.setHeader("Cache-Control", "private, no-store");
      const readable = Readable.fromWeb(response.body as any);
      readable.on("error", () => {
        if (!res.headersSent) res.status(502).json({ ok: false, error: { code: "BAD_GATEWAY", message: "Gagal mengalirkan file bukti." } });
        else res.destroy();
      });
      readable.pipe(res);
    } catch (error) {
      if (!res.headersSent) return sendBillingRestError(res, error);
      res.destroy();
    }
  });

  // tRPC API
  app.use(
    "/api/trpc",
    createExpressMiddleware({
      router: appRouter,
      createContext,
    })
  );
  // development mode uses Vite, production mode uses static files
  if (process.env.NODE_ENV === "development") {
    await setupVite(app, server);
  } else {
    serveStatic(app);
  }

  const preferredPort = parseInt(process.env.PORT || "3000");
  const port = await findAvailablePort(preferredPort);

  if (port !== preferredPort) {
    console.log(`Port ${preferredPort} is busy, using port ${port} instead`);
  }

  server.listen(port, () => {
    console.log(`Server running on http://localhost:${port}/`);
  });
}

startServer().catch(console.error);
