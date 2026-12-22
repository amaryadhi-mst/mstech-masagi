# Kontrak API Backend — Langganan & Akses MSTech Masagi

**Versi:** 1.0 (draf untuk review) · **Tanggal:** 22 Desember 2026
**Mock server:** [`server.mjs`](./server.mjs) · **Explorer:** [`explorer.html`](./explorer.html)
**Acuan aturan bisnis:** [`../PRD-Langganan-MSTech-Masagi.md`](../PRD-Langganan-MSTech-Masagi.md) · [`../RANCANGAN-DATABASE.md`](../RANCANGAN-DATABASE.md)

Dokumen ini menjelaskan **bentuk backend yang diusulkan**: siapa boleh memanggil apa, input apa
yang dikirim, data apa yang dikembalikan, error apa yang muncul, dan bagaimana transaksi
penting berjalan. Mock server dapat dijalankan untuk mencoba semuanya tanpa database.

> **Penting:** Mock memakai pembungkus REST (`/mock-api/...`) agar mudah diklik dari browser.
> Di aplikasi produksi, MSTech Masagi memakai **tRPC** untuk operasi biasa. Tabel pemetaan
> di Bagian 3 menghubungkan setiap endpoint mock ke prosedur tRPC yang diusulkan. Hanya
> unggah/unduh berkas bukti yang memakai **REST + multipart**, sama seperti endpoint upload
> materi yang sudah ada di `server/_core/index.ts`.

---

## 1. Prinsip Kontrak

1. **Server adalah sumber kebenaran.** Harga, total, cakupan, masa berlaku, dan keputusan
   akses dihitung di server. Klien hanya mengirim ID produk/pesanan dan jawaban pengguna.
2. **Snapshot transaksi.** `order.items[].unitPrice`, `accessDurationDays`, dan
   `grantSnapshot` tidak berubah walau katalog diubah kemudian.
3. **Akses = union enrollment aktif.** Staf (admin/guru/manajer) mendapat `staff_bypass`;
   pengguna biasa mengikuti grant pada Bagian 4.
4. **Kepemilikan diperiksa.** Pesanan/bukti milik orang lain menghasilkan 404 (bukan 403)
   agar keberadaannya tidak bocor. Endpoint admin mengembalikan 403 untuk non-admin.
5. **Perubahan status hanya lewat transisi sah.** Approval idempoten; penolakan wajib alasan.
6. **Bukti bayar privat.** Respons pesanan hanya memuat metadata dan `viewUrl`; tidak ada
   URL publik permanen ke file asli.
7. **Zod / validasi ketat** di lapisan prosedur; error konsisten dan berbahasa Indonesia.

---

## 2. Autentikasi, Aktor, dan Format Respons

### 2.1 Produksi

- Semua prosedur `protectedProcedure` dan endpoint REST baru memakai sesi cookie yang sama
  dengan aplikasi (`app_session_id` → `ctx.user` / `sdk.authenticateRequest`).
- Pemeriksaan peran: `ctx.user.role` (`user`, `admin`, `teacher`, `school_manager`).
- Tidak ada header debug semacam `x-mock-user` di produksi.
- Unggah bukti memakai `multer({ storage: memoryStorage(), limits: { fileSize: 5MB } })`,
  lalu disimpan ke storage privat (bukan bucket publik). Hanya metadata + object key yang
  disimpan di database.

### 2.2 Mock

| Header | Nilai | Arti |
|---|---|---|
| `x-mock-user` | `guest` / tidak dikirim | Tamu (belum login) |
| `x-mock-user` | `user-1` | Rina Putri — siswa, belum punya akses aktif |
| `x-mock-user` | `user-2` | Budi Santoso — siswa, punya enrollment permanen Level TK1 |
| `x-mock-user` | `user-3` | Siti Aminah — siswa |
| `x-mock-user` | `admin-1` | Admin MSTech |
| `x-mock-user` | `teacher-1` | Guru MSTech |
| `x-mock-user` | `manager-1` | Manajer sekolah |

Explorer menambahkan header ini otomatis sesuai pilihan **Aktor / sesi** di kanan atas.

### 2.3 Format respons mock

Sukses:

```json
{ "ok": true, "data": { "...": "sesuai endpoint" } }
```

Error:

```json
{
  "ok": false,
  "error": {
    "code": "CONFLICT",
    "message": "Pesanan berstatus approved tidak dapat ditolak",
    "details": null
  }
}
```

Padanan kode di tRPC produksi memakai `TRPCError`:

| HTTP mock | `TRPCError.code` | Kapan |
|---|---|---|
| 400 | `BAD_REQUEST` | Input tidak valid, alasan tolak kosong, file tidak didukung |
| 401 | `UNAUTHORIZED` | Belum login |
| 403 | `FORBIDDEN` | Bukan admin / bukan pihak berwenang |
| 404 | `NOT_FOUND` | Resource tidak ada atau bukan milik aktor |
| 409 | `CONFLICT` | Transisi status tidak sah, produk sudah permanen, pesanan kedaluwarsa |
| 500 | `INTERNAL_SERVER_ERROR` | Kesalahan tak terduga (jangan bocorkan detail) |

Bentuk sukses tRPC tetap mengikuti konvensi aplikasi (`superjson`); `data` di dokumen ini
adalah isi objek setelah `result.data`/`result.data.json` dibuka oleh klien tRPC.

