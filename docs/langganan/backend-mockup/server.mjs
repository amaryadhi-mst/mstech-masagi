/**
 * MSTech Masagi — Billing Backend Mockup
 * ---------------------------------------
 * Server mock stateful dengan data in-memory, tanpa dependensi eksternal.
 * Tujuannya untuk memperjelas kontrak API & alur backend sebelum implementasi
 * produksi. Ini BUKAN backend produksi: tidak ada database, sesi asli, atau
 * penyimpanan file nyata.
 *
 * Jalankan:  node server.mjs
 * Default :  http://127.0.0.1:8787
 *
 * Identitas simulasi dikirim lewat header `x-mock-user`:
 *   guest | user-1 | user-2 | user-3 | admin-1 | teacher-1 | manager-1
 */

import http from "node:http";
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import crypto from "node:crypto";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const QUIET = process.env.MOCK_QUIET === "1";
const DEFAULT_PORT = Number(process.env.PORT || 8787);

export const LIMITS = {
  paymentWindowHours: 24,
  proofMaxBytes: 5 * 1024 * 1024,
  allowedProofMimeTypes: ["image/jpeg", "image/png", "image/webp", "application/pdf"],
  maxDurationDays: 3650,
};

const PRODUCT_TYPES = ["single", "bundle", "all_access"];
const RESOURCE_TYPES = [
  "all", "level", "lesson", "assessment", "video", "material",
  "extra_exercise", "other_subject", "teacher_exercise",
];
const RESOURCE_LABELS = {
  all: "Semua konten",
  level: "Level",
  lesson: "Pelajaran",
  assessment: "Ujian",
  video: "Video",
  material: "Materi",
  extra_exercise: "Latihan tambahan",
  other_subject: "Mata pelajaran lain",
  teacher_exercise: "Latihan guru",
};
const ADMIN_ROLES = new Set(["admin"]);
const STAFF_ROLES = new Set(["admin", "teacher", "school_manager"]);

