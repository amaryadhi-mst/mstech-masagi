# Rancangan Database — Langganan & Akses Pembelajaran MSTech Masagi

**Versi:** 1.0 (rancangan) · **Tanggal:** 22 Desember 2026
**Status:** belum dijalankan ke database aktif.
**DDL lengkap:** [`rancangan-database.sql`](./rancangan-database.sql)
**PRD:** [`PRD-Langganan-MSTech-Masagi.md`](./PRD-Langganan-MSTech-Masagi.md)

---

## 1. Prinsip Rancangan

1. **Additive, bukan destruktif.** Cukup membuat 9 tabel baru. Tidak ada kolom tabel
   konten yang diubah, tidak ada data yang dihapus.
2. **Harga tidak menempel pada konten.** `levels`, `lessons`, `exercises`, `videos`,
   `teacher_materials`, dan tabel konten lain tetap seperti sekarang. Harga hidup di
   `products` + `product_grants`.
3. **Satu produk, banyak kemungkinan cakupan.** Produk bisa berisi grant `all`, satu
   `level`, satu `lesson`, satu `assessment`, atau gabungan beberapa konten (`bundle`).
4. **Snapshot untuk transaksi.** Harga, durasi, dan cakupan disalin ke pesanan
   (`order_items`) dan enrollment (`enrollment_grants`). Perubahan katalog setelah
   transaksi tidak mengubah hak pembeli lama.
5. **Akses adalah data, bukan status di memori.** Status enrollment dihitung dari
   `startsAt`, `expiresAt`, dan `revokedAt`; tidak perlu job untuk mengubah status aktif.
6. **Bukti bayar privat & dapat diaudit.** Hanya object key yang disimpan di database;
   akses file lewat endpoint terautentikasi. Riwayat bukti tidak ditimpa.
7. **Idempoten.** Satu item pesanan hanya bisa menghasilkan satu enrollment
   (`enrollments.orderItemId` unik), sehingga approval ganda aman.

---

## 2. Peta Perubahan

| Kategori | Tabel | Status |
|---|---|---|
| Katalog | `products` | **Baru** |
| Katalog | `product_grants` | **Baru** |
| Akses | `enrollments` | **Baru** |
| Akses | `enrollment_grants` | **Baru** |
| Pembayaran | `orders` | **Baru** |
| Pembayaran | `order_items` | **Baru** |
| Pembayaran | `payment_proofs` | **Baru** |
| Audit | `order_events` | **Baru** |
| Referensi | `bank_accounts` | **Baru** |
| Konten lama | `levels`, `lessons`, `exercises`, `videos`, `teacher_materials`, `extra_exercises`, `other_subject_materials`, `teacher_exercises` | Tidak diubah |
| Pengguna lama | `users` | Tidak diubah; `subscriptionType` lama tidak dipakai sebagai sumber akses |
| Progres lama | `user_progress`, `exercise_attempts`, `user_badges`, `badges` | Tidak diubah; progres tidak hilang saat akses habis |

---

## 3. ERD

```mermaid
erDiagram
    users ||--o{ orders : "membuat"
    users ||--o{ enrollments : "memiliki akses"
    users ||--o{ payment_proofs : "mengunggah"
    users ||--o{ products : "createdBy (admin)"
    users ||--o{ order_events : "actorId"
    users ||--o{ bank_accounts : "createdBy (admin)"

    products ||--|{ product_grants : "cakupan produk"
    products ||--o{ order_items : "dijual sebagai"
    products ||--o{ enrollments : "sumber produk (opsional)"

    orders ||--|{ order_items : "berisi"
    orders ||--o{ payment_proofs : "memiliki bukti"
    orders ||--o{ order_events : "riwayat status"
    orders ||--o{ enrollments : "menghasilkan (via orderItem)"

    order_items ||--o| enrollments : "satu item -> satu enrollment"
    payment_proofs ||--o{ order_events : "proofId (opsional)"

    enrollments ||--|{ enrollment_grants : "snapshot cakupan"
```