---

## 3. Pemetaan Endpoint Mock ke Produksi

PREFIX tRPC yang diusulkan adalah `billing.*` yang didaftarkan sebagai sub-router di
`appRouter`. Nama akhir dapat disesuaikan dengan konvensi repo.

| Kebutuhan | tRPC produksi (usulan) | REST file produksi | Mock endpoint |
|---|---|---|---|
| Katalog produk publik | `billing.catalog.list` | — | `GET /mock-api/catalog/products` |
| Detail produk | `billing.catalog.getBySlug` | — | `GET /mock-api/catalog/products/{slug}` |
| Rekening aktif | `billing.bankAccounts.listActive` | — | `GET /mock-api/bank-accounts` |
| Akses aktif aktor | `billing.access.me` | — | `GET /mock-api/access/me` |
| Cek izin satu resource | `billing.access.check` | — | `GET /mock-api/access/check` |
| Level + flag akses (contoh konten) | `levels.getById` diperluas | — | `GET /mock-api/learn/levels/{levelId}` |
| Buat pesanan | `billing.orders.create` | — | `POST /mock-api/orders` |
| Daftar pesanan sendiri | `billing.orders.myList` | — | `GET /mock-api/orders/my` |
| Detail pesanan | `billing.orders.get` | — | `GET /mock-api/orders/{orderNo}` |
| Unggah bukti bayar | — | `POST /api/billing/orders/:orderNo/proofs` (multipart) | `POST /mock-api/orders/{orderNo}/proofs` (JSON metadata) |
| Batalkan pesanan | `billing.orders.cancel` | — | `POST /mock-api/orders/{orderNo}/cancel` |
| Lihat isi bukti privat | — | `GET /api/billing/proofs/:proofId/content` | `GET /mock-api/proofs/{proofId}/content` |
| Antrean verifikasi admin | `billing.admin.orders.list` | — | `GET /mock-api/admin/orders` |
| Detail verifikasi admin | `billing.admin.orders.get` | — | `GET /mock-api/admin/orders/{orderNo}` |
| Setujui pembayaran | `billing.admin.orders.approve` | — | `POST /mock-api/admin/orders/{orderNo}/approve` |
| Tolak pembayaran | `billing.admin.orders.reject` | — | `POST /mock-api/admin/orders/{orderNo}/reject` |
| Semua produk admin | `billing.admin.products.list` | — | `GET /mock-api/admin/products` |
| Buat produk | `billing.admin.products.create` | — | `POST /mock-api/admin/products` |
| Ubah produk/harga | `billing.admin.products.update` | — | `PATCH /mock-api/admin/products/{id}` |
| Cari pengguna | `billing.admin.users.search` | — | `GET /mock-api/admin/users` |
| Enrollment seorang pengguna | `billing.admin.enrollments.listByUser` | — | `GET /mock-api/admin/users/{userId}/enrollments` |
| Beri akses manual | `billing.admin.enrollments.grant` | — | `POST /mock-api/admin/enrollments` |
| Cabut akses | `billing.admin.enrollments.revoke` | — | `POST /mock-api/admin/enrollments/{enrollmentId}/revoke` |
| Semua rekening admin | `billing.admin.bankAccounts.list` | — | `GET /mock-api/admin/bank-accounts` |
| Tambah rekening | `billing.admin.bankAccounts.create` | — | `POST /mock-api/admin/bank-accounts` |
| Ubah rekening | `billing.admin.bankAccounts.update` | — | `PATCH /mock-api/admin/bank-accounts/{id}` |

### 3.1 Sketsa router tRPC produksi

```ts
// server/routers.ts — ringkasan bentuk yang diusulkan
export const appRouter = router({
  // ... router yang sudah ada (auth, levels, exercises, ...)
  billing: router({
    catalog: router({
      list: publicProcedure
        .input(z.object({ q: z.string().optional(), productType: z.string().optional() }).optional())
        .query(({ input }) => catalogService.listPublic(input ?? {})),
      getBySlug: publicProcedure
        .input(z.object({ slug: z.string() }))
        .query(({ input }) => catalogService.getPublicBySlug(input.slug)),
    }),
    bankAccounts: router({
      listActive: publicProcedure.query(() => billingService.listActiveBankAccounts()),
    }),
    access: router({
      me: protectedProcedure.query(({ ctx }) => accessService.getMyAccess(ctx.user.id)),
      check: protectedProcedure
        .input(z.object({ resourceType: resourceTypeEnum, resourceId: z.number().int().nonnegative() }))
        .query(({ ctx, input }) => accessService.checkForUser(ctx.user, input)),
    }),
    orders: router({
      create: protectedProcedure
        .input(z.object({ productId: z.number().int().positive(), note: z.string().max(500).optional() }))
        .mutation(({ ctx, input }) => orderService.create(ctx.user, input)),
      myList: protectedProcedure
        .input(z.object({ status: orderStatusEnum.optional() }).optional())
        .query(({ ctx, input }) => orderService.listMine(ctx.user.id, input?.status)),
      get: protectedProcedure
        .input(z.object({ orderNo: z.string().min(1) }))
        .query(({ ctx, input }) => orderService.getVisible(ctx.user, input.orderNo)),
      cancel: protectedProcedure
        .input(z.object({ orderNo: z.string().min(1), note: z.string().max(500).optional() }))
        .mutation(({ ctx, input }) => orderService.cancel(ctx.user, input)),
    }),
    admin: router({
      orders: router({
        list: adminProcedure
          .input(z.object({ status: orderStatusEnum.optional(), q: z.string().optional() }).optional())
          .query(({ input }) => orderService.listAdmin(input ?? {})),
        get: adminProcedure.input(z.object({ orderNo: z.string() })).query(({ input }) => orderService.getAdmin(input.orderNo)),
        approve: adminProcedure
          .input(z.object({ orderNo: z.string(), note: z.string().max(500).optional() }))
          .mutation(({ ctx, input }) => orderService.approve(ctx.user, input)),
        reject: adminProcedure
          .input(z.object({ orderNo: z.string(), reason: z.string().trim().min(1).max(500) }))
          .mutation(({ ctx, input }) => orderService.reject(ctx.user, input)),
      }),
      products: router({ /* list / create / update dengan Zod input produk */ }),
      users: router({ search: adminProcedure.input(z.object({ q: z.string().optional() })).query(...) }),
      enrollments: router({ /* listByUser / grant / revoke */ }),
      bankAccounts: router({ /* list / create / update */ }),
    }),
  }),
});
```

