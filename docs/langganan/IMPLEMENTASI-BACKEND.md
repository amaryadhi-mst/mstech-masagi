# Implementasi Backend — Langganan, Enrollment & Verifikasi Transfer

**Repo:** `amaryadhi-mst/mstech-masagi` (workspace lokal `C:\Masagi`)
**Tanggal:** 22 Desember 2026
**Status:** Backend tahap 1 sudah diimplementasikan dan diuji; **frontend belum dihubungkan**; migrasi database belum dijalankan ke database aktif.

Dokumen ini menjelaskan apa yang benar-benar sudah ada di kode produksi repo `mstech-masagi`.
Rancangan awal tetap ada di [PRD](./PRD-Langganan-MSTech-Masagi.md),
[Rancangan Database](./RANCANGAN-DATABASE.md), dan [Backend Mockup](./backend-mockup/README.md).

---

## 1. Ringkasan yang Sudah Dibuat

1. **Katalog produk & harga** — admin dapat membuat/mengubah produk:
   `single`, `bundle`, atau `all_access`; harga IDR; durasi hari atau permanen;
   cakupan level/pelajaran/ujian/video/materi/latihan tambahan/mapel lain/latihan guru.
2. **Enrollment manual admin** — memberi akses dari produk atau satu konten langsung,
   tanggal mulai, durasi/permanen, catatan, perpanjangan dari masa aktif, dan pencabutan wajib alasan.
3. **Pesanan & pembayaran transfer manual** — pengguna membuat pesanan, mendapat nomor pesanan
   dan total dari server, lalu mengunggah bukti via REST multipart.
4. **Verifikasi admin** — antrean `payment_review` terurut terlama, detail bukti privat,
   setujui/tolak dengan alasan. Approval membuat enrollment otomatis dan idempoten.
5. **Penegakan akses di server** — endpoint konten lama memeriksa `billing.checkAccess/checkMany`.
   Konten berbayar terkunci bagi yang tidak berhak; guru/admin/manajer mendapat bypass.
6. **Bukti bayar privat** — divalidasi dari magic bytes, maksimal 5 MB, hanya bisa diakses
   pemilik pesanan atau admin lewat endpoint terautentikasi.

---

## 2. File Implementasi

| File | Isi |
|---|---|
| `drizzle/billingSchema.ts` | Definisi Drizzle 9 tabel billing + tipe/constant resource |
| `drizzle/0002_billing.sql` | Migrasi pembuatan tabel billing (additive) |
| `drizzle/0003_billing_indexes.sql` | Migrasi index untuk akses, antrean, expiry, katalog |
| `server/billing/constants.ts` | Batas: 24 jam pembayaran, 5 MB bukti, 3650 hari, MIME yang diizinkan |
| `server/billing/repository.ts` | Interface `BillingRepository` + adapter Drizzle |
| `server/billing/memoryRepository.ts` | Repository in-memory untuk test (bukan produksi) |
| `server/billing/service.ts` | Seluruh aturan bisnis billing, akses, order, verifikasi, enrollment |
| `server/billing/router.ts` | Router tRPC `billing.*` |
| `server/billing/index.ts` | `getBillingService()` / `getBillingServiceOrNull()` |
| `server/billing/content.ts` | Cek keberadaan resource konten, lesson→level, ringkasan pengguna |
| `server/billing/proofFile.ts` | Deteksi MIME bukti dari magic bytes + ekstensi aman |
| `server/billing/*.test.ts` | 20 test regresi billing/akses/validasi file |
| `server/routers.ts` | Mount `billing: billingRouter` + penegakan akses pada endpoint konten |
| `server/_core/index.ts` | REST upload/unduh bukti + cek akses file materi |
| `server/db.ts` | Helper `getExerciseById` untuk cek akses sebelum submit latihan |

---

## 3. Endpoint tRPC yang Tersedia

Semua nama di bawah berada di bawah `appRouter.billing`.

### Publik

| Prosedur | Input | Output |
|---|---|---|
| `billing.catalog.list` | `{ q?, productType? }` opsional | `{ products: Product[] }` — hanya aktif & publik |
| `billing.catalog.getBySlug` | `{ slug }` | `{ product }` |
| `billing.bankAccounts.listActive` | — | `{ accounts: BankAccount[] }` — hanya rekening aktif |

### Pengguna login (`protectedProcedure`)