Entitas `levels`, `lessons`, `exercises`, `videos`, `teacher_materials`, dan konten lain
**tidak digambar sebagai relasi FK** karena `enrollment_grants.resourceType/resourceId`
bersifat polimorfik. Pemetaannya dijelaskan di Bagian 5.

---

## 4. Detail Tabel

Semua tabel memakai InnoDB, `utf8mb4`, nama kolom camelCase mengikuti konvensi proyek.
`INT` untuk ID dan uang rupiah bulat. `TIMESTAMP` disimpan dalam UTC.

### 4.1 `products` — katalog yang dijual

| Kolom | Tipe | Null | Keterangan |
|---|---|---|---|
| `id` | INT PK AI | tidak | ID produk |
| `code` | VARCHAR(64) | tidak | Kode unik internal, mis. `all-access-30d` |
| `name` | VARCHAR(150) | tidak | Nama yang tampil ke pengguna |
| `slug` | VARCHAR(180) | tidak | Slug unik untuk URL `/langganan/:slug` |
| `description` | TEXT | ya | Deskripsi pemasaran singkat |
| `productType` | ENUM(`single`,`bundle`,`all_access`) | tidak | Bentuk produk |
| `price` | INT | tidak | Harga rupiah; ≥ 1 untuk produk publik |
| `accessDurationDays` | INT | ya | Lama akses sejak enrollment mulai; `NULL` = permanen |
| `isActive` | BOOLEAN | tidak | Nonaktif = tidak disarankan diarsipkan; riwayat tetap |
| `isPublic` | BOOLEAN | tidak | Tampil di katalog publik atau hanya untuk admin |
| `sortOrder` | INT | tidak | Urutan tampil |
| `createdBy` | INT FK users.id | ya | Admin pembuat |
| `createdAt`, `updatedAt` | TIMESTAMP | tidak | Waktu dibuat/diubah |

**Index:** `UNIQUE(code)`, `UNIQUE(slug)`, `idx_products_catalog(isActive,isPublic,productType,sortOrder)`.

### 4.2 `product_grants` — isi/cakupan produk

| Kolom | Tipe | Null | Keterangan |
|---|---|---|---|
| `id` | INT PK AI | tidak | |
| `productId` | INT FK products.id | tidak | Produk pemilik cakupan; `ON DELETE CASCADE` |
| `resourceType` | ENUM(9 nilai) | tidak | Lihat Bagian 5 |
| `resourceId` | INT | tidak | ID resource; `0` untuk `all` |
| `createdAt` | TIMESTAMP | tidak | |

**Index:** `UNIQUE(productId, resourceType, resourceId)` mencegah grant ganda;
`idx_product_grants_lookup(resourceType, resourceId)` untuk mencari "produk apa yang menjual konten ini".

**Aturan validasi aplikasi:** produk `all_access` hanya boleh memiliki satu grant `('all', 0)`;
`single` memiliki tepat satu grant selain `all`; `bundle` minimal satu grant; resource harus
ada dan aktif saat disimpan.

### 4.3 `orders` — header pesanan

| Kolom | Tipe | Null | Keterangan |
|---|---|---|---|
| `id` | INT PK AI | tidak | |
| `orderNo` | VARCHAR(32) | tidak | Nomor untuk pengguna, mis. `MSG-261222-7K4Q9A`; unik |
| `userId` | INT FK users.id | tidak | Pembeli |
| `status` | ENUM(6 status) | tidak | Default `pending_payment` |
| `subtotal` | INT | tidak | Jumlah sebelum diskon |
| `discountTotal` | INT | tidak | Default 0; disiapkan untuk masa depan |
| `total` | INT | tidak | Jumlah yang harus ditransfer |
| `buyerNote` | VARCHAR(500) | ya | Catatan pembeli (opsional) |
| `expiresAt` | TIMESTAMP | ya | Batas waktu pembayaran bukti |
| `paymentSubmittedAt` | TIMESTAMP | ya | Waktu unggah bukti terakhir |
| `reviewedAt` | TIMESTAMP | ya | Waktu keputusan admin terakhir |
| `reviewedBy` | INT FK users.id | ya | Admin yang memutuskan |
| `rejectionReason` | VARCHAR(500) | ya | Alasan penolakan terakhir (wajib saat tolak) |
| `createdAt`, `updatedAt` | TIMESTAMP | tidak | |