class HttpError extends Error {
  constructor(status, code, message, details = undefined) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

const badRequest = (message, details) => new HttpError(400, "BAD_REQUEST", message, details);
const unauthorized = (message = "Silakan masuk terlebih dahulu") => new HttpError(401, "UNAUTHORIZED", message);
const forbidden = (message = "Anda tidak memiliki izin untuk aksi ini") => new HttpError(403, "FORBIDDEN", message);
const notFound = (message = "Data tidak ditemukan") => new HttpError(404, "NOT_FOUND", message);
const conflict = (message, details) => new HttpError(409, "CONFLICT", message, details);

const nowIso = () => new Date().toISOString();
const addDays = (ms, days) => new Date(ms + days * 24 * 60 * 60 * 1000).toISOString();
const nextId = (items) => (items.length ? Math.max(...items.map(item => item.id)) + 1 : 1);
const clone = (value) => JSON.parse(JSON.stringify(value));

function nextNestedId(store, key) {
  let max = 0;
  for (const order of store.orders) {
    for (const item of order[key] || []) max = Math.max(max, item.id);
  }
  return max + 1;
}

function createStore() {
  const users = [
    { id: 1, name: "Rina Putri", email: "rina@email.com", role: "user" },
    { id: 2, name: "Budi Santoso", email: "budi.s@email.com", role: "user" },
    { id: 3, name: "Siti Aminah", email: "siti.a@email.com", role: "user" },
    { id: 4, name: "Admin MSTech", email: "admin@mstechmasagi.id", role: "admin" },
    { id: 5, name: "Guru MSTech", email: "guru@mstechmasagi.id", role: "teacher" },
    { id: 6, name: "Manajer Sekolah", email: "manajer@mstechmasagi.id", role: "school_manager" },
  ];

  const resources = {
    level: {
      9: { id: 9, code: "TK1", title: "TK1 — Mengenal Angka 1–5", orderIndex: 1 },
      10: { id: 10, code: "TK2", title: "TK2 — Mengenal Angka 6–10", orderIndex: 2 },
      14: { id: 14, code: "SD3", title: "SD3 — Perkalian Jari 6–9", orderIndex: 6 },
    },
    lesson: {
      101: { id: 101, levelId: 9, title: "Mengenal Angka 1 dan 2" },
      102: { id: 102, levelId: 9, title: "Mengenal Angka 3 dan 4" },
      103: { id: 103, levelId: 9, title: "Mengenal Angka 5" },
      104: { id: 104, levelId: 9, title: "Menghitung Benda 1–5" },
      121: { id: 121, levelId: 14, title: "Perkalian Jari: Konsep Dasar" },
      122: { id: 122, levelId: 14, title: "Perkalian 6×6 sampai 6×9" },
    },
    assessment: {
      9: { id: 9, levelId: 9, title: "Ujian Level TK1" },
      10: { id: 10, levelId: 10, title: "Ujian Level TK2" },
      13: { id: 13, levelId: 13, title: "Ujian Level SD2" },
    },
    video: {
      501: { id: 501, title: "Tutorial Penjumlahan Jari" },
    },
    material: {
      601: { id: 601, title: "Modul Penjumlahan Kelas 1" },
    },
    extra_exercise: {},
    other_subject: {},
    teacher_exercise: {},
  };

  const products = [
    {
      id: 1, code: "all-access-30d", name: "All-Access 30 Hari", slug: "all-access-30-hari",
      description: "Akses semua level, latihan, ujian, video, dan materi selama 30 hari.",
      productType: "all_access", price: 49000, accessDurationDays: 30,
      isActive: true, isPublic: true, sortOrder: 1, createdBy: 4,
      grants: [{ resourceType: "all", resourceId: 0 }],
      createdAt: "2026-12-01T00:00:00.000Z", updatedAt: "2026-12-01T00:00:00.000Z",
    },
    {
      id: 2, code: "all-access-90d", name: "All-Access 90 Hari", slug: "all-access-90-hari",
      description: "Akses semua konten selama 90 hari — lebih hemat.",
      productType: "all_access", price: 129000, accessDurationDays: 90,
      isActive: true, isPublic: true, sortOrder: 2, createdBy: 4,
      grants: [{ resourceType: "all", resourceId: 0 }],
      createdAt: "2026-12-01T00:00:00.000Z", updatedAt: "2026-12-01T00:00:00.000Z",
    },
    {
      id: 3, code: "level-tk1", name: "Akses Level TK1 — Mengenal Angka 1–5", slug: "akses-level-tk1",
      description: "Semua pelajaran, latihan, dan ujian Level TK1. Sekali bayar, akses permanen.",
      productType: "single", price: 25000, accessDurationDays: null,
      isActive: true, isPublic: true, sortOrder: 10, createdBy: 4,
      grants: [{ resourceType: "level", resourceId: 9 }],
      createdAt: "2026-12-01T00:00:00.000Z", updatedAt: "2026-12-01T00:00:00.000Z",
    },
    {
      id: 4, code: "ujian-tk2", name: "Ujian Level TK2", slug: "ujian-level-tk2",
      description: "Akses ujian Level TK2 selama 30 hari.",
      productType: "single", price: 15000, accessDurationDays: 30,
      isActive: true, isPublic: true, sortOrder: 20, createdBy: 4,
      grants: [{ resourceType: "assessment", resourceId: 10 }],
      createdAt: "2026-12-01T00:00:00.000Z", updatedAt: "2026-12-01T00:00:00.000Z",
    },
    {
      id: 5, code: "pelajaran-103", name: "Pelajaran: Mengenal Angka 5", slug: "pelajaran-mengenal-angka-5",
      description: "Akses satu pelajaran Mengenal Angka 5 selamanya.",
      productType: "single", price: 7000, accessDurationDays: null,
      isActive: true, isPublic: true, sortOrder: 30, createdBy: 4,
      grants: [{ resourceType: "lesson", resourceId: 103 }],
      createdAt: "2026-12-01T00:00:00.000Z", updatedAt: "2026-12-01T00:00:00.000Z",
    },
    {
      id: 6, code: "level-sd3-30d", name: "Akses Level SD3 — Perkalian Jari", slug: "akses-level-sd3",
      description: "Akses Level SD3 selama 30 hari.",
      productType: "single", price: 45000, accessDurationDays: 30,
      isActive: true, isPublic: true, sortOrder: 40, createdBy: 4,
      grants: [{ resourceType: "level", resourceId: 14 }],
      createdAt: "2026-12-01T00:00:00.000Z", updatedAt: "2026-12-01T00:00:00.000Z",
    },
  ];

  const orders = [
    {
      id: 4, orderNo: "MSG-261215-9Q2R6T", userId: 2, status: "approved",
      subtotal: 25000, discountTotal: 0, total: 25000, buyerNote: null,
      expiresAt: "2026-12-16T07:05:00.000Z", paymentSubmittedAt: "2026-12-15T07:00:00.000Z",
      reviewedAt: "2026-12-15T07:15:00.000Z", reviewedBy: 4, rejectionReason: null,
      items: [{
        id: 4, productId: 3, productName: "Akses Level TK1 — Mengenal Angka 1–5", productType: "single",
        unitPrice: 25000, quantity: 1, lineTotal: 25000, accessDurationDays: null,
        grantSnapshot: [{ resourceType: "level", resourceId: 9 }], createdAt: "2026-12-15T06:55:00.000Z",
      }],
      proofs: [{
        id: 4, uploadedBy: 2, originalName: "bukti-level-tk1.jpg", mimeType: "image/jpeg", fileSize: 198400,
        senderName: "Budi S.", note: null, uploadedAt: "2026-12-15T07:00:00.000Z",
        storageKey: "mock/proofs/4/bukti-level-tk1.jpg",
      }],
      events: [
        { id: 10, fromStatus: null, toStatus: "pending_payment", actorRole: "user", actorId: 2, proofId: null, note: "Pesanan dibuat", createdAt: "2026-12-15T06:55:00.000Z" },
        { id: 11, fromStatus: "pending_payment", toStatus: "payment_review", actorRole: "user", actorId: 2, proofId: 4, note: "Bukti diunggah", createdAt: "2026-12-15T07:00:00.000Z" },
        { id: 12, fromStatus: "payment_review", toStatus: "approved", actorRole: "admin", actorId: 4, proofId: 4, note: "Transfer terverifikasi", createdAt: "2026-12-15T07:15:00.000Z" },
      ],
      createdAt: "2026-12-15T06:55:00.000Z", updatedAt: "2026-12-15T07:15:00.000Z",
    },
    {
      id: 1, orderNo: "MSG-261221-4T8B2C", userId: 1, status: "rejected",
      subtotal: 25000, discountTotal: 0, total: 25000, buyerNote: null,
      expiresAt: "2026-12-23T13:35:00.000Z", paymentSubmittedAt: "2026-12-21T13:42:00.000Z",
      reviewedAt: "2026-12-21T14:00:00.000Z", reviewedBy: 4,
      rejectionReason: "Nominal transfer Rp24.000, seharusnya Rp25.000.",
      items: [{
        id: 1, productId: 3, productName: "Akses Level TK1 — Mengenal Angka 1–5", productType: "single",
        unitPrice: 25000, quantity: 1, lineTotal: 25000, accessDurationDays: null,
        grantSnapshot: [{ resourceType: "level", resourceId: 9 }], createdAt: "2026-12-21T13:35:00.000Z",
      }],
      proofs: [{
        id: 1, uploadedBy: 1, originalName: "bukti-transfer.jpg", mimeType: "image/jpeg", fileSize: 245120,
        senderName: "Rina P.", note: null, uploadedAt: "2026-12-21T13:42:00.000Z",
        storageKey: "mock/proofs/1/bukti-transfer.jpg",
      }],
      events: [
        { id: 1, fromStatus: null, toStatus: "pending_payment", actorRole: "user", actorId: 1, proofId: null, note: "Pesanan dibuat", createdAt: "2026-12-21T13:35:00.000Z" },
        { id: 2, fromStatus: "pending_payment", toStatus: "payment_review", actorRole: "user", actorId: 1, proofId: 1, note: "Bukti diunggah", createdAt: "2026-12-21T13:42:00.000Z" },
        { id: 3, fromStatus: "payment_review", toStatus: "rejected", actorRole: "admin", actorId: 4, proofId: 1, note: "Nominal transfer Rp24.000, seharusnya Rp25.000.", createdAt: "2026-12-21T14:00:00.000Z" },
      ],
      createdAt: "2026-12-21T13:35:00.000Z", updatedAt: "2026-12-21T14:00:00.000Z",
    },
    {
      id: 2, orderNo: "MSG-261221-5U9C7D", userId: 2, status: "payment_review",
      subtotal: 129000, discountTotal: 0, total: 129000, buyerNote: null,
      expiresAt: "2026-12-23T02:05:00.000Z", paymentSubmittedAt: "2026-12-22T02:15:00.000Z",
      reviewedAt: null, reviewedBy: null, rejectionReason: null,
      items: [{
        id: 2, productId: 2, productName: "All-Access 90 Hari", productType: "all_access",
        unitPrice: 129000, quantity: 1, lineTotal: 129000, accessDurationDays: 90,
        grantSnapshot: [{ resourceType: "all", resourceId: 0 }], createdAt: "2026-12-22T02:05:00.000Z",
      }],
      proofs: [{
        id: 2, uploadedBy: 2, originalName: "bukti-all-access.jpg", mimeType: "image/jpeg", fileSize: 312900,
        senderName: "Budi Santoso", note: null, uploadedAt: "2026-12-22T02:15:00.000Z",
        storageKey: "mock/proofs/2/bukti-all-access.jpg",
      }],
      events: [
        { id: 4, fromStatus: null, toStatus: "pending_payment", actorRole: "user", actorId: 2, proofId: null, note: "Pesanan dibuat", createdAt: "2026-12-22T02:05:00.000Z" },
        { id: 5, fromStatus: "pending_payment", toStatus: "payment_review", actorRole: "user", actorId: 2, proofId: 2, note: "Bukti diunggah", createdAt: "2026-12-22T02:15:00.000Z" },
      ],
      createdAt: "2026-12-22T02:05:00.000Z", updatedAt: "2026-12-22T02:15:00.000Z",
    },
    {
      id: 3, orderNo: "MSG-261222-3W8E1F", userId: 3, status: "payment_review",
      subtotal: 15000, discountTotal: 0, total: 15000, buyerNote: null,
      expiresAt: "2026-12-23T03:12:00.000Z", paymentSubmittedAt: "2026-12-22T03:20:00.000Z",
      reviewedAt: null, reviewedBy: null, rejectionReason: null,
      items: [{
        id: 3, productId: 4, productName: "Ujian Level TK2", productType: "single",
        unitPrice: 15000, quantity: 1, lineTotal: 15000, accessDurationDays: 30,
        grantSnapshot: [{ resourceType: "assessment", resourceId: 10 }], createdAt: "2026-12-22T03:12:00.000Z",
      }],
      proofs: [{
        id: 3, uploadedBy: 3, originalName: "bukti-ujian.jpg", mimeType: "image/jpeg", fileSize: 174300,
        senderName: "Siti Aminah", note: null, uploadedAt: "2026-12-22T03:20:00.000Z",
        storageKey: "mock/proofs/3/bukti-ujian.jpg",
      }],
      events: [
        { id: 6, fromStatus: null, toStatus: "pending_payment", actorRole: "user", actorId: 3, proofId: null, note: "Pesanan dibuat", createdAt: "2026-12-22T03:12:00.000Z" },
        { id: 7, fromStatus: "pending_payment", toStatus: "payment_review", actorRole: "user", actorId: 3, proofId: 3, note: "Bukti diunggah", createdAt: "2026-12-22T03:20:00.000Z" },
      ],
      createdAt: "2026-12-22T03:12:00.000Z", updatedAt: "2026-12-22T03:20:00.000Z",
    },
  ];

  const enrollments = [
    {
      id: 1, userId: 2, productId: 3, orderItemId: 4, source: "purchase", grantedBy: null,
      startsAt: "2026-12-15T07:15:00.000Z", expiresAt: null, revokedAt: null, revokedBy: null,
      revokeReason: null, note: "Dari pesanan MSG-261215-9Q2R6T",
      grants: [{ resourceType: "level", resourceId: 9 }],
      createdAt: "2026-12-15T07:15:00.000Z", updatedAt: "2026-12-15T07:15:00.000Z",
    },
  ];

  const bankAccounts = [
    { id: 1, bankName: "BCA", accountNumber: "1234567890", accountHolder: "PT Menara Sains dan Teknologi", branch: null, notes: "Cantumkan nomor pesanan di berita transfer", isActive: true, sortOrder: 1 },
    { id: 2, bankName: "Mandiri", accountNumber: "9876543210", accountHolder: "PT Menara Sains dan Teknologi", branch: null, notes: "Cantumkan nomor pesanan di berita transfer", isActive: true, sortOrder: 2 },
  ];

  return {
    users, resources, products, orders, enrollments, bankAccounts,
    actorKeys: {
      "user-1": 1, "user-2": 2, "user-3": 3,
      "admin-1": 4, "teacher-1": 5, "manager-1": 6,
    },
  };
}

// ─── Serialization & access helpers ───────────────────────────────────────────

function resourceTitle(store, type, id) {
  if (type === "all") return "Semua konten aktif";
  const resource = store.resources[type]?.[id];
  const label = RESOURCE_LABELS[type] || type;
  return resource ? `${label}: ${resource.title}` : `${label} #${id}`;
}

function activeEnrollments(store, userId, now = Date.now()) {
  return store.enrollments.filter(enrollment =>
    enrollment.userId === userId
    && !enrollment.revokedAt
    && Date.parse(enrollment.startsAt) <= now
    && (enrollment.expiresAt === null || Date.parse(enrollment.expiresAt) > now));
}

function enrollmentStatus(enrollment, now = Date.now()) {
  if (enrollment.revokedAt) return "revoked";
  if (Date.parse(enrollment.startsAt) > now) return "scheduled";
  if (enrollment.expiresAt !== null && Date.parse(enrollment.expiresAt) <= now) return "expired";
  return "active";
}

function serializeEnrollment(store, enrollment, now = Date.now()) {
  const product = enrollment.productId ? store.products.find(p => p.id === enrollment.productId) : null;
  return {
    id: enrollment.id,
    userId: enrollment.userId,
    productId: enrollment.productId,
    productName: product?.name ?? null,
    orderItemId: enrollment.orderItemId,
    source: enrollment.source,
    grantedBy: enrollment.grantedBy,
    startsAt: enrollment.startsAt,
    expiresAt: enrollment.expiresAt,
    revokedAt: enrollment.revokedAt,
    revokedBy: enrollment.revokedBy,
    revokeReason: enrollment.revokeReason,
    note: enrollment.note,
    status: enrollmentStatus(enrollment, now),
    grants: enrollment.grants.map(grant => ({
      ...grant, label: resourceTitle(store, grant.resourceType, grant.resourceId),
    })),
    createdAt: enrollment.createdAt,
    updatedAt: enrollment.updatedAt,
  };
}

function grantSet(store, userId, now = Date.now()) {
  const set = new Set();
  for (const enrollment of activeEnrollments(store, userId, now)) {
    for (const grant of enrollment.grants) set.add(`${grant.resourceType}:${grant.resourceId}`);
  }
  return set;
}

function hasStaffBypass(user) {
  return Boolean(user && STAFF_ROLES.has(user.role));
}

/**
 * Access resolver — mirrors the rules in RANCANGAN-DATABASE.md.
 */
function checkAccess(store, user, resourceType, resourceId, now = Date.now()) {
  if (hasStaffBypass(user)) return { allowed: true, reason: "staff_bypass" };
  if (!user) return { allowed: false, reason: "login_required" };

  const grants = grantSet(store, user.id, now);
  if (grants.has("all:0")) return { allowed: true, reason: "all_access" };
  if (resourceType === "all") return { allowed: false, reason: "no_grant" };

  let levelId = null;
  if (resourceType === "lesson") levelId = store.resources.lesson[resourceId]?.levelId ?? null;
  if (resourceType === "assessment") levelId = resourceId;

  if (levelId !== null && grants.has(`level:${levelId}`)) {
    return { allowed: true, reason: "level_grant" };
  }
  if (grants.has(`${resourceType}:${resourceId}`)) {
    return { allowed: true, reason: "direct_grant" };
  }
  return { allowed: false, reason: "no_grant" };
}

function serializeProduct(store, product) {
  return {
    id: product.id,
    code: product.code,
    name: product.name,
    slug: product.slug,
    description: product.description,
    productType: product.productType,
    price: product.price,
    accessDurationDays: product.accessDurationDays,
    durationLabel: product.accessDurationDays === null ? "Permanen" : `${product.accessDurationDays} hari`,
    isActive: product.isActive,
    isPublic: product.isPublic,
    sortOrder: product.sortOrder,
    summary: product.grants.map(grant => resourceTitle(store, grant.resourceType, grant.resourceId)).join(", "),
    grants: product.grants.map(grant => ({
      ...grant,
      label: resourceTitle(store, grant.resourceType, grant.resourceId),
    })),
    createdAt: product.createdAt,
    updatedAt: product.updatedAt,
  };
}

function serializeOrder(store, order, { admin = false } = {}) {
  const result = {
    id: order.id,
    orderNo: order.orderNo,
    userId: order.userId,
    status: order.status,
    subtotal: order.subtotal,
    discountTotal: order.discountTotal,
    total: order.total,
    buyerNote: order.buyerNote,
    expiresAt: order.expiresAt,
    paymentSubmittedAt: order.paymentSubmittedAt,
    reviewedAt: order.reviewedAt,
    reviewedBy: order.reviewedBy,
    rejectionReason: order.rejectionReason,
    items: order.items.map(item => ({
      ...item,
      grantSnapshot: item.grantSnapshot.map(grant => ({
        ...grant,
        label: resourceTitle(store, grant.resourceType, grant.resourceId),
      })),
    })),
    proofs: order.proofs.map(proof => ({
      id: proof.id,
      originalName: proof.originalName,
      mimeType: proof.mimeType,
      fileSize: proof.fileSize,
      senderName: proof.senderName,
      note: proof.note,
      uploadedAt: proof.uploadedAt,
      viewUrl: `/mock-api/proofs/${proof.id}/content`,
    })),
    events: order.events.map(event => ({ ...event })),
    createdAt: order.createdAt,
    updatedAt: order.updatedAt,
  };

  if (admin) {
    const buyer = store.users.find(user => user.id === order.userId);
    result.buyer = buyer ? { id: buyer.id, name: buyer.name, email: buyer.email } : null;
  }
  return result;
}

function addEvent(store, order, { fromStatus, toStatus, actorRole, actorId, proofId = null, note = null, createdAt = nowIso() }) {
  const event = {
    id: nextNestedId(store, "events"),
    fromStatus, toStatus, actorRole, actorId, proofId, note, createdAt,
  };
  order.events.push(event);
  return event;
}

// ─── Validation helpers ───────────────────────────────────────────────────────

function requireUser(actor) {
  if (!actor) throw unauthorized();
  return actor;
}

function requireAdmin(actor) {
  if (!actor) throw unauthorized();
  if (!ADMIN_ROLES.has(actor.role)) throw forbidden("Hanya admin yang dapat melakukan aksi ini");
  return actor;
}

function toInt(value, fieldName) {
  if (typeof value !== "number" || !Number.isInteger(value)) {
    throw badRequest(`${fieldName} harus berupa bilangan bulat`);
  }
  return value;
}

function validateResource(store, grant, { allowAll = false } = {}) {
  if (!grant || typeof grant !== "object") throw badRequest("Cakupan tidak valid");
  const resourceType = grant.resourceType;
  const resourceId = grant.resourceId;
  if (!RESOURCE_TYPES.includes(resourceType)) throw badRequest(`resourceType tidak dikenal: ${resourceType}`);
  if (typeof resourceId !== "number" || !Number.isInteger(resourceId) || resourceId < 0) {
    throw badRequest("resourceId harus bilangan bulat >= 0");
  }
  if (resourceType === "all") {
    if (!allowAll) throw badRequest("Grant all hanya boleh dipakai produk all_access");
    if (resourceId !== 0) throw badRequest("resourceId untuk grant all harus 0");
    return { resourceType, resourceId: 0 };
  }
  if (!store.resources[resourceType] || !store.resources[resourceType][resourceId]) {
    throw badRequest(`Cakupan ${resourceType} #${resourceId} tidak ditemukan`);
  }
  return { resourceType, resourceId };
}

function validateGrants(store, productType, grants) {
  if (!PRODUCT_TYPES.includes(productType)) throw badRequest("productType harus single, bundle, atau all_access");
  if (!Array.isArray(grants) || grants.length === 0) throw badRequest("Minimal satu cakupan (grants) diperlukan");

  if (productType === "all_access") {
    if (grants.length !== 1 || grants[0]?.resourceType !== "all" || grants[0]?.resourceId !== 0) {
      throw badRequest("Produk all_access harus memiliki tepat satu grant all:0");
    }
    return [{ resourceType: "all", resourceId: 0 }];
  }

  const normalized = grants.map(grant => validateResource(store, grant));
  const seen = new Set();
  for (const grant of normalized) {
    const key = `${grant.resourceType}:${grant.resourceId}`;
    if (seen.has(key)) throw badRequest(`Cakupan ganda: ${key}`);
    seen.add(key);
  }
  if (productType === "single" && normalized.length !== 1) {
    throw badRequest("Produk single harus memiliki tepat satu cakupan");
  }
  return normalized;
}

function validateDuration(value, fieldName = "accessDurationDays") {
  if (value === null) return null;
  if (typeof value !== "number" || !Number.isInteger(value) || value < 1 || value > LIMITS.maxDurationDays) {
    throw badRequest(`${fieldName} harus bilangan bulat 1–${LIMITS.maxDurationDays}, atau null untuk permanen`);
  }
  return value;
}

function validatePrice(value) {
  if (typeof value !== "number" || !Number.isInteger(value) || value < 1) {
    throw badRequest("price harus bilangan bulat rupiah minimal 1");
  }
  return value;
}

function normalizeProductInput(store, product) {
  const name = String(product.name ?? "").trim();
  if (!name) throw badRequest("name wajib diisi");
  const productType = product.productType;
  const price = validatePrice(product.price);
  const accessDurationDays = validateDuration(product.accessDurationDays ?? null);
  const grants = validateGrants(store, productType, product.grants);
  return {
    name,
    description: product.description ? String(product.description) : null,
    productType,
    price,
    accessDurationDays,
    isActive: product.isActive !== false,
    isPublic: product.isPublic !== false,
    sortOrder: Number.isInteger(product.sortOrder) ? product.sortOrder : 0,
    grants,
  };
}

function makeSlug(text) {
  return String(text).toLowerCase().normalize("NFKD")
    .replace(/[^\w\s-]/g, "").trim().replace(/[\s_]+/g, "-").replace(/-+/g, "-").slice(0, 150) || "produk";
}

// ─── Domain operations ────────────────────────────────────────────────────────

function serializeAccessSummary(store, user, now = Date.now()) {
  const active = activeEnrollments(store, user.id, now);
  const set = grantSet(store, user.id, now);
  return {
    userId: user.id,
    staffBypass: hasStaffBypass(user),
    activeEnrollments: active.map(enrollment => serializeEnrollment(store, enrollment, now)),
    effectiveGrants: Array.from(set).map(key => {
      const [resourceType, resourceId] = key.split(":");
      return { resourceType, resourceId: Number(resourceId), label: resourceTitle(store, resourceType, Number(resourceId)) };
    }),
  };
}

function findOwnedOrder(store, orderNo, actor) {
  const order = store.orders.find(item => item.orderNo === orderNo);
  // Jangan bocorkan keberadaan pesanan milik orang lain.
  if (!order || (order.userId !== actor.id && actor.role !== "admin")) throw notFound("Pesanan tidak ditemukan");
  return order;
}

function validateProofInput(body) {
  const filename = typeof body.filename === "string" ? body.filename.trim() : "";
  if (!filename) throw badRequest("filename wajib diisi (pada implementasi nyata: file multipart)");
  const mimeType = body.mimeType;
  if (!LIMITS.allowedProofMimeTypes.includes(mimeType)) {
    throw badRequest(`Tipe bukti tidak didukung. Gunakan: ${LIMITS.allowedProofMimeTypes.join(", ")}`);
  }
  const size = body.size;
  if (typeof size !== "number" || !Number.isInteger(size) || size <= 0) throw badRequest("size harus bilangan bulat > 0");
  if (size > LIMITS.proofMaxBytes) throw badRequest("Ukuran bukti maksimal 5 MB");
  return {
    filename,
    mimeType,
    size,
    senderName: typeof body.senderName === "string" && body.senderName.trim() ? body.senderName.trim().slice(0, 150) : null,
    note: typeof body.note === "string" && body.note.trim() ? body.note.trim().slice(0, 500) : null,
  };
}

function makeOrderNo(store, now) {
  const date = new Date(now);
  const y = String(date.getUTCFullYear()).slice(-2);
  const m = String(date.getUTCMonth() + 1).padStart(2, "0");
  const d = String(date.getUTCDate()).padStart(2, "0");
  for (let attempt = 0; attempt < 20; attempt++) {
    const suffix = crypto.randomBytes(3).toString("hex").toUpperCase();
    const orderNo = `MSG-${y}${m}${d}-${suffix}`;
    if (!store.orders.some(order => order.orderNo === orderNo)) return orderNo;
  }
  throw new Error("Gagal membuat nomor pesanan unik");
}

function createOrder(store, actor, body) {
  const product = store.products.find(item => item.id === body.productId);
  if (!product || !product.isActive || !product.isPublic) throw notFound("Produk tidak ditemukan atau sedang tidak dijual");
  const now = Date.now();

  const hasLifetimeAccess = store.enrollments.some(enrollment =>
    enrollment.userId === actor.id
    && enrollment.productId === product.id
    && !enrollment.revokedAt
    && enrollment.expiresAt === null
    && Date.parse(enrollment.startsAt) <= now);
  if (hasLifetimeAccess) throw conflict("Akses permanen untuk produk ini sudah aktif");

  const existingPending = store.orders.find(order =>
    order.userId === actor.id
    && order.status === "pending_payment"
    && order.items.some(item => item.productId === product.id)
    && (!order.expiresAt || Date.parse(order.expiresAt) > now));
  if (existingPending) {
    return { statusCode: 200, data: { order: serializeOrder(store, existingPending), resumed: true } };
  }

  const orderId = nextId(store.orders);
  const itemId = nextNestedId(store, "items");
  const createdAt = new Date(now).toISOString();
  const order = {
    id: orderId,
    orderNo: makeOrderNo(store, now),
    userId: actor.id,
    status: "pending_payment",
    subtotal: product.price,
    discountTotal: 0,
    total: product.price,
    buyerNote: typeof body.note === "string" && body.note.trim() ? body.note.trim().slice(0, 500) : null,
    expiresAt: new Date(now + LIMITS.paymentWindowHours * 60 * 60 * 1000).toISOString(),
    paymentSubmittedAt: null,
    reviewedAt: null,
    reviewedBy: null,
    rejectionReason: null,
    items: [{
      id: itemId,
      productId: product.id,
      productName: product.name,
      productType: product.productType,
      unitPrice: product.price,
      quantity: 1,
      lineTotal: product.price,
      accessDurationDays: product.accessDurationDays,
      grantSnapshot: clone(product.grants),
      createdAt,
    }],
    proofs: [],
    events: [],
    createdAt,
    updatedAt: createdAt,
  };
  store.orders.push(order);
  addEvent(store, order, { fromStatus: null, toStatus: "pending_payment", actorRole: "user", actorId: actor.id, note: "Pesanan dibuat", createdAt });
  return { statusCode: 201, data: { order: serializeOrder(store, order), resumed: false } };
}

function uploadProof(store, actor, order, body) {
  if (order.userId !== actor.id) throw notFound("Pesanan tidak ditemukan");
  const proofInput = validateProofInput(body);
  const now = Date.now();

  if (["approved", "cancelled", "expired"].includes(order.status)) {
    throw conflict(`Pesanan berstatus ${order.status} tidak dapat menerima bukti baru`);
  }
  if (order.status === "pending_payment" && order.expiresAt && Date.parse(order.expiresAt) <= now) {
    const fromStatus = order.status;
    order.status = "expired";
    order.updatedAt = new Date(now).toISOString();
    addEvent(store, order, { fromStatus, toStatus: "expired", actorRole: "system", actorId: null, note: "Batas waktu pembayaran terlewati" });
    throw conflict("Pesanan sudah kedaluwarsa. Buat pesanan baru atau hubungi admin.");
  }

  const fromStatus = order.status;
  const proofId = nextNestedId(store, "proofs");
  const safeName = proofInput.filename.replace(/[^\w.\-]+/g, "_").slice(-120) || "bukti";
  const proof = {
    id: proofId,
    uploadedBy: actor.id,
    originalName: proofInput.filename,
    mimeType: proofInput.mimeType,
    fileSize: proofInput.size,
    senderName: proofInput.senderName,
    note: proofInput.note,
    uploadedAt: new Date(now).toISOString(),
    storageKey: `mock/proofs/${order.id}/${proofId}-${safeName}`,
  };
  order.proofs.push(proof);
  order.status = "payment_review";
  order.paymentSubmittedAt = proof.uploadedAt;
  order.rejectionReason = null;
  order.updatedAt = proof.uploadedAt;
  addEvent(store, order, {
    fromStatus, toStatus: "payment_review", actorRole: "user", actorId: actor.id, proofId,
    note: fromStatus === "rejected" ? "Unggah ulang bukti" : "Bukti diunggah", createdAt: proof.uploadedAt,
  });
  return { statusCode: 201, data: { order: serializeOrder(store, order), proof: serializeOrder(store, order).proofs.at(-1) } };
}

function approveOrder(store, actor, order, body = {}) {
  requireAdmin(actor);
  if (order.status === "approved") {
    const enrollments = store.enrollments
      .filter(enrollment => enrollment.orderItemId && order.items.some(item => item.id === enrollment.orderItemId))
      .map(enrollment => serializeEnrollment(store, enrollment));
    return { order: serializeOrder(store, order, { admin: true }), enrollments, idempotent: true };
  }
  if (order.status !== "payment_review") {
    throw conflict(`Hanya pesanan berstatus payment_review yang dapat disetujui (saat ini: ${order.status})`);
  }

  const now = Date.now();
  const nowText = new Date(now).toISOString();
  const createdEnrollments = [];

  for (const item of order.items) {
    const lifetime = store.enrollments.some(enrollment =>
      enrollment.userId === order.userId
      && enrollment.productId === item.productId
      && !enrollment.revokedAt
      && enrollment.expiresAt === null
      && Date.parse(enrollment.startsAt) <= now);
    if (lifetime) continue;

    const activeSameProduct = store.enrollments.filter(enrollment =>
      enrollment.userId === order.userId
      && enrollment.productId === item.productId
      && !enrollment.revokedAt
      && enrollment.expiresAt !== null
      && Date.parse(enrollment.expiresAt) > now);
    const latestExpiryMs = activeSameProduct.length
      ? Math.max(...activeSameProduct.map(enrollment => Date.parse(enrollment.expiresAt)))
      : now;
    const startsAtMs = Math.max(now, latestExpiryMs);

    const enrollment = {
      id: nextId(store.enrollments),
      userId: order.userId,
      productId: item.productId,
      orderItemId: item.id,
      source: "purchase",
      grantedBy: null,
      startsAt: new Date(startsAtMs).toISOString(),
      expiresAt: item.accessDurationDays === null
        ? null
        : addDays(startsAtMs, item.accessDurationDays),
      revokedAt: null,
      revokedBy: null,
      revokeReason: null,
      note: `Dari pesanan ${order.orderNo}`,
      grants: clone(item.grantSnapshot),
      createdAt: nowText,
      updatedAt: nowText,
    };
    store.enrollments.push(enrollment);
    createdEnrollments.push(enrollment);
  }

  const fromStatus = order.status;
  const latestProofId = order.proofs.at(-1)?.id ?? null;
  order.status = "approved";
  order.reviewedAt = nowText;
  order.reviewedBy = actor.id;
  order.rejectionReason = null;
  order.updatedAt = nowText;
  addEvent(store, order, {
    fromStatus, toStatus: "approved", actorRole: "admin", actorId: actor.id,
    proofId: latestProofId,
    note: typeof body.note === "string" && body.note.trim() ? body.note.trim().slice(0, 500) : "Transfer terverifikasi",
    createdAt: nowText,
  });

  return {
    order: serializeOrder(store, order, { admin: true }),
    enrollments: createdEnrollments.map(enrollment => serializeEnrollment(store, enrollment)),
    idempotent: false,
  };
}

function rejectOrder(store, actor, order, body) {
  requireAdmin(actor);
  if (order.status !== "payment_review") {
    throw conflict(`Hanya pesanan berstatus payment_review yang dapat ditolak (saat ini: ${order.status})`);
  }
  const reason = typeof body.reason === "string" ? body.reason.trim() : "";
  if (!reason) throw badRequest("Alasan penolakan wajib diisi");

  const nowText = nowIso();
  const fromStatus = order.status;
  order.status = "rejected";
  order.reviewedAt = nowText;
  order.reviewedBy = actor.id;
  order.rejectionReason = reason.slice(0, 500);
  order.updatedAt = nowText;
  addEvent(store, order, {
    fromStatus, toStatus: "rejected", actorRole: "admin", actorId: actor.id,
    proofId: order.proofs.at(-1)?.id ?? null, note: order.rejectionReason, createdAt: nowText,
  });
  return { order: serializeOrder(store, order, { admin: true }) };
}

function createProduct(store, actor, body) {
  requireAdmin(actor);
  const normalized = normalizeProductInput(store, body);
  const id = nextId(store.products);
  const nowText = nowIso();
  const code = typeof body.code === "string" && body.code.trim()
    ? body.code.trim().slice(0, 64)
    : `product-${id}`;
  if (store.products.some(product => product.code === code)) throw conflict("code produk sudah dipakai");
  const baseSlug = typeof body.slug === "string" && body.slug.trim() ? makeSlug(body.slug) : makeSlug(body.name);
  let slug = baseSlug;
  if (store.products.some(product => product.slug === slug)) slug = `${baseSlug}-${id}`;
  if (store.products.some(product => product.slug === slug)) slug = `${baseSlug}-${id}-${crypto.randomBytes(2).toString("hex")}`;
  const product = { id, code, slug, ...normalized, createdBy: actor.id, createdAt: nowText, updatedAt: nowText };
  store.products.push(product);
  return { product: serializeProduct(store, product) };
}

function updateProduct(store, actor, productId, body) {
  requireAdmin(actor);
  const product = store.products.find(item => item.id === productId);
  if (!product) throw notFound("Produk tidak ditemukan");

  const mergedRaw = {
    name: body.name !== undefined ? body.name : product.name,
    description: body.description !== undefined ? body.description : product.description,
    productType: body.productType !== undefined ? body.productType : product.productType,
    price: body.price !== undefined ? body.price : product.price,
    accessDurationDays: body.accessDurationDays !== undefined ? body.accessDurationDays : product.accessDurationDays,
    isActive: body.isActive !== undefined ? body.isActive : product.isActive,
    isPublic: body.isPublic !== undefined ? body.isPublic : product.isPublic,
    sortOrder: body.sortOrder !== undefined ? body.sortOrder : product.sortOrder,
    grants: body.grants !== undefined ? body.grants : product.grants,
  };
  if (typeof mergedRaw.isActive !== "boolean" || typeof mergedRaw.isPublic !== "boolean") {
    throw badRequest("isActive dan isPublic harus boolean");
  }
  const normalized = normalizeProductInput(store, mergedRaw);
  Object.assign(product, normalized, { updatedAt: nowIso() });
  return { product: serializeProduct(store, product) };
}

function grantEnrollment(store, actor, body) {
  requireAdmin(actor);
  const userId = toInt(body.userId, "userId");
  const user = store.users.find(item => item.id === userId);
  if (!user) throw notFound("Pengguna tidak ditemukan");

  const hasProduct = body.productId !== undefined && body.productId !== null;
  const hasResource = body.resource !== undefined && body.resource !== null;
  if (hasProduct === hasResource) throw badRequest("Pilih tepat satu: productId atau resource");

  let product = null;
  let grants;
  let durationDays;
  if (hasProduct) {
    product = store.products.find(item => item.id === toInt(body.productId, "productId"));
    if (!product) throw notFound("Produk tidak ditemukan");
    grants = clone(product.grants);
    durationDays = body.durationDays !== undefined ? validateDuration(body.durationDays) : product.accessDurationDays;
  } else {
    const grant = validateResource(store, body.resource);
    grants = [grant];
    if (body.durationDays === undefined) throw badRequest("durationDays wajib untuk enrollment konten langsung (null = permanen)");
    durationDays = validateDuration(body.durationDays);
  }

  const now = Date.now();
  let startsAtMs = body.startsAt ? Date.parse(body.startsAt) : now;
  if (!Number.isFinite(startsAtMs)) throw badRequest("startsAt harus tanggal ISO yang valid");

  if (product && body.extendFromCurrent) {
    const activeSameProduct = store.enrollments.filter(enrollment =>
      enrollment.userId === userId
      && enrollment.productId === product.id
      && !enrollment.revokedAt
      && (enrollment.expiresAt === null || Date.parse(enrollment.expiresAt) > now));
    if (activeSameProduct.some(enrollment => enrollment.expiresAt === null)) {
      throw conflict("Pengguna sudah memiliki akses permanen untuk produk ini");
    }
    if (activeSameProduct.length) {
      startsAtMs = Math.max(startsAtMs, ...activeSameProduct.map(enrollment => Date.parse(enrollment.expiresAt)));
    }
  }

  const nowText = nowIso();
  const enrollment = {
    id: nextId(store.enrollments),
    userId,
    productId: product?.id ?? null,
    orderItemId: null,
    source: "admin_grant",
    grantedBy: actor.id,
    startsAt: new Date(startsAtMs).toISOString(),
    expiresAt: durationDays === null ? null : addDays(startsAtMs, durationDays),
    revokedAt: null,
    revokedBy: null,
    revokeReason: null,
    note: typeof body.note === "string" && body.note.trim() ? body.note.trim().slice(0, 500) : null,
    grants,
    createdAt: nowText,
    updatedAt: nowText,
  };
  store.enrollments.push(enrollment);
  return { enrollment: serializeEnrollment(store, enrollment) };
}

function revokeEnrollment(store, actor, enrollmentId, body) {
  requireAdmin(actor);
  const enrollment = store.enrollments.find(item => item.id === enrollmentId);
  if (!enrollment) throw notFound("Enrollment tidak ditemukan");
  const reason = typeof body.reason === "string" ? body.reason.trim() : "";
  if (!reason) throw badRequest("Alasan pencabutan wajib diisi");
  if (enrollment.revokedAt) {
    return { enrollment: serializeEnrollment(store, enrollment), idempotent: true };
  }
  const nowText = nowIso();
  enrollment.revokedAt = nowText;
  enrollment.revokedBy = actor.id;
  enrollment.revokeReason = reason.slice(0, 500);
  enrollment.updatedAt = nowText;
  return { enrollment: serializeEnrollment(store, enrollment) };
}

function levelDetail(store, actor, levelId) {
  requireUser(actor);
  const level = store.resources.level[levelId];
  if (!level) throw notFound("Level tidak ditemukan");
  const lessons = Object.values(store.resources.lesson).filter(lesson => lesson.levelId === levelId);
  const assessment = store.resources.assessment[levelId] || { id: levelId, levelId, title: `Ujian Level ${level.code}` };
  const practice = checkAccess(store, actor, "level", levelId);
  const assessmentAccess = checkAccess(store, actor, "assessment", levelId);
  return {
    id: level.id,
    code: level.code,
    title: level.title,
    access: { allowed: practice.allowed, reason: practice.reason },
    practice: { allowed: practice.allowed, reason: practice.reason },
    assessment: {
      id: assessment.id, title: assessment.title,
      allowed: assessmentAccess.allowed, reason: assessmentAccess.reason,
    },
    lessons: lessons.map(lesson => {
      const access = checkAccess(store, actor, "lesson", lesson.id);
      return { id: lesson.id, title: lesson.title, allowed: access.allowed, reason: access.reason };
    }),
  };
}

// ─── HTTP helpers & route handlers ────────────────────────────────────────────

function sendJson(res, statusCode, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(statusCode, {
    "Content-Type": "application/json; charset=utf-8",
    "Content-Length": Buffer.byteLength(body),
    "Cache-Control": "no-store",
  });
  res.end(body);
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    let data = "";
    req.on("data", chunk => {
      data += chunk;
      if (data.length > 1_000_000) {
        reject(badRequest("Body JSON terlalu besar untuk mock"));
        req.destroy();
      }
    });
    req.on("end", () => {
      if (!data.trim()) return resolve({});
      try { resolve(JSON.parse(data)); }
      catch { reject(badRequest("Body bukan JSON yang valid")); }
    });
    req.on("error", reject);
  });
}