Endpoint file Express (produksi) didaftarkan sebelum middleware Vite, seperti endpoint
`/api/upload/material` yang sudah ada:

```ts
app.post("/api/billing/orders/:orderNo/proofs", upload.single("file"), async (req, res) => { ... });
app.get("/api/billing/proofs/:proofId/content", async (req, res) => { ... });
```

---

## 4. Model Data yang Dikembalikan

Bentuk di bawah adalah bentuk JSON mock; nama kolom mengikuti rancangan database.

### 4.1 `Product` (katalog)

```json
{
  "id": 3,
  "code": "level-tk1",
  "name": "Akses Level TK1 — Mengenal Angka 1–5",
  "slug": "akses-level-tk1",
  "description": "Semua pelajaran, latihan, dan ujian Level TK1. Sekali bayar, akses permanen.",
  "productType": "single",
  "price": 25000,
  "accessDurationDays": null,
  "durationLabel": "Permanen",
  "isActive": true,
  "isPublic": true,
  "sortOrder": 10,
  "summary": "Level: TK1 — Mengenal Angka 1–5",
  "grants": [
    { "resourceType": "level", "resourceId": 9, "label": "Level: TK1 — Mengenal Angka 1–5" }
  ],
  "createdAt": "2026-12-01T00:00:00.000Z",
  "updatedAt": "2026-12-01T00:00:00.000Z"
}
```

`accessDurationDays: null` = permanen. `productType`: `single` | `bundle` | `all_access`.

### 4.2 `Order`

```json
{
  "id": 5,
  "orderNo": "MSG-261222-7K4Q9A",
  "userId": 1,
  "status": "payment_review",
  "subtotal": 25000,
  "discountTotal": 0,
  "total": 25000,
  "buyerNote": null,
  "expiresAt": "2026-12-23T04:18:00.000Z",
  "paymentSubmittedAt": "2026-12-22T04:25:00.000Z",
  "reviewedAt": null,
  "reviewedBy": null,
  "rejectionReason": null,
  "items": [
    {
      "id": 5,
      "productId": 3,
      "productName": "Akses Level TK1 — Mengenal Angka 1–5",
      "productType": "single",
      "unitPrice": 25000,
      "quantity": 1,
      "lineTotal": 25000,
      "accessDurationDays": null,
      "grantSnapshot": [
        { "resourceType": "level", "resourceId": 9, "label": "Level: TK1 — Mengenal Angka 1–5" }
      ],
      "createdAt": "2026-12-22T04:18:00.000Z"
    }
  ],
  "proofs": [
    {
      "id": 5,
      "originalName": "bukti-transfer.jpg",
      "mimeType": "image/jpeg",
      "fileSize": 245120,
      "senderName": "Rina P.",
      "note": null,
      "uploadedAt": "2026-12-22T04:25:00.000Z",
      "viewUrl": "/mock-api/proofs/5/content"
    }
  ],
  "events": [
    { "id": 13, "fromStatus": null, "toStatus": "pending_payment", "actorRole": "user", "actorId": 1, "proofId": null, "note": "Pesanan dibuat", "createdAt": "2026-12-22T04:18:00.000Z" }
  ],
  "createdAt": "2026-12-22T04:18:00.000Z",
  "updatedAt": "2026-12-22T04:25:00.000Z"
}
```

Detail admin menambahkan `buyer: { id, name, email }`. Mock tidak mengembalikan `storageKey`.
Di produksi, `viewUrl` mengarah ke endpoint privat (bukan URL storage).

### 4.3 `Enrollment`

```json
{
  "id": 2,
  "userId": 1,
  "productId": 3,
  "productName": "Akses Level TK1 — Mengenal Angka 1–5",
  "orderItemId": 5,
  "source": "purchase",
  "grantedBy": null,
  "startsAt": "2026-12-22T04:25:00.000Z",
  "expiresAt": null,
  "revokedAt": null,
  "revokedBy": null,
  "revokeReason": null,
  "note": "Dari pesanan MSG-261222-7K4Q9A",
  "status": "active",
  "grants": [
    { "resourceType": "level", "resourceId": 9, "label": "Level: TK1 — Mengenal Angka 1–5" }
  ],
  "createdAt": "2026-12-22T04:25:00.000Z",
  "updatedAt": "2026-12-22T04:25:00.000Z"
}
```