**Status:** `pending_payment`, `payment_review`, `rejected`, `approved`, `cancelled`, `expired`.
**Index:**

- `UNIQUE(orderNo)`
- `idx_orders_user_created(userId, createdAt)` — daftar pesanan pengguna
- `idx_orders_status_submitted(status, paymentSubmittedAt)` — antrean verifikasi
- `idx_orders_status_expires(status, expiresAt)` — job expiry

### 4.4 `order_items` — item & snapshot produk

| Kolom | Tipe | Null | Keterangan |
|---|---|---|---|
| `id` | INT PK AI | tidak | |
| `orderId` | INT FK orders.id | tidak | `ON DELETE CASCADE` |
| `productId` | INT FK products.id | tidak | `ON DELETE RESTRICT` (produk tidak dihapus permanen) |
| `productName` | VARCHAR(150) | tidak | Snapshot nama |
| `productType` | ENUM(3) | tidak | Snapshot tipe |
| `unitPrice` | INT | tidak | Snapshot harga |
| `quantity` | INT | tidak | Default 1; MVP selalu 1 |
| `lineTotal` | INT | tidak | `unitPrice * quantity` |
| `accessDurationDays` | INT | ya | Snapshot durasi; `NULL` permanen |
| `grantSnapshot` | JSON | tidak | Salinan cakupan saat checkout; array `{resourceType, resourceId}` |
| `createdAt` | TIMESTAMP | tidak | |

**Index:** `idx_order_items_order(orderId)`, `idx_order_items_product(productId)`.

Contoh `grantSnapshot`:

```json
[
  { "resourceType": "level", "resourceId": 9 },
  { "resourceType": "level", "resourceId": 10 }
]
```

Untuk produk `all_access`, snapshot berisi `[{ "resourceType": "all", "resourceId": 0 }]`.

### 4.5 `payment_proofs` — riwayat bukti transfer

| Kolom | Tipe | Null | Keterangan |
|---|---|---|---|
| `id` | INT PK AI | tidak | Bukti terbaru = `id`/`uploadedAt` terbesar untuk order |
| `orderId` | INT FK orders.id | tidak | `ON DELETE CASCADE` |
| `uploadedBy` | INT FK users.id | tidak | Harus pemilik pesanan saat upload |
| `storageKey` | VARCHAR(500) | tidak | Object key di storage privat, bukan URL publik |
| `originalName` | VARCHAR(255) | tidak | Nama file asli untuk ditampilkan ke admin |
| `mimeType` | VARCHAR(100) | tidak | Hasil deteksi magic bytes, mis. `image/jpeg` |
| `fileSize` | INT | tidak | Byte; maks 5 MB divalidasi aplikasi |
| `checksumSha256` | CHAR(64) | ya | Opsional, untuk deteksi duplikat/audit |
| `senderName` | VARCHAR(150) | ya | Nama pengirim yang diisi pengguna |
| `note` | VARCHAR(500) | ya | Catatan pengguna |
| `uploadedAt` | TIMESTAMP | tidak | Waktu unggah |

**Index:** `idx_payment_proofs_order_time(orderId, uploadedAt)`, `idx_payment_proofs_uploader(uploadedBy)`.

### 4.6 `order_events` — audit perubahan status

| Kolom | Tipe | Null | Keterangan |
|---|---|---|---|
| `id` | INT PK AI | tidak | |
| `orderId` | INT FK orders.id | tidak | `ON DELETE CASCADE` |
| `fromStatus` | VARCHAR(32) | ya | `NULL` untuk event pembuatan |
| `toStatus` | VARCHAR(32) | tidak | Status tujuan |
| `actorRole` | ENUM(`user`,`admin`,`system`) | tidak | Siapa yang memicu |
| `actorId` | INT FK users.id | ya | `NULL` untuk system |
| `proofId` | INT FK payment_proofs.id | ya | Bukti terkait (unggah/ganti/tolak) |
| `note` | VARCHAR(500) | ya | Alasan/catatan |
| `createdAt` | TIMESTAMP | tidak | |