| Prosedur | Input | Output |
|---|---|---|
| `billing.access.me` | — | `{ userId, staffBypass, activeEnrollments, effectiveGrants }` |
| `billing.access.check` | `{ resourceType, resourceId }` | `{ resourceType, resourceId, allowed, gated, reason }` |
| `billing.orders.create` | `{ productId, note? }` | `{ order, resumed }` |
| `billing.orders.myList` | `{ status? }` opsional | `{ orders }` |
| `billing.orders.get` | `{ orderNo }` | `{ order }` |
| `billing.orders.cancel` | `{ orderNo, note? }` | `{ order }` |

`reason` akses: `staff_bypass`, `free`, `all_access`, `level_grant`, `direct_grant`, `access_required`.
`gated=false` artinya belum ada produk aktif/publik yang menjual resource tersebut, sehingga gratis.

### Admin (`adminProcedure`, role `admin`)

| Prosedur | Input | Output |
|---|---|---|
| `billing.admin.products.list` | — | `{ products }` termasuk nonaktif |
| `billing.admin.products.create` | `BillingProductInput` | `{ product }` |
| `billing.admin.products.update` | `{ id, ...field opsional, grants? }` | `{ product }` |
| `billing.admin.orders.list` | `{ status?, q? }` opsional; status `payment_review` terurut terlama | `{ orders }` + `buyer` |
| `billing.admin.orders.get` | `{ orderNo }` | `{ order }` |
| `billing.admin.orders.approve` | `{ orderNo, note? }` | `{ order, enrollments, idempotent }` |
| `billing.admin.orders.reject` | `{ orderNo, reason }` (wajib) | `{ order }` |
| `billing.admin.enrollments.listByUser` | `{ userId }` | `{ user, enrollments }` |
| `billing.admin.enrollments.grant` | `{ userId, productId? , resource?, startsAt?, durationDays?, extendFromCurrent?, note? }` | `{ enrollment }` |
| `billing.admin.enrollments.revoke` | `{ enrollmentId, reason }` | `{ enrollment, idempotent }` |
| `billing.admin.bankAccounts.list` | — | `{ accounts }` termasuk nonaktif |
| `billing.admin.bankAccounts.create` | `{ bankName, accountNumber, accountHolder, branch?, notes?, isActive?, sortOrder? }` | `{ account }` |
| `billing.admin.bankAccounts.update` | `{ id, ...field opsional }` | `{ account }` |

### REST file (cookie sesi yang sama)

| Method & path | Isi |
|---|---|
| `POST /api/billing/orders/:orderNo/proofs` | `multipart/form-data`: field `file` wajib; `senderName`, `note` opsional. Hanya pemilik pesanan. Respons `201 { ok:true, data:{ order, proof } }`. |
| `GET /api/billing/proofs/:proofId/content` | Stream bukti privat. Hanya pemilik pesanan atau admin. Bukan URL publik. |

Error REST: `{ ok:false, error:{ code, message } }` dengan HTTP 400/401/403/404/409/500.

---

## 4. Aturan Bisnis yang Diimplementasikan

### 4.1 Katalog & produk

- Harga bilangan bulat rupiah ≥ 1 (produk publik).
- `accessDurationDays`: bilangan bulat 1–3650 hari atau `null` (permanen).
- `single` = tepat 1 grant non-`all`; `bundle` = ≥ 1 grant non-`all` tanpa duplikat;
  `all_access` = tepat `[{resourceType:"all", resourceId:0}]`.
- Resource harus ada di database (level/lesson/ujian divalidasi).
- `code`/`slug` unik; bila tidak diisi, server membuat dari nama + akhiran acak.
- Produk nonaktif/non-publik tidak tampil di katalog; order lama tetap dapat direview.

### 4.2 Akses konten — kebijakan “gratis sampai dijual”

> Berbeda dari kode mock yang menganggap semua konten terkunci bila ada produk,
> implementasi produksi memakai aturan **belum ada produk aktif & publik yang mencakup resource = gratis**.
> Ini menjaga aplikasi lama tetap dapat diakses sebelum admin benar-benar membuat produk.

- Produk aktif & publik yang mencakup sebuah resource → resource menjadi **gated**.
- Jika gated, hanya enrollment aktif atau staff bypass yang boleh mengakses.
- `level` grant mencakup semua pelajaran, latihan, dan ujian level tersebut.
- `lesson` grant hanya membuka pelajaran itu.
- `assessment` grant (resourceId = levelId) hanya membuka ujian level tersebut.
- `all` grant mencakup semua resource.
- Enrollment aktif: `revokedAt IS NULL`, `startsAt <= now`, `expiresAt IS NULL atau > now`.
- Staff bypass: `admin`, `teacher`, `school_manager`.
- Progres, attempt, nilai, dan badge tidak dihapus saat akses habis/dicabut.