`status` adalah nilai turunan: `active` | `scheduled` | `expired` | `revoked`.
`source`: `purchase` | `admin_grant` | `migration` | `promo`.

### 4.4 `AccessSummary` (`billing.access.me`)

```json
{
  "userId": 1,
  "staffBypass": false,
  "activeEnrollments": [ /* Enrollment aktif */ ],
  "effectiveGrants": [
    { "resourceType": "level", "resourceId": 9, "label": "Level: TK1 — Mengenal Angka 1–5" }
  ]
}
```

Untuk `admin`, `teacher`, `school_manager`: `staffBypass: true`. Untuk tamu: 401.

### 4.5 `LearnLevel` (`GET /mock-api/learn/levels/{levelId}`)

Contoh bentuk respons yang diusulkan untuk `levels.getById` (ditambah flag akses):

```json
{
  "id": 9,
  "code": "TK1",
  "title": "TK1 — Mengenal Angka 1–5",
  "access": { "allowed": false, "reason": "no_grant" },
  "practice": { "allowed": false, "reason": "no_grant" },
  "assessment": { "id": 9, "title": "Ujian Level TK1", "allowed": false, "reason": "no_grant" },
  "lessons": [
    { "id": 101, "title": "Mengenal Angka 1 dan 2", "allowed": false, "reason": "no_grant" }
  ]
}
```

`reason`: `staff_bypass` | `all_access` | `level_grant` | `direct_grant` | `no_grant`.
`allowed` adalah ringkasan boolean; `reason` membantu UI/debug.

---

## 5. Referensi Endpoint

Semua path di bawah relatif terhadap origin mock (`http://127.0.0.1:8787`).
Tanda 🔒 = butuh login; 👑 = hanya admin. Body/JSON hanya untuk `POST`/`PATCH`.

### 5.1 Katalog & Akses (publik / login)

#### `GET /mock-api/catalog/products` — publik

Query opsional: `q` (cari nama/deskripsi/slug), `productType` (`all_access` | `single` | `bundle`).
Hanya produk `isActive=true` dan `isPublic=true`, diurutkan `sortOrder`.

Respons 200:
```json
{ "ok": true, "data": { "products": [ /* Product[] */ ] } }
```

#### `GET /mock-api/catalog/products/{slug}` — publik

Respons 200 `{ "ok": true, "data": { "product": { /* Product */ } } }`.
404 `NOT_FOUND` bila tidak ada / nonaktif / non-publik.

#### `GET /mock-api/bank-accounts` — publik

Respons 200:
```json
{
  "ok": true,
  "data": {
    "accounts": [
      {
        "id": 1, "bankName": "BCA", "accountNumber": "1234567890",
        "accountHolder": "PT Menara Sains dan Teknologi", "branch": null,
        "notes": "Cantumkan nomor pesanan di berita transfer", "isActive": true, "sortOrder": 1
      }
    ]
  }
}
```
Hanya rekening aktif, urut `sortOrder`.

#### `GET /mock-api/access/me` — 🔒 login

Respons 200 `{ ok:true, data: AccessSummary }`. 401 bila tamu.

#### `GET /mock-api/access/check?resourceType=level&resourceId=9` — 🔒 login

Respons 200:
```json
{
  "ok": true,
  "data": {
    "resourceType": "level",
    "resourceId": 9,
    "label": "Level: TK1 — Mengenal Angka 1–5",
    "allowed": true,
    "reason": "level_grant"
  }
}
```
`resourceType` harus tipe valid selain `all`; nilai/ID tidak dikenal → 400/404.

#### `GET /mock-api/learn/levels/{levelId}` — 🔒 login

Respons 200 `{ ok:true, data: LearnLevel }`. Level tidak dikenal → 404.
Contoh ini adalah pola yang harus diterapkan ke endpoint konten yang sudah ada.

### 5.2 Pesanan Pengguna

#### `POST /mock-api/orders` — 🔒 login

Body:
```json
{ "productId": 3, "note": "" }
```

- `productId` wajib, integer. `note` opsional ≤ 500 karakter.
- Total dihitung dari harga produk; klien **tidak boleh** mengirim `price`/`total`.
- Jika ada pesanan `pending_payment` milik aktor untuk produk sama dan belum kedaluwarsa:
  HTTP 200, `resumed: true`, mengembalikan pesanan yang sama (tidak membuat duplikat).
- Jika aktor sudah punya enrollment permanen untuk produk yang sama: 409 `CONFLICT`.
- Selain itu: HTTP 201, status awal `pending_payment`, `expiresAt = now + 24 jam`.

Respons 201:
```json
{
  "ok": true,
  "data": {
    "order": { /* Order */ },
    "resumed": false
  }
}
```

Catatan implementasi tRPC: tRPC tidak mengembalikan HTTP 201 terpisah; status sukses tRPC
cukup `result`, sedangkan `resumed` tetap ada di data.

#### `GET /mock-api/orders/my` — 🔒 login

Query opsional `status`. Respons 200 `{ ok:true, data: { orders: Order[] } }`, terbaru dulu.