**Index:** `idx_order_events_order_time(orderId, createdAt)`, `idx_order_events_actor(actorId)`.
`fromStatus`/`toStatus` memakai VARCHAR agar riwayat lama tidak rusak jika status baru ditambah.

### 4.7 `enrollments` — pemberian akses pengguna

| Kolom | Tipe | Null | Keterangan |
|---|---|---|---|
| `id` | INT PK AI | tidak | |
| `userId` | INT FK users.id | tidak | Penerima akses; `ON DELETE CASCADE` |
| `productId` | INT FK products.id | ya | Asal produk (bila ada); `ON DELETE SET NULL` |
| `orderItemId` | INT FK order_items.id | ya | Unik; `NULL` untuk enrollment manual/migrasi |
| `source` | ENUM(`purchase`,`admin_grant`,`migration`,`promo`) | tidak | Asal akses |
| `grantedBy` | INT FK users.id | ya | Admin pemberi (bila ada) |
| `startsAt` | TIMESTAMP | tidak | Mulai aktif (bisa di masa depan) |
| `expiresAt` | TIMESTAMP | ya | `NULL` = permanen |
| `revokedAt` | TIMESTAMP | ya | Waktu dicabut |
| `revokedBy` | INT FK users.id | ya | Admin yang mencabut |
| `revokeReason` | VARCHAR(500) | ya | Wajib saat cabut |
| `note` | VARCHAR(500) | ya | Catatan internal / referensi migrasi |
| `createdAt`, `updatedAt` | TIMESTAMP | tidak | |

**Index:** `UNIQUE(orderItemId)`, `idx_enrollments_user_active(userId, revokedAt, startsAt, expiresAt)`,
`idx_enrollments_product(productId)`, `idx_enrollments_source(source)`.

### 4.8 `enrollment_grants` — snapshot cakupan per enrollment

| Kolom | Tipe | Null | Keterangan |
|---|---|---|---|
| `id` | INT PK AI | tidak | |
| `enrollmentId` | INT FK enrollments.id | tidak | `ON DELETE CASCADE` |
| `resourceType` | ENUM(9 nilai) | tidak | Sama dengan `product_grants` |
| `resourceId` | INT | tidak | `0` untuk `all` |
| `createdAt` | TIMESTAMP | tidak | |

**Index:** `UNIQUE(enrollmentId, resourceType, resourceId)`,
`idx_enrollment_grants_lookup(resourceType, resourceId)`.

### 4.9 `bank_accounts` — rekening tujuan transfer manual

| Kolom | Tipe | Null | Keterangan |
|---|---|---|---|
| `id` | INT PK AI | tidak | |
| `bankName` | VARCHAR(100) | tidak | mis. BCA, Mandiri |
| `accountNumber` | VARCHAR(50) | tidak | Nomor rekening |
| `accountHolder` | VARCHAR(150) | tidak | Nama pemilik rekening |
| `branch` | VARCHAR(150) | ya | Cabang (opsional) |
| `notes` | VARCHAR(255) | ya | Instruksi tambahan |
| `isActive` | BOOLEAN | tidak | Hanya yang aktif tampil ke pengguna |
| `sortOrder` | INT | tidak | Urutan tampil |
| `createdBy` | INT FK users.id | ya | Admin pembuat |
| `createdAt`, `updatedAt` | TIMESTAMP | tidak | |

**Index:** `UNIQUE(bankName, accountNumber)`, `idx_bank_accounts_active(isActive, sortOrder)`.

---

## 5. Pemetaan resourceType ke Tabel Konten