function resolveActor(req, store) {
  const key = req.headers["x-mock-user"];
  if (!key || key === "guest") return null;
  const userId = store.actorKeys[String(key)] ?? Number(key);
  return store.users.find(user => user.id === userId) || null;
}

function parseQueryInt(url, name) {
  const raw = url.searchParams.get(name);
  if (raw === null) return undefined;
  const value = Number(raw);
  return Number.isInteger(value) ? value : NaN;
}

/**
 * Router mock. Handlers menerima { req, res, url, store, actor, params, body }
 * dan mengembalikan { statusCode?, data } atau menulis response sendiri.
 */
const routes = [
  // Static explorer
  ["GET", /^\/$/, async ({ res }) => {
    const html = await fs.readFile(path.join(__dirname, "explorer.html"), "utf8");
    res.writeHead(200, { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" });
    res.end(html);
    return null;
  }],
  ["GET", /^\/health$/, () => ({ data: { ok: true, service: "mstech-billing-mockup" } })],

  // Meta / debug / reset (mock-only)
  ["GET", /^\/mock-api\/meta$/, ({ store }) => ({
    data: {
      mock: true,
      serverNow: nowIso(),
      limits: LIMITS,
      productTypes: PRODUCT_TYPES,
      resourceTypes: RESOURCE_TYPES,
      actors: [
        { key: "guest", label: "Tamu (belum login)", role: "guest" },
        ...Object.entries(store.actorKeys).map(([key, id]) => {
          const user = store.users.find(item => item.id === id);
          return { key, label: `${user.name} (${user.role})`, userId: user.id, role: user.role };
        }),
      ],
    },
  })],
  ["GET", /^\/mock-api\/debug\/state$/, ({ store, actor }) => ({
    data: {
      serverNow: nowIso(),
      actor: actor ? { id: actor.id, name: actor.name, role: actor.role } : null,
      activeEnrollments: actor ? activeEnrollments(store, actor.id).map(item => serializeEnrollment(store, item)) : [],
      myOrders: actor ? store.orders.filter(order => order.userId === actor.id).map(order => ({ orderNo: order.orderNo, status: order.status, total: order.total })) : [],
      adminQueueCount: actor?.role === "admin" ? store.orders.filter(order => order.status === "payment_review").length : null,
      counts: {
        products: store.products.length,
        orders: store.orders.length,
        paymentReview: store.orders.filter(order => order.status === "payment_review").length,
        enrollments: store.enrollments.length,
      },
    },
  })],
  ["POST", /^\/mock-api\/reset$/, ({ setStore }) => {
    setStore(createStore());
    return { data: { reset: true, message: "Data mock dikembalikan ke kondisi awal" } };
  }],

  // Catalog (public)
  ["GET", /^\/mock-api\/catalog\/products$/, ({ store, url }) => {
    const q = (url.searchParams.get("q") || "").trim().toLowerCase();
    const productType = url.searchParams.get("productType") || "";
    let products = store.products.filter(product => product.isActive && product.isPublic);
    if (productType) products = products.filter(product => product.productType === productType);
    if (q) products = products.filter(product =>
      [product.name, product.description, product.slug].some(text => String(text || "").toLowerCase().includes(q)));
    products = [...products].sort((a, b) => a.sortOrder - b.sortOrder || a.id - b.id);
    return { data: { products: products.map(product => serializeProduct(store, product)) } };
  }],
  ["GET", /^\/mock-api\/catalog\/products\/([^/]+)$/, ({ store, params }) => {
    const slug = decodeURIComponent(params[0]);
    const product = store.products.find(item => item.slug === slug && item.isActive && item.isPublic);
    if (!product) throw notFound("Produk tidak ditemukan");
    return { data: { product: serializeProduct(store, product) } };
  }],

  // Bank accounts (public read active only)
  ["GET", /^\/mock-api\/bank-accounts$/, ({ store }) => ({
    data: { accounts: store.bankAccounts.filter(account => account.isActive).sort((a, b) => a.sortOrder - b.sortOrder).map(clone) },
  })],

  // Access
  ["GET", /^\/mock-api\/access\/me$/, ({ store, actor }) => {
    const user = requireUser(actor);
    return { data: serializeAccessSummary(store, user) };
  }],
  ["GET", /^\/mock-api\/access\/check$/, ({ store, actor, url }) => {
    const user = requireUser(actor);
    const resourceType = url.searchParams.get("resourceType") || "";
    const resourceId = parseQueryInt(url, "resourceId");
    if (!RESOURCE_TYPES.includes(resourceType) || resourceType === "all" || !Number.isInteger(resourceId)) {
      throw badRequest("resourceType (selain all) dan resourceId yang valid wajib diisi");
    }
    if (!store.resources[resourceType]?.[resourceId]) throw notFound("Resource tidak ditemukan");
    const result = checkAccess(store, user, resourceType, resourceId);
    return { data: { resourceType, resourceId, label: resourceTitle(store, resourceType, resourceId), ...result } };
  }],

  // Learn (contoh endpoint konten yang sudah diberi status akses)
  ["GET", /^\/mock-api\/learn\/levels\/(\d+)$/, ({ store, actor, params }) => ({
    data: levelDetail(store, actor, Number(params[0])),
  })],

  // Orders — user
  ["POST", /^\/mock-api\/orders$/, ({ store, actor, body }) => {
    const user = requireUser(actor);
    if (body.productId === undefined) throw badRequest("productId wajib diisi");
    const result = createOrder(store, user, { ...body, productId: toInt(body.productId, "productId") });
    return { statusCode: result.statusCode, data: result.data };
  }],
  ["GET", /^\/mock-api\/orders\/my$/, ({ store, actor, url }) => {
    const user = requireUser(actor);
    const status = url.searchParams.get("status");
    let orders = store.orders.filter(order => order.userId === user.id);
    if (status) orders = orders.filter(order => order.status === status);
    orders = [...orders].sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
    return { data: { orders: orders.map(order => serializeOrder(store, order)) } };
  }],
  ["GET", /^\/mock-api\/orders\/([^/]+)$/, ({ store, actor, params }) => {
    const user = requireUser(actor);
    const order = findOwnedOrder(store, decodeURIComponent(params[0]), user);
    return { data: { order: serializeOrder(store, order, { admin: user.role === "admin" }) } };
  }],
  ["POST", /^\/mock-api\/orders\/([^/]+)\/proofs$/, ({ store, actor, params, body }) => {
    const user = requireUser(actor);
    const order = store.orders.find(item => item.orderNo === decodeURIComponent(params[0]));
    if (!order) throw notFound("Pesanan tidak ditemukan");
    const result = uploadProof(store, user, order, body);
    return { statusCode: result.statusCode, data: result.data };
  }],
  ["POST", /^\/mock-api\/orders\/([^/]+)\/cancel$/, ({ store, actor, params, body }) => {
    const user = requireUser(actor);
    const order = store.orders.find(item => item.orderNo === decodeURIComponent(params[0]));
    if (!order) throw notFound("Pesanan tidak ditemukan");
    const isOwner = order.userId === user.id;
    const isAdmin = user.role === "admin";
    if (!isOwner && !isAdmin) throw notFound("Pesanan tidak ditemukan");
    if (isOwner && order.status !== "pending_payment") {
      throw conflict("Pengguna hanya dapat membatalkan pesanan yang belum diunggah buktinya");
    }
    if (!["pending_payment", "payment_review", "rejected"].includes(order.status)) {
      throw conflict(`Pesanan berstatus ${order.status} tidak dapat dibatalkan`);
    }
    const nowText = nowIso();
    const fromStatus = order.status;
    order.status = "cancelled";
    order.updatedAt = nowText;
    addEvent(store, order, {
      fromStatus, toStatus: "cancelled", actorRole: isAdmin && !isOwner ? "admin" : "user",
      actorId: user.id, note: typeof body.note === "string" && body.note.trim() ? body.note.trim().slice(0, 500) : "Dibatalkan",
      createdAt: nowText,
    });
    return { data: { order: serializeOrder(store, order, { admin: isAdmin }) } };
  }],

  // Proof content (only owner or admin)
  ["GET", /^\/mock-api\/proofs\/(\d+)\/content$/, ({ store, actor, params, res }) => {
    const user = requireUser(actor);
    const proofId = Number(params[0]);
    let found = null;
    let order = null;
    for (const candidate of store.orders) {
      const proof = candidate.proofs.find(item => item.id === proofId);
      if (proof) { found = proof; order = candidate; break; }
    }
    if (!found || (!(order.userId === user.id || user.role === "admin"))) throw notFound("Bukti tidak ditemukan");
    const text = `MOCK FILE CONTENT\norder=${order.orderNo}\nfile=${found.originalName}\nmime=${found.mimeType}\nbytes=${found.fileSize}\nsender=${found.senderName || "-"}\n`;
    res.writeHead(200, { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" });
    res.end(text);
    return null;
  }],

  // Admin — verification queue
  ["GET", /^\/mock-api\/admin\/orders$/, ({ store, actor, url }) => {
    requireAdmin(actor);
    const status = url.searchParams.get("status");
    const q = (url.searchParams.get("q") || "").trim().toLowerCase();
    let orders = [...store.orders];
    if (status && status !== "all") orders = orders.filter(order => order.status === status);
    if (q) {
      orders = orders.filter(order => {
        const buyer = store.users.find(user => user.id === order.userId);
        return order.orderNo.toLowerCase().includes(q)
          || String(buyer?.name || "").toLowerCase().includes(q)
          || String(buyer?.email || "").toLowerCase().includes(q);
      });
    }
    orders.sort((a, b) => {
      if (status === "payment_review") {
        return Date.parse(a.paymentSubmittedAt || 0) - Date.parse(b.paymentSubmittedAt || 0);
      }
      return Date.parse(b.createdAt) - Date.parse(a.createdAt);
    });
    return { data: { orders: orders.map(order => serializeOrder(store, order, { admin: true })) } };
  }],
  ["GET", /^\/mock-api\/admin\/orders\/([^/]+)$/, ({ store, actor, params }) => {
    requireAdmin(actor);
    const order = store.orders.find(item => item.orderNo === decodeURIComponent(params[0]));
    if (!order) throw notFound("Pesanan tidak ditemukan");
    return { data: { order: serializeOrder(store, order, { admin: true }) } };
  }],
  ["POST", /^\/mock-api\/admin\/orders\/([^/]+)\/approve$/, ({ store, actor, params, body }) => {
    requireAdmin(actor);
    const order = store.orders.find(item => item.orderNo === decodeURIComponent(params[0]));
    if (!order) throw notFound("Pesanan tidak ditemukan");
    return { data: approveOrder(store, actor, order, body) };
  }],
  ["POST", /^\/mock-api\/admin\/orders\/([^/]+)\/reject$/, ({ store, actor, params, body }) => {
    requireAdmin(actor);
    const order = store.orders.find(item => item.orderNo === decodeURIComponent(params[0]));
    if (!order) throw notFound("Pesanan tidak ditemukan");
    return { data: rejectOrder(store, actor, order, body) };
  }],

  // Admin — products & price
  ["GET", /^\/mock-api\/admin\/products$/, ({ store, actor }) => {
    requireAdmin(actor);
    return { data: { products: store.products.map(product => serializeProduct(store, product)) } };
  }],
  ["POST", /^\/mock-api\/admin\/products$/, ({ store, actor, body }) => {
    const result = createProduct(store, actor, body);
    return { statusCode: 201, data: result };
  }],
  ["PATCH", /^\/mock-api\/admin\/products\/(\d+)$/, ({ store, actor, params, body }) => (
    { data: updateProduct(store, actor, Number(params[0]), body) }
  )],

  // Admin — users & enrollment manual
  ["GET", /^\/mock-api\/admin\/users$/, ({ store, actor, url }) => {
    requireAdmin(actor);
    const q = (url.searchParams.get("q") || "").trim().toLowerCase();
    const users = store.users
      .filter(user => !q || user.name.toLowerCase().includes(q) || user.email.toLowerCase().includes(q))
      .map(user => ({ ...user }));
    return { data: { users } };
  }],
  ["GET", /^\/mock-api\/admin\/users\/(\d+)\/enrollments$/, ({ store, actor, params }) => {
    requireAdmin(actor);
    const userId = Number(params[0]);
    const user = store.users.find(item => item.id === userId);
    if (!user) throw notFound("Pengguna tidak ditemukan");
    const enrollments = store.enrollments
      .filter(enrollment => enrollment.userId === userId)
      .sort((a, b) => b.id - a.id)
      .map(enrollment => serializeEnrollment(store, enrollment));
    return { data: { user: { ...user }, enrollments } };
  }],
  ["POST", /^\/mock-api\/admin\/enrollments$/, ({ store, actor, body }) => {
    const result = grantEnrollment(store, actor, body);
    return { statusCode: 201, data: result };
  }],
  ["POST", /^\/mock-api\/admin\/enrollments\/(\d+)\/revoke$/, ({ store, actor, params, body }) => (
    { data: revokeEnrollment(store, actor, Number(params[0]), body) }
  )],

  // Admin — bank accounts
  ["GET", /^\/mock-api\/admin\/bank-accounts$/, ({ store, actor }) => {
    requireAdmin(actor);
    return { data: { accounts: store.bankAccounts.map(clone).sort((a, b) => a.sortOrder - b.sortOrder) } };
  }],
  ["POST", /^\/mock-api\/admin\/bank-accounts$/, ({ store, actor, body }) => {
    requireAdmin(actor);
    return createBankAccount(store, actor, body);
  }],
  ["PATCH", /^\/mock-api\/admin\/bank-accounts\/(\d+)$/, ({ store, actor, params, body }) => {
    requireAdmin(actor);
    return updateBankAccount(store, actor, Number(params[0]), body);
  }],
];

function normalizeBankAccountInput(body, existing = null) {
  const bankName = String(body.bankName ?? existing?.bankName ?? "").trim();
  const accountNumber = String(body.accountNumber ?? existing?.accountNumber ?? "").trim();
  const accountHolder = String(body.accountHolder ?? existing?.accountHolder ?? "").trim();
  if (!bankName || !accountNumber || !accountHolder) {
    throw badRequest("bankName, accountNumber, dan accountHolder wajib diisi");
  }
  const isActive = body.isActive !== undefined ? body.isActive : existing?.isActive ?? true;
  if (typeof isActive !== "boolean") throw badRequest("isActive harus boolean");
  return {
    bankName: bankName.slice(0, 100),
    accountNumber: accountNumber.slice(0, 50),
    accountHolder: accountHolder.slice(0, 150),
    branch: body.branch !== undefined ? (body.branch ? String(body.branch).slice(0, 150) : null) : existing?.branch ?? null,
    notes: body.notes !== undefined ? (body.notes ? String(body.notes).slice(0, 255) : null) : existing?.notes ?? null,
    isActive,
    sortOrder: body.sortOrder !== undefined ? Number(body.sortOrder) || 0 : existing?.sortOrder ?? 0,
  };
}

function createBankAccount(store, actor, body) {
  const normalized = normalizeBankAccountInput(body);
  if (store.bankAccounts.some(account => account.bankName === normalized.bankName && account.accountNumber === normalized.accountNumber)) {
    throw conflict("Rekening dengan bank dan nomor yang sama sudah ada");
  }
  const account = { id: nextId(store.bankAccounts), ...normalized };
  store.bankAccounts.push(account);
  return { statusCode: 201, data: { account: clone(account) } };
}

function updateBankAccount(store, actor, accountId, body) {
  const account = store.bankAccounts.find(item => item.id === accountId);
  if (!account) throw notFound("Rekening bank tidak ditemukan");
  const normalized = normalizeBankAccountInput(body, account);
  if (store.bankAccounts.some(item => item.id !== accountId && item.bankName === normalized.bankName && item.accountNumber === normalized.accountNumber)) {
    throw conflict("Rekening dengan bank dan nomor yang sama sudah ada");
  }
  Object.assign(account, normalized);
  return { data: { account: clone(account) } };
}

// ─── Server factory ───────────────────────────────────────────────────────────

export function createMockServer() {
  let store = createStore();
  const server = http.createServer(async (req, res) => {
    let statusForLog = 200;
    try {
      const url = new URL(req.url || "/", `http://${req.headers.host || "127.0.0.1"}`);
      let matched = null;
      let match = null;
      for (const [method, regex, handler] of routes) {
        if (method !== req.method) continue;
        const result = regex.exec(url.pathname);
        if (result) { matched = handler; match = result; break; }
      }
      if (!matched) throw notFound("Endpoint mock tidak ditemukan");

      let body = {};
      if (req.method === "POST" || req.method === "PATCH" || req.method === "PUT") {
        body = await readJsonBody(req);
      }
      const actor = resolveActor(req, store);
      const params = match.slice(1);
      const result = await matched({
        req, res, url, store, actor, params, body,
        setStore: (next) => { store = next; },
      });
      if (!result) return; // handler menulis response sendiri
      statusForLog = result.statusCode || 200;
      sendJson(res, statusForLog, { ok: true, data: result.data });
    } catch (error) {
      if (res.writableEnded) return;
      if (error instanceof HttpError) {
        statusForLog = error.status;
        sendJson(res, error.status, {
          ok: false,
          error: {
            code: error.code,
            message: error.message,
            ...(error.details !== undefined ? { details: error.details } : {}),
          },
        });
      } else {
        statusForLog = 500;
        console.error("[mock] unhandled error:", error);
        sendJson(res, 500, { ok: false, error: { code: "INTERNAL_SERVER_ERROR", message: "Terjadi kesalahan pada mock server" } });
      }
    } finally {
      if (!QUIET) console.log(`[mock] ${req.method} ${req.url} -> ${statusForLog}`);
    }
  });

  return { server, reset: () => { store = createStore(); } };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { server } = createMockServer();
  server.listen(DEFAULT_PORT, "127.0.0.1", () => {
    console.log(`\n🧪 MSTech Masagi — Billing Backend Mockup`);
    console.log(`   Explorer : http://127.0.0.1:${DEFAULT_PORT}`);
    console.log(`   Health   : http://127.0.0.1:${DEFAULT_PORT}/health`);
    console.log(`   Data in-memory · reset dengan tombol di explorer atau POST /mock-api/reset\n`);
  });
}