#### `GET /mock-api/orders/{orderNo}` — 🔒 login

Pemilik atau admin. Pengguna lain → **404 `NOT_FOUND`** ("Pesanan tidak ditemukan").
Respons 200 `{ ok:true, data: { order: Order } }` (admin mendapat `buyer`).

#### `POST /mock-api/orders/{orderNo}/proofs` — 🔒 pemilik

**Di produksi:** endpoint REST `POST /api/billing/orders/:orderNo/proofs`, `multipart/form-data`:

| Field | Tipe | Wajib | Keterangan |
|---|---|---|---|
| `file` | berkas | ya | JPEG/PNG/WebP/PDF, maks 5 MB, validasi magic bytes |
| `senderName` | teks | tidak | Nama pengirim, ≤ 150 |
| `note` | teks | tidak | Catatan pengguna, ≤ 500 |

**Di mock:** body JSON mensimulasikan metadata file:
```json
{ "filename": "bukti-transfer.jpg", "mimeType": "image/jpeg", "size": 245120, "senderName": "Rina P.", "note": "" }
```

Aturan:

- Hanya pemilik pesanan (admin tidak mengunggah atas nama pengguna di endpoint ini).
- `pending_payment` boleh (jika belum lewat `expiresAt`), `payment_review` boleh mengganti bukti,
  `rejected` boleh unggah ulang. `approved`/`cancelled`/`expired` → 409.
- Jika `pending_payment` sudah lewat `expiresAt`, server menandai `expired` lalu 409.
- Tipe/ukuran tidak valid → 400 `BAD_REQUEST`; pengguna lain → 404.
- Bukti lama **tidak dihapus**; bukti terbaru = `proofs` dengan `uploadedAt`/`id` terbesar.
- Status menjadi `payment_review`, `paymentSubmittedAt` diisi, event dicatat, `rejectionReason` dikosongkan.

Respons 201 (mock):
```json
{
  "ok": true,
  "data": {
    "order": { /* Order dengan status payment_review */ },
    "proof": { "id": 5, "originalName": "bukti-transfer.jpg", "mimeType": "image/jpeg", "fileSize": 245120, "uploadedAt": "..." }
  }
}
```

#### `POST /mock-api/orders/{orderNo}/cancel` — 🔒 login/admin

Body `{ "note": "Salah pilih paket" }` opsional.

- Pengguna hanya boleh membatalkan pesanannya yang berstatus `pending_payment`.
- Admin boleh membatalkan `pending_payment`, `payment_review`, atau `rejected`.
- `approved`/`cancelled`/`expired` → 409.
- Event `cancelled` dicatat dengan aktor.

Respons 200 `{ ok:true, data: { order: Order } }`.

#### `GET /mock-api/proofs/{proofId}/content` — 🔒 pemilik/admin

Produksi: `GET /api/billing/proofs/:proofId/content` → stream file privat dengan
`Content-Type` asli, `Content-Disposition: inline`, `Cache-Control: private, no-store`,
`X-Content-Type-Options: nosniff`; cek sesi + kepemilikan order/admin.
Mock mengembalikan `text/plain` berisi metadata untuk mensimulasikan file.

### 5.3 Admin — Verifikasi Pembayaran 👑

#### `GET /mock-api/admin/orders?status=payment_review&q=` — admin

- `status` opsional (`pending_payment` | `payment_review` | `rejected` | `approved` | `cancelled` | `expired` | `all`).
- `q` mencari `orderNo`, nama pembeli, email.
- Jika `status=payment_review`: **urut naik berdasarkan `paymentSubmittedAt`** (paling lama lebih dulu).
- Respons: `{ ok:true, data: { orders: Order[] } }`, tiap order berisi `buyer`.

#### `GET /mock-api/admin/orders/{orderNo}` — admin

Respons 200 `{ ok:true, data: { order: OrderAdmin } }`.

#### `POST /mock-api/admin/orders/{orderNo}/approve` — admin

Body `{ "note": "Transfer terverifikasi" }` opsional.

Aturan transaksi (produksi):

1. `SELECT ... FOR UPDATE` baris order dan bukti; pastikan status `payment_review`.
2. Jika sudah `approved`: kembalikan data order + enrollment yang sudah ada,
   `idempotent: true`, tanpa membuat enrollment baru.
3. Status lain → 409 `CONFLICT`.
4. Untuk setiap `order_items`:
   - salin `grantSnapshot` → `enrollment_grants`;
   - `startsAt = max(now, expiresAt terjauh enrollment aktif dengan userId & productId sama)`;
   - `expiresAt = startsAt + accessDurationDays` (atau NULL permanen);
   - insert `enrollments` (`source=purchase`, `orderItemId` unik).
5. Order → `approved`, isi `reviewedBy/reviewedAt`, event `approved`.

Respons 200:
```json
{
  "ok": true,
  "data": {
    "order": { /* OrderAdmin status approved */ },
    "enrollments": [ /* Enrollment baru atau yang sudah ada saat idempoten */ ],
    "idempotent": false
  }
}
```

#### `POST /mock-api/admin/orders/{orderNo}/reject` — admin

Body `{ "reason": "Nominal transfer tidak sesuai" }` — **wajib**, trim, ≤ 500.