| `resourceType` | `resourceId` | Tabel sumber | Cakupan yang dibuka |
|---|---|---|---|
| `all` | `0` | — | Semua konten aktif |
| `level` | `levels.id` | `levels` | Level + semua pelajaran, latihan, ujian di level itu |
| `lesson` | `lessons.id` | `lessons` | Satu pelajaran |
| `assessment` | `levels.id` | `exercises` dengan `isAssessment=true` | Ujian level tersebut |
| `video` | `videos.id` | `videos` | Satu video |
| `material` | `teacher_materials.id` | `teacher_materials` | Satu materi guru yang approved & aktif |
| `extra_exercise` | `extra_exercises.id` | `extra_exercises` | Satu latihan tambahan |
| `other_subject` | `other_subject_materials.id` | `other_subject_materials` | Satu materi mata pelajaran lain |
| `teacher_exercise` | `teacher_exercises.id` | `teacher_exercises` | Satu paket latihan guru |

**Praktik** (`exercises.isAssessment = false`) tidak memiliki tipe grant tersendiri pada MVP;
praktik terbuka melalui grant `level` (atau `all`). Bila nanti perlu dijual per praktik,
tambahkan resourceType baru tanpa mengubah tabel yang sudah ada.

**Mengapa `assessment` memakai ID level?** Karena skema sekarang menyimpan ujian sebagai
banyak baris `exercises` dengan `levelId` dan `isAssessment=true`; belum ada tabel `exams`
terpisah. Satu level saat ini memiliki satu set ujian.

---

## 6. Algoritma Pengecekan Akses

### 6.1 Query grant aktif

```sql
SELECT DISTINCT eg.resourceType, eg.resourceId
FROM enrollments e
JOIN enrollment_grants eg ON eg.enrollmentId = e.id
WHERE e.userId = ?
  AND e.revokedAt IS NULL
  AND e.startsAt <= NOW()
  AND (e.expiresAt IS NULL OR e.expiresAt > NOW());
```

Hasilnya adalah himpunan grant aktif; aplikasi membangun `Set` berisi kunci
`"all"`, `"level:9"`, `"lesson:55"`, `"assessment:10"`, dst.

### 6.2 Aturan cocok

```text
hasAll             = set.has("all")
canAccessLevel(id) = hasAll || set.has("level:" + id)
canAccessLesson(l) = hasAll || set.has("level:" + l.levelId) || set.has("lesson:" + l.id)
canAccessPractice(levelId)   = canAccessLevel(levelId)
canAccessAssessment(levelId) = hasAll || set.has("level:" + levelId) || set.has("assessment:" + levelId)
canAccessItem(type, id)      = hasAll || set.has(type + ":" + id)
```

Untuk endpoint yang hanya membutuhkan ID (mis. `lessonId`), server harus mengambil dulu
`lesson.levelId` dari database sebelum memanggil `canAccessLesson`; jangan percaya
`levelId` kiriman klien.

**Catatan implementasi:** cache grant per pengguna hanya boleh berumur sangat pendek atau
diinvalidasi setelah approve/revoke/expiry. Query di atas dengan index
`idx_enrollments_user_active` sudah cukup cepat untuk MVP.

---

## 7. Transaksi Persetujuan Pembayaran

Pseudocode (semua dalam satu transaksi database):

