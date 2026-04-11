import "dotenv/config";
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
import { storagePut } from "../storage";
import { getDb } from "../db";
import { teacherMaterials } from "../../drizzle/schema";
import { eq, and } from "drizzle-orm";
import { sdk } from "./sdk";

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
  app.post("/api/upload/material", upload.single("file"), async (req: any, res: any) => {
    try {
      // Verify session
      let user: any;
      try { user = await sdk.authenticateRequest(req); } catch { return res.status(403).json({ error: 'Unauthorized' }); }
      if (!user || !['admin', 'teacher'].includes(user.role)) {
        return res.status(403).json({ error: 'Forbidden' });
      }
      if (!req.file) return res.status(400).json({ error: 'No file uploaded' });
      const ext = req.file.originalname.split('.').pop()?.toLowerCase() || 'bin';
      const key = `materials/${Date.now()}-${Math.random().toString(36).slice(2)}.${ext}`;
      const { url } = await storagePut(key, req.file.buffer, req.file.mimetype);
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
        .where(and(eq(teacherMaterials.id, materialId), eq(teacherMaterials.isActive, true)));
      if (!rows.length) return res.status(404).json({ error: 'Material not found' });

      const material = rows[0];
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
      // Decode and verify token
      let decoded: string;
      try { decoded = Buffer.from(tokenParam, 'base64url').toString('utf-8'); } catch { return res.status(400).json({ error: 'Invalid token' }); }
      const parts = decoded.split(':');
      if (parts.length !== 4) return res.status(400).json({ error: 'Invalid token format' });
      const [materialIdStr, , expiryStr, hmacReceived] = parts;
      const expiry = parseInt(expiryStr);
      if (isNaN(expiry) || Date.now() > expiry) return res.status(401).json({ error: 'Token expired' });
      const secret = process.env.JWT_SECRET || 'fallback-secret';
      const payload = `${materialIdStr}:${parts[1]}:${expiryStr}`;
      const crypto = await import('crypto');
      const hmacExpected = crypto.createHmac('sha256', secret).update(payload).digest('hex');
      if (hmacReceived !== hmacExpected) return res.status(401).json({ error: 'Invalid token signature' });
      const materialId = parseInt(materialIdStr);
      const db = await getDb();
      if (!db) return res.status(500).json({ error: 'Database unavailable' });
      const rows = await db.select().from(teacherMaterials)
        .where(and(eq(teacherMaterials.id, materialId), eq(teacherMaterials.isActive, true)));
      if (!rows.length) return res.status(404).json({ error: 'Material not found' });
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