- Status harus `payment_review`, selain itu 409.
- `reason` kosong → 400.
- Order → `rejected`, isi `rejectionReason`, `reviewedBy`, `reviewedAt`, event `rejected` dengan `proofId` terbaru.
- Tidak membuat enrollment. Pengguna dapat mengunggah ulang bukti.

Respons 200 `{ ok:true, data: { order: OrderAdmin } }`.

### 5.4 Admin — Produk & Harga 👑

#### `GET /mock-api/admin/products`

Semua produk (termasuk nonaktif/non-publik): `{ ok:true, data:{ products: Product[] } }`.

#### `POST /mock-api/admin/products`

Body:
```json
{
  "name": "Akses Level TK2",
  "description": "Semua isi Level TK2 selama 30 hari",
  "productType": "single",
  "price": 30000,
  "accessDurationDays": 30,
  "isActive": true,
  "isPublic": true,
  "sortOrder": 50,
  "grants": [{ "resourceType": "level", "resourceId": 10 }]
}
```

Validasi:

- `name` wajib; `productType` ∈ `single|bundle|all_access`.
- `price` bilangan bulat ≥ 1 (IDR).
- `accessDurationDays` bilangan bulat 1–3650 atau `null` (permanen).
- `grants`: array ≥ 1.
  - `all_access`: **tepat satu** `{resourceType:"all", resourceId:0}`.
  - `single`: **tepat satu** cakupan (bukan `all`).
  - `bundle`: ≥ 1 cakupan (bukan `all`), tanpa duplikat.
  - Semua resource harus ada; `assessment` memakai ID level.
- Respons 201 `{ ok:true, data:{ product } }`; validasi gagal → 400.

#### `PATCH /mock-api/admin/products/{id}`

Body parsial: field yang boleh diubah `name`, `description`, `productType`, `price`,
`accessDurationDays`, `isActive`, `isPublic`, `sortOrder`, `grants`.
Validasi memakai gabungan nilai lama + baru. Respons 200 `{ ok:true, data:{ product } }`.
Perubahan harga tidak mengubah snapshot pesanan lama.

#### Katalog admin: produk nonaktif

Produk dengan `isActive=false` tidak muncul di katalog publik; pesanan lama tetap dapat
direview/disetujui dengan snapshot `grantSnapshot`/`accessDurationDays` dari item.

### 5.5 Admin — Pengguna & Enrollment Manual 👑

#### `GET /mock-api/admin/users?q=rina`

Respons 200 `{ ok:true, data:{ users:[{ id, name, email, role }] } }`.

#### `GET /mock-api/admin/users/{userId}/enrollments`

Respons 200:
```json
{
  "ok": true,
  "data": {
    "user": { "id": 1, "name": "Rina Putri", "email": "rina@email.com", "role": "user" },
    "enrollments": [ /* Enrollment[] termasuk revoked/expired/scheduled */ ]
  }
}
```

#### `POST /mock-api/admin/enrollments`

Body **produk**:
```json
{ "userId": 1, "productId": 5, "durationDays": null, "note": "Siswa sekolah mitra — batch Des" }
```

Body **konten langsung** (hanya satu resource, `durationDays` wajib ada):
```json
{
  "userId": 1,
  "resource": { "resourceType": "level", "resourceId": 10 },
  "startsAt": "2026-12-24T00:00:00.000Z",
  "durationDays": 7,
  "note": "Program remedial"
}
```

Aturan:

- `userId` wajib dan pengguna harus ada.
- Pilih **tepat satu** dari `productId` atau `resource`.
- `productId` → salin `product_grants`; `durationDays` default = `product.accessDurationDays`.
- `resource` → satu cakupan langsung (bukan `all`); `durationDays` wajib dikirim, boleh `null`.
- `durationDays` ∈ 1–3650 atau `null` (permanen).
- `startsAt` opsional, default sekarang; boleh di masa depan (status `scheduled`).
- `extendFromCurrent: true` (opsional, hanya untuk productId): jika ada enrollment aktif
  produk sama, `startsAt` digeser ke `expiresAt` terjauh. Jika ada yang permanen → 409.
- Enrollment baru: `source: "admin_grant"`, `grantedBy = admin.id`, `orderItemId = null`.
- Respons 201 `{ ok:true, data:{ enrollment } }`.

#### `POST /mock-api/admin/enrollments/{enrollmentId}/revoke`

Body `{ "reason": "Demo pencabutan akses" }` — wajib.
Set `revokedAt`, `revokedBy`, `revokeReason`. Idempoten bila sudah dicabut
(`idempotent: true` dikembalikan mock). Tidak menghapus progres.
Respons 200 `{ ok:true, data:{ enrollment } }`.

### 5.6 Admin — Rekening Bank 👑

#### `GET /mock-api/admin/bank-accounts`

Respons 200 `{ ok:true, data:{ accounts:[...] } }` termasuk nonaktif, urut `sortOrder`.

#### `POST /mock-api/admin/bank-accounts`

Body: `bankName`, `accountNumber`, `accountHolder` wajib; `branch`, `notes` opsional;
`isActive` default true; `sortOrder` default 0. Kombinasi `bankName + accountNumber` unik.
Respons 201 `{ ok:true, data:{ account } }`.

#### `PATCH /mock-api/admin/bank-accounts/{id}`