```text
BEGIN
  order = SELECT * FROM orders WHERE id = :orderId FOR UPDATE
  pastikan order.userId == admin-selected buyer
  pastikan order.status == 'payment_review'
  pastikan ada payment_proofs terbaru untuk order

  UPDATE orders
    SET status='approved', reviewedAt=NOW(), reviewedBy=:adminId,
        rejectionReason=NULL, updatedAt=NOW()
    WHERE id=:orderId

  for item in SELECT * FROM order_items WHERE orderId=:orderId:
    snapshot = parse(item.grantSnapshot)
    -- startsAt: perpanjangan produk sama yang masih aktif
    maxExistingExpiry = SELECT MAX(expiresAt)
      FROM enrollments
      WHERE userId=order.userId AND productId=item.productId
        AND revokedAt IS NULL AND expiresAt IS NOT NULL AND expiresAt > NOW()
    startsAt = GREATEST(NOW(), COALESCE(maxExistingExpiry, NOW()))
    expiresAt = item.accessDurationDays IS NULL
                  ? NULL
                  : DATE_ADD(startsAt, INTERVAL item.accessDurationDays DAY)

    INSERT enrollment (userId, productId=item.productId, orderItemId=item.id,
                       source='purchase', startsAt, expiresAt)
      -- UNIQUE(orderItemId) menjamin idempoten
    enrollmentId = LAST_INSERT_ID()
    INSERT enrollment_grants (enrollmentId, resourceType, resourceId)
      SELECT enrollmentId, resourceType, resourceId FROM snapshot

  INSERT order_events (orderId, fromStatus='payment_review', toStatus='approved',
                       actorRole='admin', actorId=:adminId)
COMMIT
```

**Catatan:**

- `SELECT ... FOR UPDATE` mengunci baris order; dua admin/klik ganda akan diproses
  berurutan, dan yang kedua melihat status sudah `approved` → ditolak/dianggap sukses tanpa efek baru.
- `UNIQUE(orderItemId)` adalah lapisan pengaman kedua terhadap enrollment ganda.
- Jika pembelian produk permanen sudah dimiliki, UI/endpoint membuat pesanan harus
  menolak lebih dulu ("Akses permanen sudah aktif"). Kalaupun approval dipaksa,
  kebijakan idempoten dapat melewati pembuatan enrollment baru; keputusan bisnis dicatat.
- Event penolakan: `UPDATE orders SET status='rejected', rejectionReason=:alasan, reviewedAt, reviewedBy`,
  lalu `INSERT order_events` dengan `proofId` terbaru. Enrollment tidak dibuat.

---

## 8. Enrollment Manual Admin

```text
BEGIN
  pastikan requester.role == 'admin'
  pastikan target user ada
  jika input produk:
     snapshot = SELECT resourceType, resourceId FROM product_grants WHERE productId=:id
     durasi = input.durationDays ?? product.accessDurationDays
  jika input konten langsung:
     validasi (resourceType,resourceId) ada & bukan 'all'
     snapshot = [{resourceType, resourceId}]
     durasi = input.durationDays (boleh NULL = permanen)
  startsAt = input.startsAt ?? NOW()
  expiresAt = durasi IS NULL ? NULL : DATE_ADD(startsAt, INTERVAL durasi DAY)
  INSERT enrollments (userId, productId, source='admin_grant',
                      grantedBy=:adminId, startsAt, expiresAt, note)
  INSERT enrollment_grants dari snapshot
COMMIT
```

Pencabutan:

```sql
UPDATE enrollments
SET revokedAt = NOW(), revokedBy = :adminId, revokeReason = :alasan, updatedAt = NOW()
WHERE id = :enrollmentId AND revokedAt IS NULL;
```

Tidak ada perubahan pada `user_progress`, `exercise_attempts`, atau `user_badges`.

---

## 9. Strategi Index & Query Penting

| Kebutuhan | Query utama | Index pendukung |
|---|---|---|
| Katalog publik | `products WHERE isActive=1 AND isPublic=1 ORDER BY productType, sortOrder` | `idx_products_catalog` |
| Cari produk dari konten | `product_grants WHERE resourceType=? AND resourceId=?` | `idx_product_grants_lookup` |
| Grant aktif user | join `enrollments` + `enrollment_grants` | `idx_enrollments_user_active`, PK/FK enrollment_grants |
| Baris enrollment user | `enrollments WHERE userId=? ORDER BY createdAt DESC` | prefix `idx_enrollments_user_active` |
| Antrean verifikasi | `orders WHERE status='payment_review' ORDER BY paymentSubmittedAt ASC` | `idx_orders_status_submitted` |
| Daftar order user | `orders WHERE userId=? ORDER BY createdAt DESC` | `idx_orders_user_created` |
| Expiry job | `orders WHERE status='pending_payment' AND expiresAt < NOW()` | `idx_orders_status_expires` |
| Bukti terbaru | `payment_proofs WHERE orderId=? ORDER BY uploadedAt DESC, id DESC LIMIT 1` | `idx_payment_proofs_order_time` |
| Riwayat order | `order_events WHERE orderId=? ORDER BY createdAt ASC` | `idx_order_events_order_time` |