Penegakan pada endpoint konten lama:

- `levels.list` menambah field `access` per level.
- `levels.getById` menambah `access` level dan tiap pelajaran; pelajaran terkunci
  memiliki `locked: true`, `access.allowed=false`, dan `content: null`.
- `exercises.getByLevel` mewajibkan akses level (latihan) atau assessment (ujian).
- `exercises.submit` memeriksa level dari soal di DB (bukan dari klien).
- `assessment.getQuestions` / `assessment.submit` memeriksa akses ujian level.
- `progress.completeLesson` memeriksa akses pelajaran.
- `videos.list`, `extraExercises.list`, `otherSubjects.list`, `materials.getAll`
  menyaring resource yang tidak boleh diakses pengguna saat ini.
- `materials.getViewToken` memeriksa akses materi; `/api/material/view/:id` dan
  `/api/material/token-view` juga memeriksa akses (defense in depth).

### 4.3 Pesanan

- Total dihitung server dari harga produk saat itu; item menyimpan snapshot
  `unitPrice`, `accessDurationDays`, `grantSnapshot`.
- Pesanan berstatus awal `pending_payment`, `expiresAt = now + 24 jam`.
- Permintaan kedua untuk produk yang sama selama masih `pending_payment` dan belum kedaluwarsa
  mengembalikan pesanan yang sama dengan `resumed: true` (tidak duplikat).
- Produk dengan akses permanen yang masih dimiliki tidak bisa dibeli lagi (409).
- Pesanan `pending_payment` yang melewati `expiresAt` ditandai `expired` secara lazy
  saat operasi order dijalankan (list/create/proof/verifikasi). Belum ada cron terpisah.
- Pengguna dapat membatalkan `pending_payment`; admin dapat membatalkan
  `pending_payment`, `payment_review`, atau `rejected`.

### 4.4 Bukti bayar

- REST multipart; ukuran maks 5 MB; format JPEG/PNG/WebP/PDF.
- Tipe dideteksi dari magic bytes (`detectProofMimeType`), bukan dari MIME/ekstensi klien.
- Disimpan di storage privat; DB hanya menyimpan `storageKey` (tidak diekspos ke klien).
- `submitProof` memvalidasi pemilik, status, tipe, ukuran, nama file.
- Bukti lama tidak dihapus saat ganti/unggah ulang.
- Status berubah ke `payment_review`, `paymentSubmittedAt` diisi, event tercatat.
- `GET /api/billing/proofs/:id/content` hanya pemilik pesanan atau admin.

### 4.5 Verifikasi admin

- Antrean `payment_review` diurutkan `paymentSubmittedAt` paling lama.
- Tolak wajib alasan (trim 1–500 karakter).
- Approve berjalan dalam transaksi + row lock order:
  - jika sudah `approved`, mengembalikan data yang sama dengan `idempotent: true`;
  - jika status bukan `payment_review`, 409 `CONFLICT`;
  - tiap item order disalin menjadi `enrollments` (`source='purchase'`) + `enrollment_grants`;
  - `enrollments.orderItemId` unik menjadi pengaman kedua;
  - event `approved` dicatat dengan `reviewedBy` dan waktu.
- **Stacking**: jika pengguna masih punya enrollment aktif untuk produk yang sama,
  enrollment baru dimulai dari `expiresAt` terjauh produk itu, lalu ditambah durasi item.
- Produk permanen tidak menghasilkan enrollment ganda bila sudah ada.

### 4.6 Enrollment manual

- Hanya admin.
- Pilih tepat satu: `productId` atau `resource` langsung.
- Untuk produk: durasi default mengikuti produk; `durationDays` bisa ditimpa; `null` permanen.
- Untuk resource langsung: `durationDays` wajib dikirim (boleh `null`); `resourceType='all'` tidak diizinkan.
- `startsAt` boleh di masa depan → status `scheduled`.
- `extendFromCurrent` (untuk produk): jika ada enrollment aktif produk sama, mulai setelah expiry terjauh;
  jika sudah permanen → 409.