Body parsial field yang sama. Respons 200 `{ ok:true, data:{ account } }`.
Menonaktifkan rekening membuatnya tidak muncul di `GET /mock-api/bank-accounts`.

### 5.7 Endpoint Khusus Mock

| Endpoint | Fungsi |
|---|---|
| `GET /health` | Cek server hidup |
| `GET /mock-api/meta` | Daftar aktor, batas, tipe produk/resource |
| `GET /mock-api/debug/state` | Ringkasan state untuk explorer |
| `POST /mock-api/reset` | Reset data in-memory ke kondisi awal |
| `GET /` | Halaman explorer interaktif |

Endpoint khusus mock **tidak boleh ada** di produksi (terutama `reset` dan header `x-mock-user`).

---

## 6. Alur Utama (Sequence)

### 6.1 Pembelian → bukti → persetujuan → akses

```mermaid
sequenceDiagram
    actor Rina as Pengguna
    participant UI as Frontend
    participant API as tRPC / REST
    participant DB as MySQL
    participant S as Storage privat
    actor Admin

    Rina->>UI: Pilih produk → Buat Pesanan
    UI->>API: billing.orders.create({ productId })
    API->>DB: baca produk + harga
    API->>DB: insert orders + order_items (snapshot) + order_events
    API-->>UI: Order (pending_payment, expiresAt)
    UI-->>Rina: Instruksi transfer + rekening aktif
    Rina->>UI: Transfer bank & pilih foto bukti
    UI->>API: POST /api/billing/orders/{orderNo}/proofs (multipart)
    API->>API: cek sesi/pemilik, status, tipe (magic bytes), ukuran
    API->>S: simpan file privat
    API->>DB: insert payment_proofs + update orders(payment_review) + event
    API-->>UI: Order (payment_review)
    Admin->>API: billing.admin.orders.list({ status: "payment_review" })
    Admin->>API: billing.admin.orders.approve({ orderNo })
    API->>DB: BEGIN; lock order; validasi payment_review
    API->>DB: insert enrollments + enrollment_grants dari snapshot
    API->>DB: update orders(approved) + event; COMMIT
    API-->>Admin: Order approved + Enrollment[]
    Rina->>API: billing.access.me()
    API-->>Rina: activeEnrollments + effectiveGrants
    UI-->>Rina: TK1 terbuka
```

### 6.2 Enrollment manual → pencabutan

```mermaid
sequenceDiagram
    actor Admin
    participant API as tRPC
    participant DB as MySQL

    Admin->>API: billing.admin.enrollments.grant({ userId, productId | resource, startsAt?, durationDays?, note })
    API->>DB: BEGIN
    API->>DB: validasi user/produk/resource/role admin
    API->>DB: insert enrollments (source=admin_grant) + enrollment_grants
    API->>DB: COMMIT
    API-->>Admin: Enrollment (active/scheduled)
    Note over Admin,API: Tidak ada order, bukti, atau pembayaran
    Admin->>API: billing.admin.enrollments.revoke({ enrollmentId, reason })
    API->>DB: update enrollments(revokedAt, revokedBy, revokeReason)
    API-->>Admin: Enrollment (revoked)
```

---

## 7. Aturan Implementasi Backend

### 7.1 Access service

Buat satu service/module terpusat, misalnya `server/billing/access.ts`:

```ts
type ResourceType = "all" | "level" | "lesson" | "assessment" | "video" | "material"
  | "extra_exercise" | "other_subject" | "teacher_exercise";

getActiveGrants(userId: number, now?: Date): Promise<GrantKey[]>
checkAccess(user: User, resourceType: ResourceType, resourceId: number): Promise<AccessResult>
getLevelAccess(user: User, levelId: number): Promise<LearnLevelAccess>
```

Procedure konten yang ada memanggil `checkAccess` sebelum mengembalikan data sensitif:

- `levels.getById` → sertakan flag `allowed/reason` untuk level, tiap pelajaran, latihan, ujian.
- `exercises.getByLevel` → hanya kembalikan soal latihan bila level diizinkan; selain itu
  `throw new TRPCError({ code: "FORBIDDEN", message: "Akses level diperlukan" })` atau
  bentuk error terstruktur yang disepakati frontend.
- `assessment.getQuestions` / `assessment.submit` → butuh `canAccessAssessment(levelId)`.
- `exercises.submit` → cek akses level dari `exercise.levelId` (bukan dari klien).
- `progress.completeLesson` → cek akses lesson; `completeLesson` memakai `lesson.levelId` dari DB.
- `videos`, `materials`, `extraExercises`, `otherSubjects`, `teacher` → cek per resource atau `all`.
- Endpoint upload/token/view materi → cek akses materi.

**Jangan** mengandalkan UI atau `enabled` React Query; semua harus dicek di server.

### 7.2 Transaksi & idempotensi approval

Gunakan `db.transaction(async tx => { ... })` Drizzle + `SELECT ... FOR UPDATE` (atau
`tx.select().from(orders).where(...).for("update")`). Urutan:

1. Lock order by `orderNo`.
2. Validasi role admin + status.
3. Jika `approved` → kembalikan order + enrollment yang sudah ada (`idempotent: true`).
4. Validasi ada bukti terbaru.
5. Untuk setiap item order: hitung start/expiry stacking, insert enrollment + grants.
   Unique `enrollments.orderItemId` menjadi pengaman kedua.