Tidak perlu foreign key dari `enrollment_grants`/`product_grants` ke tabel konten karena
resourceId polimorfik. Integritas resource harus dijaga di service layer saat menyimpan
produk/enrollment, dan konten tidak boleh dihapus permanen (cukup `isActive=false`).

---

## 10. Migrasi & Rollout Database

1. **Backup penuh** database produksi (dan uji restore).
2. Jalankan [`rancangan-database.sql`](./rancangan-database.sql) di staging terlebih dahulu.
   Semua perintah `CREATE TABLE IF NOT EXISTS` dan tidak menyentuh tabel lama.
3. Verifikasi hasil: 9 tabel baru ada, foreign key valid, charset `utf8mb4`.
4. Deploy backend fase 1 (katalog, enrollment manual, pelanggan) dengan feature flag
   penegakan akses **OFF**. UI belajar belum dikunci.
5. Admin mengisi rekening, produk, harga, dan menjalankan kebijakan pengguna lama.
6. Uji end-to-end pembayaran manual di staging dengan file dummy.
7. Aktifkan feature flag penegakan akses (`BILLING_ENFORCEMENT=on`); pantau error akses.

**Rollback fase awal:** matikan feature flag → konten kembali terbuka untuk semua user
login. Tabel dan data baru tidak perlu dihapus. Jangan menjalankan `DROP TABLE` di produksi
kecuali benar-benar yakin data pesanan/enrollment boleh hilang.

**Catatan Drizzle:** implementasi nanti akan menambahkan definisi tabel baru ke
`drizzle/schema.ts` dan membuat migrasi lewat `drizzle-kit generate`; file SQL di folder
ini adalah rancangan untuk direview, bukan file migrasi yang sudah diterapkan. File migrasi
resmi sebaiknya diberi nomor lanjutan setelah setujui rancangan.

---

## 11. Backfill Pengguna Lama (opsional, sesuai keputusan)

Jika memilih opsi "grandfather" atau "masa transisi":

```sql
-- Contoh: semua user yang sudah ada sebelum tanggal aktivasi mendapat
-- akses all-access selama 30 hari sejak aktivasi (source = migration).
INSERT INTO enrollments (userId, source, startsAt, expiresAt, note)
SELECT id, 'migration', :activatedAt, DATE_ADD(:activatedAt, INTERVAL 30 DAY),
       'Masa transisi peluncuran langganan'
FROM users
WHERE createdAt < :activatedAt;
-- Lalu untuk setiap enrollment migration:
INSERT INTO enrollment_grants (enrollmentId, resourceType, resourceId)
SELECT id, 'all', 0 FROM enrollments WHERE source='migration';
```

Jika memilih permanen, gunakan `expiresAt = NULL`. Jangan menjalankan backfill sebelum
keputusan pemilik produk final.

---

## 12. Checklist Review Database

- [ ] Apakah 9 tabel baru sudah sesuai kebutuhan PRD?
- [ ] Apakah `resourceType` sudah mencakup semua konten yang mungkin dijual?
- [ ] Apakah kebijakan snapshot (harga, durasi, cakupan) sudah disetujui?
- [ ] Apakah stacking produk sama (perpanjangan) sudah sesuai keinginan?
- [ ] Apakah `orderItemId UNIQUE` dan transaksi approval sudah dipahami?
- [ ] Apakah kebijakan pengguna lama sudah dipilih (Bagian 11)?
- [ ] Apakah nama FK/index perlu disesuaikan dengan konvensi Drizzle proyek?
- [ ] Apakah perlu kolom tambahan untuk kebutuhan laporan/keuangan?
