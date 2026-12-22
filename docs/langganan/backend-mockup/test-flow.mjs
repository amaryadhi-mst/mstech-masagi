/**
 * Uji alur end-to-end mock server tanpa dependensi eksternal.
 * Jalankan: node test-flow.mjs
 */
import assert from "node:assert/strict";

process.env.MOCK_QUIET = "1";
const { createMockServer } = await import("./server.mjs");
const { server } = createMockServer();
await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
const base = `http://127.0.0.1:${server.address().port}`;

async function call(method, path, { actor = null, body } = {}) {
  const headers = {};
  if (actor) headers["x-mock-user"] = actor;
  if (body !== undefined) headers["Content-Type"] = "application/json";
  const response = await fetch(base + path, {
    method, headers, body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const text = await response.text();
  let data;
  try { data = JSON.parse(text); } catch { data = text; }
  return { status: response.status, data, text, ok: response.ok };
}

function expectStatus(response, status, label) {
  assert.equal(response.status, status, `${label}: HTTP ${response.status} — ${JSON.stringify(response.data)}`);
}

function expectErrorCode(response, code, label) {
  assert.equal(response.data?.ok, false, `${label}: expected ok:false`);
  assert.equal(response.data?.error?.code, code, `${label}: expected ${code}, got ${JSON.stringify(response.data)}`);
}

const checks = [];
const check = (name) => checks.push(name);

// ── Katalog publik & akses awal ───────────────────────────────────────────────
{
  const catalog = await call("GET", "/mock-api/catalog/products");
  expectStatus(catalog, 200, "catalog");
  assert.ok(catalog.data.data.products.length >= 6);
  assert.ok(catalog.data.data.products.every(p => p.isActive && p.isPublic));
  check("katalog publik menampilkan produk aktif");

  const detail = await call("GET", "/mock-api/catalog/products/akses-level-tk1");
  expectStatus(detail, 200, "catalog detail");
  assert.equal(detail.data.data.product.price, 25000);
  assert.equal(detail.data.data.product.grants[0].resourceType, "level");
  check("detail produk memuat cakupan & harga");

  const guest = await call("GET", "/mock-api/access/me");
  expectStatus(guest, 401, "guest access");
  expectErrorCode(guest, "UNAUTHORIZED", "guest access");
  check("tamu ditolak 401 di endpoint login");

  const rinaAccess = await call("GET", "/mock-api/access/me", { actor: "user-1" });
  expectStatus(rinaAccess, 200, "rina access");
  assert.equal(rinaAccess.data.data.activeEnrollments.length, 0);
  const rinaLearn = await call("GET", "/mock-api/learn/levels/9", { actor: "user-1" });
  expectStatus(rinaLearn, 200, "rina learn");
  assert.ok(rinaLearn.data.data.lessons.every(lesson => !lesson.allowed));
  assert.equal(rinaLearn.data.data.assessment.allowed, false);
  check("Rina tanpa enrollment: semua pelajaran & ujian terkunci");

  const teacherAccess = await call("GET", "/mock-api/access/me", { actor: "teacher-1" });
  expectStatus(teacherAccess, 200, "teacher access");
  assert.equal(teacherAccess.data.data.staffBypass, true);
  const teacherLearn = await call("GET", "/mock-api/learn/levels/9", { actor: "teacher-1" });
  assert.ok(teacherLearn.data.data.lessons.every(lesson => lesson.allowed && lesson.reason === "staff_bypass"));
  check("guru mendapat staff bypass");
}

// ── Alur pembelian: buat pesanan, upload, tolak, upload ulang, approve ────────
let orderNo;
let rinaEnrollmentCount = 0;
{
  const created = await call("POST", "/mock-api/orders", { actor: "user-1", body: { productId: 3 } });
  expectStatus(created, 201, "create order");
  const order = created.data.data.order;
  orderNo = order.orderNo;
  assert.equal(order.status, "pending_payment");
  assert.equal(order.total, 25000);
  assert.equal(order.items[0].unitPrice, 25000);
  assert.equal(order.items[0].grantSnapshot[0].resourceType, "level");
  assert.ok(order.expiresAt);
  check("Rina membuat pesanan Level TK1 (total dihitung server)");

  const resumed = await call("POST", "/mock-api/orders", { actor: "user-1", body: { productId: 3 } });
  expectStatus(resumed, 200, "resume pending order");
  assert.equal(resumed.data.data.resumed, true);
  assert.equal(resumed.data.data.order.orderNo, orderNo);
  check("klik ganda tidak membuat pesanan duplikat (resumed)");

  // Harga produk diubah admin; snapshot order lama tidak ikut berubah.
  const priceUpdate = await call("PATCH", "/mock-api/admin/products/3", { actor: "admin-1", body: { price: 30000 } });
  expectStatus(priceUpdate, 200, "update price");
  const oldOrder = await call("GET", `/mock-api/orders/${orderNo}`, { actor: "user-1" });
  assert.equal(oldOrder.data.data.order.total, 25000);
  check("perubahan harga tidak mengubah total pesanan lama");

  // Validasi bukti
  const wrongMime = await call("POST", `/mock-api/orders/${orderNo}/proofs`, {
    actor: "user-1", body: { filename: "bukti.txt", mimeType: "text/plain", size: 100 },
  });
  expectStatus(wrongMime, 400, "wrong mime");
  const tooLarge = await call("POST", `/mock-api/orders/${orderNo}/proofs`, {
    actor: "user-1", body: { filename: "besar.jpg", mimeType: "image/jpeg", size: 6 * 1024 * 1024 },
  });
  expectStatus(tooLarge, 400, "too large");
  const otherUserUpload = await call("POST", `/mock-api/orders/${orderNo}/proofs`, {
    actor: "user-2", body: { filename: "x.jpg", mimeType: "image/jpeg", size: 1000 },
  });
  expectStatus(otherUserUpload, 404, "other user upload");
  const notOwner = await call("GET", `/mock-api/orders/${orderNo}`, { actor: "user-2" });
  expectStatus(notOwner, 404, "other user order");
  check("validasi tipe/ukuran bukti & isolasi kepemilikan pesanan");

  const proof1 = await call("POST", `/mock-api/orders/${orderNo}/proofs`, {
    actor: "user-1", body: { filename: "bukti-transfer.jpg", mimeType: "image/jpeg", size: 245120, senderName: "Rina P." },
  });
  expectStatus(proof1, 201, "upload proof");
  assert.equal(proof1.data.data.order.status, "payment_review");
  assert.equal(proof1.data.data.order.proofs.length, 1);
  const proofId = proof1.data.data.proof.id;
  check("Rina mengunggah bukti → payment_review");

  // Hanya pemilik/admin yang bisa melihat isi bukti
  const ownerProof = await call("GET", `/mock-api/proofs/${proofId}/content`, { actor: "user-1" });
  expectStatus(ownerProof, 200, "owner proof content");
  assert.match(ownerProof.text, /MOCK FILE CONTENT/);
  const otherProof = await call("GET", `/mock-api/proofs/${proofId}/content`, { actor: "user-2" });
  expectStatus(otherProof, 404, "other proof content");
  check("bukti privat: pemilik bisa melihat, pengguna lain 404");

  const userAdminList = await call("GET", "/mock-api/admin/orders", { actor: "user-1" });
  expectStatus(userAdminList, 403, "user admin list");
  const teacherAdminList = await call("GET", "/mock-api/admin/orders", { actor: "teacher-1" });
  expectStatus(teacherAdminList, 403, "teacher admin list");
  check("non-admin ditolak dari endpoint verifikasi");

  const queue = await call("GET", "/mock-api/admin/orders?status=payment_review", { actor: "admin-1" });
  expectStatus(queue, 200, "admin queue");
  const queueOrders = queue.data.data.orders;
  assert.ok(queueOrders.length >= 3);
  assert.ok(queueOrders.every(order => order.status === "payment_review"));
  for (let i = 1; i < queueOrders.length; i++) {
    assert.ok(Date.parse(queueOrders[i - 1].paymentSubmittedAt) <= Date.parse(queueOrders[i].paymentSubmittedAt), "antrean harus urut terlama dulu");
  }
  assert.ok(queueOrders.some(order => order.orderNo === orderNo));
  check("antrean admin berisi payment_review, terurut dari yang terlama");

  const rejectWithoutReason = await call("POST", `/mock-api/admin/orders/${orderNo}/reject`, { actor: "admin-1", body: {} });
  expectStatus(rejectWithoutReason, 400, "reject without reason");
  const rejected = await call("POST", `/mock-api/admin/orders/${orderNo}/reject`, { actor: "admin-1", body: { reason: "Nominal transfer tidak sesuai" } });
  expectStatus(rejected, 200, "reject");
  assert.equal(rejected.data.data.order.status, "rejected");
  assert.equal(rejected.data.data.order.rejectionReason, "Nominal transfer tidak sesuai");
  check("admin menolak wajib alasan");

  const proof2 = await call("POST", `/mock-api/orders/${orderNo}/proofs`, {
    actor: "user-1", body: { filename: "bukti-benar.jpg", mimeType: "image/jpeg", size: 280000, senderName: "Rina Putri" },
  });
  expectStatus(proof2, 201, "reupload proof");
  assert.equal(proof2.data.data.order.status, "payment_review");
  assert.equal(proof2.data.data.order.proofs.length, 2);
  check("unggah ulang bukti → kembali payment_review dengan riwayat 2 bukti");

  const approved = await call("POST", `/mock-api/admin/orders/${orderNo}/approve`, { actor: "admin-1", body: { note: "Sudah dicek" } });
  expectStatus(approved, 200, "approve");
  assert.equal(approved.data.data.order.status, "approved");
  assert.equal(approved.data.data.enrollments.length, 1);
  assert.equal(approved.data.data.idempotent, false);
  const enrollment = approved.data.data.enrollments[0];
  assert.equal(enrollment.source, "purchase");
  assert.equal(enrollment.status, "active");
  assert.equal(enrollment.expiresAt, null);
  assert.equal(enrollment.grants[0].resourceType, "level");
  assert.equal(enrollment.grants[0].resourceId, 9);
  check("admin approve → enrollment aktif dari snapshot item");

  const approveAgain = await call("POST", `/mock-api/admin/orders/${orderNo}/approve`, { actor: "admin-1", body: {} });
  expectStatus(approveAgain, 200, "approve idempotent");
  assert.equal(approveAgain.data.data.idempotent, true);
  const enrollmentsForUser = await call("GET", "/mock-api/admin/users/1/enrollments", { actor: "admin-1" });
  expectStatus(enrollmentsForUser, 200, "user enrollments");
  const linked = enrollmentsForUser.data.data.enrollments.filter(item => item.orderItemId === approved.data.data.order.items[0].id);
  assert.equal(linked.length, 1);
  rinaEnrollmentCount = enrollmentsForUser.data.data.enrollments.length;
  check("approve ganda idempoten: tetap satu enrollment per item");

  const access = await call("GET", "/mock-api/access/me", { actor: "user-1" });
  expectStatus(access, 200, "access after approve");
  assert.ok(access.data.data.activeEnrollments.some(item => item.id === enrollment.id));
  assert.ok(access.data.data.effectiveGrants.some(grant => grant.resourceType === "level" && grant.resourceId === 9));
  const learn = await call("GET", "/mock-api/learn/levels/9", { actor: "user-1" });
  assert.ok(learn.data.data.lessons.every(lesson => lesson.allowed));
  assert.equal(learn.data.data.assessment.allowed, true);
  const otherLevel = await call("GET", "/mock-api/learn/levels/10", { actor: "user-1" });
  expectStatus(otherLevel, 200, "other level still locked");
  assert.equal(otherLevel.data.data.access.allowed, false);
  assert.equal(otherLevel.data.data.assessment.allowed, false);
  const checkOther = await call("GET", "/mock-api/access/check?resourceType=level&resourceId=14", { actor: "user-1" });
  expectStatus(checkOther, 200, "other level check");
  assert.equal(checkOther.data.data.allowed, false);
  check("Rina kini bisa membuka TK1 (pelajaran+latihan+ujian); SD3 tetap terkunci");
}

// ── Manual enrollment: lesson saja, terjadwal, revoke, akses habis ──────────
{
  const reset = await call("POST", "/mock-api/reset", { body: {} });
  expectStatus(reset, 200, "reset");

  const forbidden = await call("POST", "/mock-api/admin/enrollments", { actor: "teacher-1", body: { userId: 1, productId: 5 } });
  expectStatus(forbidden, 403, "teacher grant");

  const before = await call("GET", "/mock-api/access/check?resourceType=lesson&resourceId=103", { actor: "user-1" });
  assert.equal(before.data.data.allowed, false);

  const grant = await call("POST", "/mock-api/admin/enrollments", {
    actor: "admin-1", body: { userId: 1, productId: 5, durationDays: null, note: "Siswa mitra — demo" },
  });
  expectStatus(grant, 201, "manual grant");
  const enrollment = grant.data.data.enrollment;
  assert.equal(enrollment.source, "admin_grant");
  assert.equal(enrollment.status, "active");
  assert.equal(enrollment.expiresAt, null);
  assert.equal(enrollment.productId, 5);
  assert.deepEqual(enrollment.grants.map(g => `${g.resourceType}:${g.resourceId}`), ["lesson:103"]);
  check("admin memberi enrollment manual → langsung aktif (lesson 103)");

  const learn = await call("GET", "/mock-api/learn/levels/9", { actor: "user-1" });
  expectStatus(learn, 200, "learn after manual grant");
  const allowedLessons = learn.data.data.lessons.filter(lesson => lesson.allowed).map(lesson => lesson.id);
  assert.deepEqual(allowedLessons, [103]);
  assert.equal(learn.data.data.assessment.allowed, false);
  check("grant lesson hanya membuka Pelajaran 103; latihan/ujian tetap terkunci");

  const futureStart = new Date(Date.now() + 48 * 60 * 60 * 1000).toISOString();
  const scheduled = await call("POST", "/mock-api/admin/enrollments", {
    actor: "admin-1", body: { userId: 1, resource: { resourceType: "level", resourceId: 10 }, startsAt: futureStart, durationDays: 7 },
  });
  expectStatus(scheduled, 201, "scheduled grant");
  assert.equal(scheduled.data.data.enrollment.status, "scheduled");
  const scheduledCheck = await call("GET", "/mock-api/access/check?resourceType=level&resourceId=10", { actor: "user-1" });
  assert.equal(scheduledCheck.data.data.allowed, false);
  check("enrollment terjadwal belum aktif sebelum startsAt");

  const revoke = await call("POST", `/mock-api/admin/enrollments/${enrollment.id}/revoke`, { actor: "admin-1", body: { reason: "Demo pencabutan" } });
  expectStatus(revoke, 200, "revoke");
  assert.equal(revoke.data.data.enrollment.status, "revoked");
  assert.equal(revoke.data.data.enrollment.revokeReason, "Demo pencabutan");
  const after = await call("GET", "/mock-api/access/check?resourceType=lesson&resourceId=103", { actor: "user-1" });
  assert.equal(after.data.data.allowed, false);
  check("admin revoke → akses langsung berakhir, enrollment tersimpan");

  const missingReason = await call("POST", `/mock-api/admin/enrollments/${enrollment.id}/revoke`, { actor: "admin-1", body: {} });
  expectStatus(missingReason, 400, "revoke without reason");
}

// ── Produk admin, validasi, dan stacking ─────────────────────────────────────
{
  const reset = await call("POST", "/mock-api/reset", { body: {} });
  expectStatus(reset, 200, "reset 2");

  const wrongAll = await call("POST", "/mock-api/admin/products", {
    actor: "admin-1",
    body: { name: "Salah", productType: "all_access", price: 10000, accessDurationDays: 30, grants: [{ resourceType: "level", resourceId: 9 }] },
  });
  expectStatus(wrongAll, 400, "all_access wrong grant");
  const wrongSingle = await call("POST", "/mock-api/admin/products", {
    actor: "admin-1",
    body: { name: "Salah 2", productType: "single", price: 10000, accessDurationDays: 30, grants: [{ resourceType: "level", resourceId: 9 }, { resourceType: "level", resourceId: 10 }] },
  });
  expectStatus(wrongSingle, 400, "single multiple grants");
  const zeroPrice = await call("POST", "/mock-api/admin/products", {
    actor: "admin-1",
    body: { name: "Gratis", productType: "single", price: 0, accessDurationDays: 30, grants: [{ resourceType: "level", resourceId: 9 }] },
  });
  expectStatus(zeroPrice, 400, "zero price");
  const teacherCreate = await call("POST", "/mock-api/admin/products", {
    actor: "teacher-1",
    body: { name: "Guru", productType: "single", price: 10000, accessDurationDays: 30, grants: [{ resourceType: "level", resourceId: 9 }] },
  });
  expectStatus(teacherCreate, 403, "teacher create product");
  check("validasi produk & otorisasi admin");

  const bundle = await call("POST", "/mock-api/admin/products", {
    actor: "admin-1",
    body: {
      name: "Paket TK1 + Ujian TK2", productType: "bundle", price: 35000, accessDurationDays: 30,
      grants: [{ resourceType: "level", resourceId: 9 }, { resourceType: "assessment", resourceId: 10 }],
    },
  });
  expectStatus(bundle, 201, "bundle create");
  assert.equal(bundle.data.data.product.productType, "bundle");
  assert.equal(bundle.data.data.product.grants.length, 2);
  check("admin membuat bundle dengan dua cakupan");

  // Stacking: user-2 sudah punya enrollment permanent product 3 (tidak bisa beli lagi),
  // jadi gunakan user-1 dan produk 6 (level SD3 30 hari) yang sedang diskon contoh.
  const firstOrder = await call("POST", "/mock-api/orders", { actor: "user-1", body: { productId: 6 } });
  expectStatus(firstOrder, 201, "stack order 1");
  const firstNo = firstOrder.data.data.order.orderNo;
  await call("POST", `/mock-api/orders/${firstNo}/proofs`, { actor: "user-1", body: { filename: "a.jpg", mimeType: "image/jpeg", size: 1000 } });
  const firstApproved = await call("POST", `/mock-api/admin/orders/${firstNo}/approve`, { actor: "admin-1", body: {} });
  expectStatus(firstApproved, 200, "stack approve 1");
  const firstEnrollment = firstApproved.data.data.enrollments[0];
  assert.equal(firstEnrollment.expiresAt !== null, true);
  const firstExpiry = Date.parse(firstEnrollment.expiresAt);

  const secondOrder = await call("POST", "/mock-api/orders", { actor: "user-1", body: { productId: 6 } });
  expectStatus(secondOrder, 201, "stack order 2");
  const secondNo = secondOrder.data.data.order.orderNo;
  await call("POST", `/mock-api/orders/${secondNo}/proofs`, { actor: "user-1", body: { filename: "b.jpg", mimeType: "image/jpeg", size: 1000 } });
  const secondApproved = await call("POST", `/mock-api/admin/orders/${secondNo}/approve`, { actor: "admin-1", body: {} });
  expectStatus(secondApproved, 200, "stack approve 2");
  const secondEnrollment = secondApproved.data.data.enrollments[0];
  assert.equal(Date.parse(secondEnrollment.startsAt), firstExpiry);
  assert.equal(Date.parse(secondEnrollment.expiresAt), firstExpiry + 30 * 24 * 60 * 60 * 1000);
  check("pembelian ulang produk sama menumpuk masa aktif setelah expiry terjauh");
}

// ── Rekening bank & bukti milik orang lain ───────────────────────────────────
{
  const reset = await call("POST", "/mock-api/reset", { body: {} });
  expectStatus(reset, 200, "reset 3");
  const publicAccounts = await call("GET", "/mock-api/bank-accounts");
  expectStatus(publicAccounts, 200, "bank public");
  assert.equal(publicAccounts.data.data.accounts.length, 2);
  const added = await call("POST", "/mock-api/admin/bank-accounts", {
    actor: "admin-1",
    body: { bankName: "BRI", accountNumber: "1122334455", accountHolder: "PT Menara Sains dan Teknologi", isActive: true, sortOrder: 3 },
  });
  expectStatus(added, 201, "bank create");
  const afterAdd = await call("GET", "/mock-api/bank-accounts");
  assert.equal(afterAdd.data.data.accounts.length, 3);
  const toggled = await call("PATCH", `/mock-api/admin/bank-accounts/${added.data.data.account.id}`, { actor: "admin-1", body: { isActive: false } });
  expectStatus(toggled, 200, "bank toggle");
  const afterToggle = await call("GET", "/mock-api/bank-accounts");
  assert.equal(afterToggle.data.data.accounts.length, 2);
  check("rekening nonaktif tidak tampil di endpoint publik");

  const content = await call("GET", "/mock-api/proofs/1/content", { actor: "user-2" });
  expectStatus(content, 404, "other proof content 2");
  check("pengguna lain tidak bisa mengakses bukti order Rina");
}

server.close();
console.log(`\n✅ PASS — ${checks.length} skenario backend mockup berhasil:\n`);
for (const [index, name] of checks.entries()) console.log(`  ${String(index + 1).padStart(2, "0")}. ${name}`);