- Enrollment baru: `source='admin_grant'`, `grantedBy=admin.id`, tanpa order/bukti.
- Revoke wajib alasan; idempoten bila sudah dicabut; baris enrollment tidak dihapus.

### 4.7 Rekening bank

- Admin CRUD; publik hanya menerima rekening `isActive=true` urut `sortOrder`.
- Unik per kombinasi `bankName + accountNumber`.

---

## 5. Database & Migrasi

**Belum dijalankan ke database aktif.** File migrasi yang dibuat oleh Drizzle Kit:

- `drizzle/0002_billing.sql` — 9 tabel baru: `products`, `product_grants`, `bank_accounts`,
  `orders`, `order_items`, `payment_proofs`, `order_events`, `enrollments`, `enrollment_grants`,
  beserta foreign key.
- `drizzle/0003_billing_indexes.sql` — 16 index tambahan (katalog, antrean verifikasi,
  lookup grant, enrollment per pengguna, expiry).

Semua perubahan aditif; tidak mengubah tabel konten lama (`levels`, `lessons`, `exercises`,
`videos`, `teacher_materials`, `extra_exercises`, `other_subject_materials`, `teacher_exercises`)
maupun tabel progres/badge.

Langkah menerapkan (lakukan backup dulu dan uji di staging):

```powershell
$env:DATABASE_URL = "mysql://USER:PASSWORD@HOST:3306/NAMA_DB"
pnpm exec drizzle-kit migrate
```

Atau jalankan SQL `drizzle/0002_billing.sql` lalu `drizzle/0003_billing_indexes.sql` lewat
klien MySQL yang biasa digunakan. **Jangan** menjalankan `db:push` di produksi.

### Catatan rollback

Sebelum aplikasi memakai tabel baru, rollback cukup dengan tidak menjalankan migrasi.
Setelah ada data, jangan `DROP TABLE` tanpa backup. Untuk menonaktifkan gating tanpa
menghapus data: nonaktifkan produk (`isActive=false`) sehingga konten kembali gratis,
atau jangan panggil endpoint billing dari frontend.

---

## 6. Verifikasi yang Sudah Dilakukan

| Pemeriksaan | Hasil |
|---|---|
| `tsc --noEmit --incremental false` | Lulus |
| `pnpm test` | **58 test lulus** (9 file; 20 test billing baru) |
| `pnpm build` | Berhasil (`vite build` + `esbuild server`) |
| `drizzle-kit generate` | Menghasilkan `0002_billing.sql` + `0003_billing_indexes.sql` |

Test billing mencakup:

- katalog publik, filter, harga/durasi, validasi produk & resource, otorisasi admin;
- gating level/lesson/assessment, bypass staf, enrollment manual, revoke, jadwal;
- alur order lengkap: snapshot harga, resume pending, expiry, cancel, reject, reupload, approve idempoten;
- validasi bukti (MIME/ukuran), isolasi akses bukti, stacking, lifetime, rekening bank;
- router tRPC (auth, Zod strict menolak field spoof, alur endpoint);
- penegakan pada `levels.getById`, `exercises.getByLevel`, `assessment.getQuestions`;
- deteksi magic bytes file.

**Belum diuji:** koneksi MySQL nyata untuk migrasi, upload storage nyata, dan UI browser —
karena sesi ini tidak memiliki `DATABASE_URL`/kredensial storage produksi.

---

## 7. Yang Belum Dikerjakan (Frontend & Operasional)

Backend siap dipakai, tetapi pengalaman pengguna belum tersambung:

- Halaman/admin UI untuk produk & harga, verifikasi pembayaran, dan enrollment manual
  (komponen frontend lama belum memanggil `billing.*`; `Admin` existing masih untuk data lama).
- Halaman pelanggan: katalog produk, detail/checkout, instruksi transfer, upload bukti,
  riwayat pesanan, status penolakan & unggah ulang.
- Penyesuaian halaman belajar (`LevelDetail`) untuk menampilkan `access/locked` dan CTA beli.
- Form upload bukti di frontend (endpoint REST sudah ada).
- Cron/worker expiry terpisah (saat ini lazy saat operasi order).
- Admin `users.search` khusus billing (bisa memakai daftar pengguna yang sudah ada dulu).
- Rate limiting unggah bukti dan monitoring produksi.

**Penting:** aplikasi live di `masagi.menarasains.com` belum otomatis mendapat kode ini.
Perlu commit/push, migrasi DB, build & publish/deploy ke hosting, lalu pengujian end-to-end.
