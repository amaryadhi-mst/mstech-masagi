# Paket Rancangan — Langganan & Akses Belajar MSTech Masagi

Tanggal: **22 Desember 2026** · Status: **backend tahap 1 sudah diimplementasikan di repo `mstech-masagi`; frontend belum dihubungkan; migrasi database belum dijalankan ke database aktif.**

## Isi paket

| Dokumen | Isi | Kapan dibaca |
|---|---|---|
| [IMPLEMENTASI-BACKEND.md](./IMPLEMENTASI-BACKEND.md) | **Dokumen implementasi nyata**: endpoint tRPC/REST yang sudah dibuat, aturan akses, migrasi, hasil test | Pertama — untuk melihat apa yang sudah jadi |
| [PRD-Langganan-MSTech-Masagi.md](./PRD-Langganan-MSTech-Masagi.md) | Kebutuhan produk lengkap: tujuan, peran, perjalanan pengguna, 40+ kebutuhan fungsional, state machine, aturan bisnis, metrik, risiko, rencana rilis, pertanyaan terbuka | Pertama — untuk menyetujui arah produk |
| [RANCANGAN-DATABASE.md](./RANCANGAN-DATABASE.md) | ERD, penjelasan 9 tabel baru, algoritma cek akses, transaksi approval, strategi index, migrasi | Setelah arah produk disetujui |
| [rancangan-database.sql](./rancangan-database.sql) | DDL MySQL siap direview (belum dijalankan) | Bersama dokumen rancangan database |
| [mockup-mobile.html](./mockup-mobile.html) | Mockup interaktif 11 layar (7 pengguna + 4 admin) dalam bingkai ponsel | Saat menilai alur & interaksi |
| [mockup-user.png](./mockup-user.png) | Lembar kontak 7 layar pengguna | Pratinjau cepat |
| [mockup-admin.png](./mockup-admin.png) | Lembar kontak 4 layar admin | Pratinjau cepat |
| [backend-mockup/README.md](./backend-mockup/README.md) | Backend mockup yang bisa dijalankan: server stateful + explorer interaktif | Setelah membaca PRD & database |
| [backend-mockup/API-CONTRACT.md](./backend-mockup/API-CONTRACT.md) | Kontrak endpoint, bentuk data, error, dan pemetaan ke tRPC/REST produksi | Saat menyetujui bentuk backend |
| [backend-mockup/explorer-flow.png](./backend-mockup/explorer-flow.png) | Tangkapan layar explorer setelah alur pembelian | Pratinjau cepat backend |

## Ringkasan keputusan yang diusulkan

- **Produk terpisah dari konten.** Admin membuat produk (single, bundle, all-access) dengan harga, durasi, dan cakupan; harga tidak ditempel di tabel level/pelajaran/ujian.
- **Sembilan tabel baru.** `products`, `product_grants`, `enrollments`, `enrollment_grants`, `orders`, `order_items`, `payment_proofs`, `order_events`, `bank_accounts`. Tidak ada tabel lama yang diubah.
- **Pembayaran manual.** Pengguna membuat pesanan → mentransfer ke rekening aktif → mengunggah bukti privat → admin menyetujui/menolak dengan alasan. Tidak ada payment gateway.
- **Enrollment manual admin.** Admin dapat memberi akses produk atau konten tertentu, dengan tanggal mulai, durasi/permanen, catatan, dan bisa mencabut akses tanpa menghapus progres.
- **Akses ditegakkan di server.** Grant `level` membuka pelajaran + latihan + ujian level itu; grant `lesson`/`assessment` membuka item terkait saja.
- **Snapshot transaksi.** Harga, durasi, dan cakupan disalin ke pesanan & enrollment, sehingga perubahan katalog tidak mengubah hak pembeli lama.
- **Mobile-first.** Status akses di atas, CTA lengket di bawah, bottom sheet produk, pembayaran + unggah bukti dalam satu layar, status & alasan penolakan jelas.

## Status implementasi backend

Sudah ada di kode produksi `server/billing/` dan `drizzle/billingSchema.ts`:

- katalog & harga produk (`billing.catalog.*`, `billing.admin.products.*`);
- enrollment manual admin (`billing.admin.enrollments.*`);
- pesanan transfer manual + verifikasi (`billing.orders.*`, `billing.admin.orders.*`);
- unggah bukti privat `POST /api/billing/orders/:orderNo/proofs` dan akses bukti `GET /api/billing/proofs/:proofId/content`;
- penegakan akses pada level/pelajaran/latihan/ujian/video/materi;
- dua migrasi aditif `drizzle/0002_billing.sql` dan `drizzle/0003_billing_indexes.sql`.

Default yang dipakai implementasi: staf (admin/guru/manajer) bypass; grant level termasuk ujian;
batas bayar 24 jam; bukti maks 5 MB (JPEG/PNG/WebP/PDF); akses permanen boleh; perpanjangan
produk sama ditumpuk; **konten gratis sampai ada produk aktif & publik yang menjualnya**.
Detail lengkap dan langkah migrasi ada di [IMPLEMENTASI-BACKEND.md](./IMPLEMENTASI-BACKEND.md).

Backend sudah diverifikasi dengan type-check, **58 test lulus**, dan build produksi.
Yang **belum**: halaman/frontend billing, penerapan migrasi ke database aktif, dan deploy/publish.

## Cara membuka mockup

1. Buka `mockup-mobile.html` dengan browser (klik dua kali).
2. Gunakan tombol tab di bagian atas untuk berpindah layar **U1–U7 (Pengguna)** dan **A1–A4 (Admin)**.
3. Panel kiri menampilkan catatan desain untuk layar yang dipilih.
4. Tombol **Tampilkan semua layar** menampilkan seluruh mockup dalam satu lembar.

Alternatif untuk melihat cepat: buka `mockup-user.png` dan `mockup-admin.png`.

## Mencoba backend mockup

```powershell
cd C:\Masagi\docs\langganan\backend-mockup
node server.mjs
```

Lalu buka **http://127.0.0.1:8787** untuk melihat explorer dan menjalankan skenario
pembelian atau enrollment manual. Uji otomatis: `node test-flow.mjs` (27 skenario).
Detail ada di [backend-mockup/README.md](./backend-mockup/README.md).

> Semua harga, nomor rekening, nama orang, nomor pesanan, dan tanggal di mockup adalah **contoh**.

## Keputusan yang perlu dikonfirmasi sebelum go-live

1. Pengguna lama: diberi akses permanen, masa transisi (mis. 30 hari), atau langsung berbayar?
2. Apakah guru/manajer sekolah otomatis bisa membuka semua konten tanpa enrollment?
3. Apakah produk `level` otomatis termasuk ujian level?
4. Batas waktu pembayaran: 24 jam? Ukuran bukti maks 5 MB?
5. Boleh menjual akses permanen selain berdurasi? Apakah perpanjangan produk sama ditumpuk?
6. Apakah perlu notifikasi email/WhatsApp atau cukup status di halaman pesanan?
7. Apakah pengguna lama harus diberi enrollment migrasi sebelum produk all-access diaktifkan?

Detail masing-masing ada di Bagian 17 PRD.

## Status perubahan

Folder ini berisi dokumen rancangan, mockup, dan dokumentasi backend yang sudah diimplementasikan di `server/billing/` serta `drizzle/`. Frontend belum diubah dan database aktif belum dimigrasikan. Status commit/push dijelaskan di pesan akhir pekerjaan.
