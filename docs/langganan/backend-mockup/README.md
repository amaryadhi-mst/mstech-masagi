# Backend Mockup — Langganan & Akses MSTech Masagi

Mock backend **stateful yang bisa dijalankan** untuk memperjelas rancangan sebelum coding
fitur langganan. Semua data disimpan di memori; tidak ada database, tidak ada dependensi
eksternal, dan tidak mengubah aplikasi produksi.

![Explorer backend mockup setelah alur pembelian Rina](<./explorer-flow.png>)

## File

| File | Isi |
|---|---|
| [`server.mjs`](./server.mjs) | Mock server HTTP + state in-memory + seluruh aturan bisnis |
| [`explorer.html`](./explorer.html) | Halaman explorer interaktif (request builder, skenario cepat, response JSON) |
| [`test-flow.mjs`](./test-flow.mjs) | Uji end-to-end 27 skenario tanpa dependensi |
| [`API-CONTRACT.md`](./API-CONTRACT.md) | Kontrak API lengkap: endpoint, input/output, error, pemetaan ke tRPC/REST produksi |
| [`explorer-flow.png`](./explorer-flow.png) | Tangkapan layar explorer setelah skenario pembelian |
| [`package.json`](./package.json) | Script `npm start` / `npm test` (opsional) |

## Menjalankan

Butuh **Node.js 20+**. Tidak perlu `npm install`.

```powershell
cd C:\Masagi\docs\langganan\backend-mockup
node server.mjs
```

Buka **http://127.0.0.1:8787** di browser. Port dapat diganti:

```powershell
$env:PORT=8788; node server.mjs
```

Menjalankan uji otomatis (server dimulai di port acak, lalu dimatikan):

```powershell
node test-flow.mjs
```

Atau lewat npm:

```powershell
npm start
npm test
```

## Cara memakai Explorer

1. **Aktor / sesi** di kanan atas mengganti identitas simulasi:
   `Tamu`, `Rina Putri (user-1)`, `Budi Santoso (user-2)`, `Siti Aminah (user-3)`,
   `Admin MSTech (admin-1)`, `Guru MSTech (teacher-1)`, `Manajer Sekolah (manager-1)`.
   Pilihan ini dikirim sebagai header `x-mock-user` (pengganti cookie sesi di produksi).
2. Klik **▶ Alur pembelian Rina** untuk menjalankan otomatis:
   reset → Rina buat pesanan Level TK1 → unggah bukti → admin setujui → Rina cek akses →
   halaman TK1 terbuka. Response tiap langkah dapat diklik di log.
3. Klik **▶ Alur enrollment manual** untuk melihat:
   admin cari pengguna → beri akses Pelajaran 103 permanen → Rina cek (hanya Pelajaran 103
   terbuka) → admin cabut → akses kembali terkunci.
4. **Daftar endpoint** di kiri: pilih endpoint untuk mengisi request builder dan menekan
   **Kirim request**. Path/query/body bisa diubah; hasil JSON tampil di panel Response.
5. **↺ Reset data** mengembalikan semua state ke kondisi awal (sama dengan restart server).

> URL dengan query `?flow=purchase` atau `?flow=manual` menjalankan skenario otomatis saat
> halaman dimuat. Ini dipakai untuk tangkapan layar dan demo.

## Aktor & data awal

| Kunci | Pengguna | Kondisi awal |
|---|---|---|
| `guest` | Tamu | Katalog boleh dilihat; semua endpoint login ditolak |
| `user-1` | Rina Putri | Tanpa akses aktif; punya 1 pesanan lama ditolak (nominal salah) |
| `user-2` | Budi Santoso | Punya enrollment permanen Level TK1 + 1 pesanan All-Access 90 hari menunggu verifikasi |
| `user-3` | Siti Aminah | Punya 1 pesanan Ujian Level TK2 menunggu verifikasi |
| `admin-1` | Admin MSTech | Bisa verifikasi, atur produk/harga, beri/cabut enrollment, kelola rekening |
| `teacher-1` | Guru MSTech | Bypass akses konten; **bukan admin pembayaran** |
| `manager-1` | Manajer Sekolah | Bypass akses konten; **bukan admin pembayaran** |

Data produk, rekening, harga, nama, dan nomor pesanan adalah **contoh**.

## Yang sudah disimulasikan

- Katalog publik (hanya produk aktif & publik) dan validasi produk admin
  (`single`, `bundle`, `all_access`, harga, durasi, cakupan).
- Access resolver: `all` / `level` / `lesson` / `assessment` / `video` / `material` /
  `extra_exercise` / `other_subject` / `teacher_exercise`; `staff_bypass` untuk staf.
- Aturan `level` membuka pelajaran + latihan + ujian level; grant `lesson` hanya membuka
  pelajaran itu; grant `assessment` hanya ujian.
- Alur manual: buat pesanan, snapshot harga/durasi/cakupan, pencegahan duplikat pending,
  unggah/ganti bukti, tolak wajib alasan, unggah ulang, antrean admin, approval idempoten,
  enrollment otomatis.
- Validasi file: tipe MIME yang diizinkan dan ukuran maks 5 MB.
- Isolasi kepemilikan: pengguna lain mendapat 404 untuk pesanan/bukti bukan miliknya.
- Enrollment manual: produk atau resource langsung, tanggal mulai (termasuk terjadwal),
  durasi/permanen, perpanjangan dari akses aktif, pencabutan wajib alasan.
- Perpanjangan produk sama (stacking) setelah `expiresAt` terjauh.
- Rekening bank aktif/nonaktif.

## Yang sengaja belum disimulasikan

- Database MySQL nyata, transaksi/row lock, job expiry terjadwal.
- Upload file multipart nyata; mock menerima metadata JSON `{filename,mimeType,size}`.
  Kontrak produksi: `POST /api/billing/orders/:orderNo/proofs` multipart.
- tRPC transport, sesi/OAuth asli, rate limiting, audit log produksi.
- Semua endpoint konten lama; mock hanya memberi contoh `GET /mock-api/learn/levels/{id}`.
- Konkurensi multi-proses.

## Contoh cURL

```powershell
# Katalog
Invoke-RestMethod http://127.0.0.1:8787/mock-api/catalog/products

# Akses Rina sebelum membeli
Invoke-RestMethod -Headers @{"x-mock-user"="user-1"} http://127.0.0.1:8787/mock-api/access/me

# Buat pesanan
$order = Invoke-RestMethod -Method Post -Headers @{"x-mock-user"="user-1"} `
  -ContentType "application/json" -Body '{"productId":3}' `
  http://127.0.0.1:8787/mock-api/orders
$order.data.order.orderNo
```

Contoh lengkap ada di [`API-CONTRACT.md`](./API-CONTRACT.md) Bagian 8.

## Status

Folder ini adalah **mockup backend** sebagai referensi desain, bukan kode produksi.
Implementasi backend produksi sudah ditambahkan di `server/billing/` dan `drizzle/billingSchema.ts`;
lihat [`../IMPLEMENTASI-BACKEND.md`](../IMPLEMENTASI-BACKEND.md) untuk endpoint dan aturan
yang benar-benar sudah dibuat (ada beberapa penyesuaian dari mock, misalnya REST mock
menjadi tRPC di produksi dan aturan konten gratis sampai dijual).