6. Update order, insert event.
7. Commit. Error → rollback semua.

### 7.3 Validasi file bukti (produksi)

- `multer.memoryStorage()`, `limits.fileSize = 5 * 1024 * 1024`.
- Cek magic bytes: JPEG `FF D8 FF`, PNG `89 50 4E 47`, WebP `RIFF....WEBP`, PDF `%PDF-`.
- Tolak file yang tidak cocok walaupun ekstensi/MIME benar.
- Nama object acak, simpan hanya `storageKey`; jangan pernah mengembalikan URL publik storage.
- Hapus file dari storage bila insert DB gagal (atau gunakan pola kompensasi).
- Hanya pemilik order atau admin yang dapat mengambil file.

### 7.4 Expiry & perpanjangan

- Job ringan tiap 5–15 menit: `UPDATE orders SET status='expired' WHERE status='pending_payment' AND expiresAt < NOW()`
  (sertakan event system untuk transisi). Produksi dapat memakai cron/manual scheduler.
- Status enrollment tidak perlu job; dihitung dari `startsAt`, `expiresAt`, `revokedAt`.
- Stacking: `startsAt = max(now, max(expiresAt enrollment aktif userId+productId yang sama))`.
  Hanya untuk produk yang sama; produk berbeda dengan cakupan beririsan tidak digeser.

### 7.5 Cache & invalidasi

- Access check sebaiknya membaca DB langsung atau cache per-request; bila memakai cache
  lintas request, invalidasi setelah approve, grant, revoke, dan expiry.
- Jangan menyimpan daftar grant di JWT/session jangka panjang.

### 7.6 Rate limit & audit

- Rate limit unggah bukti (mis. 10/jam/pengguna), pembuatan pesanan, dan aksi admin.
- `order_events` hanya append; jangan update/hapus. Semua aksi admin mencatat `actorId`.
- Log error tidak memuat isi file, cookie, atau token.

---

## 8. Contoh Cepat dengan cURL

Mock server harus sudah berjalan (`node server.mjs`).

```bash
# Katalog publik
curl -s http://127.0.0.1:8787/mock-api/catalog/products

# Akses Rina (sebelum beli)
curl -s -H "x-mock-user: user-1" http://127.0.0.1:8787/mock-api/access/me

# Buat pesanan Level TK1
curl -s -X POST -H "x-mock-user: user-1" -H "Content-Type: application/json" \
  -d '{"productId":3}' http://127.0.0.1:8787/mock-api/orders

# (ganti ORDER_NO dengan orderNo dari respons di atas)
curl -s -X POST -H "x-mock-user: user-1" -H "Content-Type: application/json" \
  -d '{"filename":"bukti.jpg","mimeType":"image/jpeg","size":245120,"senderName":"Rina P."}' \
  http://127.0.0.1:8787/mock-api/orders/ORDER_NO/proofs

# Antrean admin
curl -s -H "x-mock-user: admin-1" \
  "http://127.0.0.1:8787/mock-api/admin/orders?status=payment_review"

# Admin menyetujui
curl -s -X POST -H "x-mock-user: admin-1" -H "Content-Type: application/json" \
  -d '{"note":"Transfer terverifikasi"}' \
  http://127.0.0.1:8787/mock-api/admin/orders/ORDER_NO/approve

# Rina sekarang punya akses
curl -s -H "x-mock-user: user-1" http://127.0.0.1:8787/mock-api/access/me
```

Di PowerShell, gunakan `Invoke-RestMethod` atau buka explorer di browser.

---

## 9. Batasan Mock (yang Belum Diuji di Mock)

Mock sengaja sederhana; hal berikut baru dibuktikan saat implementasi produksi:

- Transaksi MySQL nyata, row lock, deadlock/retry, dan rollback.
- Penyimpanan file nyata + validasi magic bytes + streaming file.
- Transport tRPC dan middleware sesi/OAuth asli.
- Rate limiting, job expiry terjadwal, audit log produksi, monitoring.
- Konkurensi multi-proses (mock single-process, in-memory).
- Semua endpoint konten lama yang harus ditambah pemeriksaan akses (mock hanya contoh `learn/levels`).

Keputusan yang masih terbuka (pengguna lama, akses staf, cakupan level vs ujian, dll.)
tercantum di Bagian 17 PRD dan memengaruhi aturan yang akan diimplementasikan.

---

## 10. Checklist Review Kontrak

- [ ] Apakah nama prosedur `billing.*` dan bentuk input/output sudah sesuai selera tim?
- [ ] Apakah respons sukses mock `{ok,data}` / error `{ok:false,error}` mudah dipetakan ke tRPC?
- [ ] Apakah `Order`, `Enrollment`, `AccessSummary`, dan `Product` sudah memuat semua field yang dibutuhkan UI?
- [ ] Apakah aturan stacking, idempotensi approval, dan penolakan wajib alasan sudah sesuai?
- [ ] Apakah endpoint file (multipart) sudah jelas: `POST /api/billing/orders/:orderNo/proofs` dan `GET /api/billing/proofs/:proofId/content`?
- [ ] Apakah perubahan yang diperlukan pada endpoint konten lama (flag `allowed/reason`) sudah dipahami?
- [ ] Apakah ada endpoint yang kurang untuk kebutuhan admin/user di mockup mobile?
