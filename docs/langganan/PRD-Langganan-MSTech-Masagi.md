# PRD — Langganan & Akses Pembelajaran MSTech Masagi

| Atribut | Nilai |
|---|---|
| Versi dokumen | 1.0 — Draf untuk direview |
| Tanggal | 22 Desember 2026 |
| Status | **Backend tahap 1 sudah diimplementasikan** di repo `mstech-masagi` (lihat [`IMPLEMENTASI-BACKEND.md`](./IMPLEMENTASI-BACKEND.md)); frontend & migrasi database aktif belum dikerjakan |
| Produk | MSTech Masagi (Jari Aljabar) |
| Fokus rilis | Monetisasi akses belajar, enrollment manual admin, verifikasi pembayaran transfer bank |
| Platform utama | Web mobile-first (360–430 px), tetap nyaman di desktop |

---

## 1. Ringkasan Eksekutif

Saat ini seluruh materi MSTech Masagi dapat diakses oleh pengguna yang sudah login.
Perubahan yang diusulkan menambahkan **lapisan hak akses berbayar yang fleksibel**:

1. **Admin menentukan apa yang dijual dan harganya** — paket semua akses (langganan),
   bundel, level, pelajaran, ujian, atau konten lain seperti video dan materi.
2. **Admin dapat memberi akses langsung (enrollment manual)** tanpa pesanan, misalnya
   untuk siswa sekolah mitra, hibah, atau koreksi pembayaran.
3. **Pembayaran tidak otomatis.** Pengguna membuat pesanan, mentransfer manual ke
   rekening bank yang ditampilkan, lalu mengunggah bukti bayar dari halaman pelanggan.
4. **Admin memverifikasi bukti bayar.** Persetujuan admin otomatis mengaktifkan akses
   sesuai produk; penolakan menampilkan alasan dan tombol unggah ulang.

Usulan ini **tidak mengubah struktur konten yang sudah ada** (level, pelajaran, soal,
video, materi). Harga tidak ditempelkan ke tabel konten, melainkan disimpan pada
katalog produk terpisah sehingga satu konten bisa dijual dengan beberapa skema
(misalnya 30 hari atau permanen) tanpa migrasi data konten.

> **Keputusan yang ditunggu sebelum coding:** kebijakan untuk pengguna lama, akses staf,
> masa berlaku default, dan batas waktu pembayaran. Daftar lengkap ada di Bagian 17.

---

## 2. Latar Belakang & Masalah

**Kondisi sekarang**

- Sekitar 8 level, 50 pelajaran, 156 soal latihan/ujian, 6 video, serta materi PDF/PPT
  dari guru dapat diakses semua pengguna yang login.
- Belum ada katalog produk, pesanan, bukti pembayaran, atau masa berlaku akses.
- `users.subscriptionType` dan `users.verificationStatus` sudah ada di skema lama, tetapi
  bukan sistem akses belajar; keduanya tidak cukup untuk kebutuhan ini.
- Pengalaman belajar di mobile sudah ada (halaman Belajar dan Detail Level), tetapi
  belum ada pola UI untuk konten terkunci, membeli akses, atau menunggu verifikasi.

**Masalah yang diselesaikan**

- Bagaimana memonetisasi konten tanpa mengunci semua pengguna secara serentak?
- Bagaimana memberi harga berbeda per level/pelajaran/ujian tanpa menduplikasi konten?
- Bagaimana alur pembayaran manual yang tetap mudah di HP dan mudah diverifikasi admin?
- Bagaimana memastikan akses hanya berlaku untuk pembayaran yang benar-benar disetujui,
  dan mudah dicabut bila perlu?

---

## 3. Tujuan, Sasaran, dan Metrik

### 3.1 Tujuan produk

| ID | Tujuan |
|---|---|
| G-01 | Pengguna dapat menemukan, memahami cakupan, dan membeli akses belajar dari HP dalam alur sesingkat mungkin. |
| G-02 | Admin dapat mengatur harga dan cakupan produk secara mandiri tanpa mengubah kode. |
| G-03 | Admin dapat memberi, memperpanjang, dan mencabut akses pengguna secara manual dengan jejak audit. |
| G-04 | Pembayaran transfer manual terverifikasi dengan aman, jelas bagi pengguna, dan idempoten. |
| G-05 | Akses konten ditegakkan di server, bukan hanya dengan menyembunyikan tombol di UI. |

### 3.2 Metrik keberhasilan (diukur setelah rilis)

| Metrik | Definisi | Target awal |
|---|---|---|
| Konversi kunjungan katalog → pesanan | Pesanan dibuat / pengunjung katalog unik | ≥ 8% (disepakati setelah 4 minggu) |
| Keberhasilan pembayaran | Pesanan disetujui / pesanan dengan bukti diunggah | ≥ 80% |
| Waktu verifikasi median | Waktu unggah bukti → keputusan admin | ≤ 2 jam pada jam kerja |
| Tingkat penolakan bukti | Pesanan ditolak / bukti diunggah | ≤ 15% |
| Penyelesaian checkout mobile | Pesanan dibuat / klik "Beli" di layar ≤ 430 px | ≥ 70% |
| Perpanjangan | Pengguna aktif yang membeli lagi ≤ 30 hari sebelum kedaluwarsa | ≥ 25% |

Metrik dasar (baseline) belum tersedia dan perlu diukur lebih dulu.

### 3.3 Di luar ruang lingkup MVP

- Payment gateway otomatis, kartu kredit/debit, QRIS dinamis, e-wallet, dan rekonsiliasi mutasi bank otomatis.
- Perpanjangan otomatis (auto-renewal) dan penagihan berulang.
- Kupon, diskon bertingkat, poin referral, atau program afiliasi.
- Refund otomatis, tiket refund, dan sengketa pembayaran.
- Faktur pajak, multi-currency, dan cicilan.
- Akun orang tua terpisah (pembeli adalah pengguna yang login).
- Aplikasi native iOS/Android.

---

## 4. Pengguna & Peran

| Peran | Kebutuhan utama | Catatan MVP |
|---|---|---|
| **Pengguna/siswa** (termasuk orang tua yang memakai akun anak) | Tahu apa yang bisa dibuka, melihat harga, membeli, transfer, unggah bukti, memantau status, langsung belajar setelah disetujui | Pembayar dan pemilik pesanan |
| **Admin** | Mengatur produk/harga/cakupan, rekening bank, memberi enrollment manual, memverifikasi bukti, mencabut akses | Satu-satunya peran yang boleh approve/reject dan atur harga |
| **Guru / manajer sekolah** | Tetap membuat/mengelola konten seperti sekarang | **Usulan:** boleh membuka semua konten aktif untuk keperluan mengajar, tidak mengelola pembayaran |
| **Tamu (belum login)** | Melihat katalog dan harga untuk memahami penawaran | Harus login untuk membeli, mengunggah bukti, atau membuka konten |

> Akses staf di atas adalah rekomendasi agar guru tidak terkunci saat mengelola materi.
> Alternatifnya, semua non-admin wajib memiliki enrollment; ini perlu diputuskan pemilik.

---

## 5. Prinsip UX Mobile

Mockup visual ada di [`mockup-mobile.html`](./mockup-mobile.html).

1. **Status akses terlihat lebih dulu.** Di halaman Langganan, kartu akses aktif
   (jenis, tanggal berakhir, tombol Perpanjang) tampil sebelum katalog.
2. **Satu keputusan utama per layar.** Tombol utama selalu lebar penuh dan berada di
   bawah layar/dalam jangkauan jempol; tidak ada dua tombol primer berdampingan.
3. **Konteks jual saat pengguna terblokir.** Saat membuka pelajaran/ujian terkunci,
   pengguna melihat CTA yang menjelaskan apa yang didapat, bukan sekadar pesan error.
4. **Harga dan cakupan transparan sebelum pesanan dibuat.** Lembar checkout mengulang
   isi produk, durasi, harga, dan total; tidak ada biaya tersembunyi.
5. **Instruksi transfer di satu layar.** Nomor pesanan, nominal, batas waktu, daftar
   rekening, tombol salin, dan area unggah bukti tidak tersebar di beberapa halaman.
6. **Bukti bayar dapat dikirim langsung dari HP.** Area unggah mendukung kamera dan
   galeri dengan batas file yang jelas serta pesan kesalahan yang manusiawi.
7. **Status pesanan berbicara.** Setiap status punya judul, penjelasan, warna, dan
   langkah berikutnya. Penolakan wajib menyertakan alasan dan tombol **Unggah Ulang Bukti**.
8. **Bottom sheet daripada halaman bertingkat.** Detail produk, pilihan paket, dan
   aksi kontekstual muncul sebagai bottom sheet agar pengguna tidak kehilangan konteks.
9. **Target sentuh ≥ 44 px**, jarak antar-target ≥ 8 px, teks utama ≥ 16 px, dan status
   tidak dibedakan hanya lewat warna (ada ikon + label teks).
10. **Tahan gangguan.** Form upload menampilkan progres, bisa dicoba ulang, dan input
    tidak hilang saat koneksi lambat. Harga/total selalu dihitung ulang di server.

---

## 6. Istilah & Model Akses

| Istilah | Arti |
|---|---|
| **Produk** | Penawaran yang dijual: nama, harga (IDR), masa berlaku, isi cakupan, status aktif/publik. |
| **Cakupan (grant)** | Satu unit konten yang diberikan produk, mis. level `TK1`, pelajaran `Mengenal Angka 5`, atau ujian level `SD2`. |
| **Enrollment** | Catatan pemberian akses kepada satu pengguna. Bisa berasal dari pembelian yang disetujui, hadiah admin, migrasi, atau promo. |
| **Pesanan** | Permintaan pembelian satu atau lebih produk oleh pengguna, memiliki nomor, status, dan bukti bayar manual. |
| **Akses aktif** | Enrollment yang sudah mulai, belum kedaluwarsa, dan belum dicabut. |
| **Snapshot** | Salinan harga, durasi, dan cakupan produk saat pesanan/enrollment dibuat, agar perubahan katalog tidak mengubah transaksi lama. |

### 6.1 Jenis cakupan yang didukung

| `resourceType` | `resourceId` mengacu ke | Yang dibuka |
|---|---|---|
| `all` | `0` (sentinel) | Semua konten aktif selama masa enrollment |
| `level` | `levels.id` | Level tersebut + semua pelajaran, latihan, dan ujian di dalamnya |
| `lesson` | `lessons.id` | Satu pelajaran tertentu |
| `assessment` | `levels.id` | Ujian untuk level tersebut¹ |
| `video` | `videos.id` | Satu video |
| `material` | `teacher_materials.id` | Satu materi guru (PDF/PPT/DOC) yang aktif & approved |
| `extra_exercise` | `extra_exercises.id` | Satu latihan tambahan |
| `other_subject` | `other_subject_materials.id` | Satu materi mata pelajaran lain |
| `teacher_exercise` | `teacher_exercises.id` | Satu paket latihan buatan guru |

¹ Saat ini ujian disimpan sebagai kumpulan baris `exercises` dengan
`isAssessment = true` untuk satu `levelId`, jadi `assessment` memakai ID level.
Praktik (`isAssessment = false`) **termasuk** dalam cakupan `level`; praktik tidak dijual per soal pada MVP.

### 6.2 Aturan resolusi akses

Untuk pengguna yang login, kumpulkan seluruh baris `enrollment_grants` dari enrollment
yang aktif pada waktu sekarang. Akses diberikan jika salah satu terpenuhi:

- ada grant `all`; atau
- untuk **level**: ada grant `(level, levelId)`;
- untuk **pelajaran**: ada grant `(level, lesson.levelId)` **atau** `(lesson, lesson.id)`;
- untuk **latihan**: ada grant `(level, levelId)`;
- untuk **ujian**: ada grant `(level, levelId)` **atau** `(assessment, levelId)`;
- untuk konten lain: ada grant dengan tipe dan ID yang sama.

Aturan tambahan:

- Enrollment aktif = `revokedAt IS NULL` **dan** `startsAt <= now` **dan**
  (`expiresAt IS NULL` atau `expiresAt > now`). `expiresAt = NULL` berarti permanen.
- Akses adalah **gabungan (union)** semua enrollment aktif; tidak ada pengurangan akses
  karena membeli produk lain.
- Konten yang dinonaktifkan (`isActive = false`) tetap tidak tampil walau pengguna punya grant.
- Progres belajar, nilai, attempt, dan badge **tidak dihapus** ketika akses habis atau dicabut.
  Pengguna bisa melanjutkan setelah memperpanjang.
- Staf (`admin`, `teacher`, `school_manager`) — sesuai keputusan Bagian 17 — mendapat bypass
  akses untuk konten aktif, tetapi bypass ini tidak memberi akses ke menu admin pembayaran.
- Pemeriksaan akses dilakukan di **setiap prosedur backend** yang mengembalikan konten
  atau menerima aksi belajar (detail level, pelajaran, soal, submit jawaban/ujian, video,
  materi, latihan tambahan, dan endpoint file). UI hanya membantu menampilkan status.

---

## 7. Perjalanan Pengguna Utama

### 7.1 Membeli langganan semua akses dari HP

1. Pengguna membuka menu **Langganan**. Kartu akses aktif (jika ada) tampil paling atas.
2. Pengguna memilih paket, mis. **All-Access 30 hari — Rp49.000**.
3. Bottom sheet detail menampilkan cakupan, durasi, harga, dan total.
4. Pengguna menekan **Buat Pesanan & Bayar**. Sistem membuat pesanan `pending_payment`
   dengan nomor yang mudah disalin dan batas waktu pembayaran.
5. Di layar pembayaran, pengguna melihat total, rekening tujuan, dan instruksi.
   Pengguna mentransfer dari aplikasi bank di HP-nya.
6. Pengguna menekan **Ambil Foto / Pilih dari Galeri**, memilih bukti, lalu
   **Kirim Bukti Pembayaran**. Status berubah menjadi `payment_review`.
7. Halaman status menampilkan linimasa dan pesan bahwa admin sedang memeriksa.
8. Admin membuka antrean verifikasi, memeriksa bukti, dan menekan **Setujui**.
   Sistem membuat enrollment aktif; halaman pengguna berubah menjadi **Akses Aktif**
   dengan tombol **Mulai Belajar**.

### 7.2 Membeli level dari halaman belajar yang terkunci

1. Pengguna membuka `Belajar → TK1`. Pelajaran yang bisa dibuka tampil normal;
   pelajaran lain menampilkan ikon kunci dan label "Perlu akses level".
2. Di bawah daftar ada kartu lengket **Buka semua isi TK1 — Rp25.000** dengan tombol
   **Beli Akses**. Menekan pelajaran terkunci membuka bottom sheet yang sama.
3. Setelah pesanan disetujui, halaman itu tidak perlu di-refresh manual; status akses
   diambil ulang dan kunci hilang.

### 7.3 Bukti ditolak lalu unggah ulang

1. Admin menekan **Tolak** dan wajib memilih/menulis alasan, misalnya
   "Nominal transfer Rp24.000, seharusnya Rp25.000".
2. Pesanan berstatus `rejected`; pengguna melihat alasan di kartu **Pesanan Saya** dan
   di detail pesanan, disertai tombol **Unggah Ulang Bukti**.
3. Pengguna mengunggah bukti baru. Pesanan kembali `payment_review` dengan riwayat bukti lama tetap tersimpan.
4. Admin dapat menyetujui bukti baru; enrollment dibuat satu kali.

### 7.4 Admin mengatur harga

1. Admin membuka **Admin → Produk & Harga**.
2. Untuk membuat produk baru, admin memilih jenis (Single / Bundel / Semua Akses),
   mengisi nama, harga, durasi, dan cakupan, atau memakai pintasan **Atur Harga** dari
   baris level/pelajaran/ujian.
3. Produk dapat diaktifkan/nonaktifkan atau disembunyikan dari katalog. Produk yang
   diarsipkan tidak menghapus pesanan dan enrollment lama.
4. Perubahan harga hanya berlaku untuk pesanan baru; pesanan yang sudah dibuat memakai snapshot.

### 7.5 Admin memberi enrollment manual

1. Admin mencari pengguna (nama/email), lalu menekan **Beri Akses**.
2. Admin memilih sumber akses: **Produk** (mis. Level TK1) atau **Konten tertentu**
   (mis. hanya Pelajaran Mengenal Angka 5).
3. Admin menentukan mulai (sekarang/tanggal tertentu), durasi (mengikuti produk, jumlah
   hari lain, atau permanen), dan catatan internal.
4. Menekan **Berikan Akses** langsung membuat enrollment `admin_grant`. Tidak ada pesanan
   atau bukti bayar yang dibuat. Akses langsung aktif pada waktu yang dipilih.
5. Admin dapat mencabut enrollment dengan alasan; akses langsung berakhir tetapi
   riwayat dan progres pengguna tetap ada.

---

## 8. Kebutuhan Fungsional

Prioritas: **P0** wajib untuk rilis pertama, **P1** penting tetapi boleh menyusul,
**P2** nanti. Setiap FR memiliki kriteria penerimaan yang akan menjadi dasar QA.

### 8.1 Katalog & Produk

| ID | Prioritas | Kebutuhan |
|---|---|---|
| FR-CAT-01 | P0 | Pengguna (termasuk tamu) dapat melihat katalog produk aktif & publik: nama, ringkasan cakupan, harga IDR, durasi (hari atau permanen), dikelompokkan per jenis: Semua Akses, Bundel, Level, Pelajaran, Ujian, Lainnya. |
| FR-CAT-02 | P0 | Katalog dapat dicari dan difilter di mobile. Produk nonaktif/non-publik tidak muncul untuk pengguna. |
| FR-CAT-03 | P0 | Halaman detail produk menampilkan cakupan lengkap dalam bahasa manusia, durasi, harga, total, dan tombol **Buat Pesanan & Bayar** (atau **Masuk untuk Membeli** jika tamu). |
| FR-CAT-04 | P0 | Admin dapat membuat, mengubah, mengaktifkan/menonaktifkan, dan mengarsipkan produk. |
| FR-CAT-05 | P0 | Admin dapat menetapkan cakupan produk: `all`, `level`, `lesson`, `assessment`, `video`, `material`, `extra_exercise`, `other_subject`, `teacher_exercise`. |
| FR-CAT-06 | P0 | Tersedia pintasan **Atur Harga** dari daftar level/pelajaran/ujian yang membuat produk `single` untuk konten tersebut (atau membuka produk `single` aktif yang sudah ada). |
| FR-CAT-07 | P0 | Validasi: harga bilangan bulat IDR ≥ 1 untuk produk publik; durasi 1–3650 hari atau permanen; produk `all_access` hanya boleh punya grant `all`; `single` tepat satu cakupan selain `all`; `bundle` minimal satu cakupan; kombinasi duplikat ditolak. |
| FR-CAT-08 | P1 | Label/atribut pemasaran ringan: `sortOrder`, `isPublic`, `isActive`, deskripsi singkat. Belum perlu kupon atau harga corét. |

**Kriteria penerimaan FR-CAT**

- Admin membuat produk "Level TK1" Rp25.000 permanen dengan cakupan `level: TK1`; produk
  langsung tampil di katalog publik dan dapat dicari.
- Mengubah harga produk tidak mengubah total pesanan yang sudah dibuat sebelumnya.
- Menonaktifkan produk menghilangkannya dari katalog, tetapi riwayat pesanan dan
  enrollment yang sudah ada tetap dapat diakses/diverifikasi.
- Mencoba menyimpan produk dengan harga 0 atau negatif sebagai produk publik ditolak
  dengan pesan validasi yang jelas. (Akses gratis memakai enrollment manual.)

### 8.2 Penegakan Akses & Pengalaman Belajar Terkunci

| ID | Prioritas | Kebutuhan |
|---|---|---|
| FR-ACC-01 | P0 | Backend menolak akses ke konten berbayar tanpa enrollment aktif. Respons error memuat kode yang dapat dibaca mesin (mis. `ACCESS_REQUIRED`) dan konteks konten. |
| FR-ACC-02 | P0 | Endpoint baca yang ada (detail level, pelajaran, daftar soal latihan/ujian, video, materi, latihan tambahan, mata pelajaran lain) mengembalikan **status akses** per item sehingga UI dapat menampilkan kunci tanpa mencoba lalu gagal. |
| FR-ACC-03 | P0 | Semua mutasi belajar (submit latihan, submit ujian, complete lesson, ambil token viewer materi) memeriksa akses yang sama di server. Menyembunyikan UI bukan pengganti pemeriksaan server. |
| FR-ACC-04 | P0 | Halaman Detail Level menampilkan pelajaran yang terkunci beserta label alasan; tombol/kartu kontekstual membuka detail produk yang relevan (deep link). |
| FR-ACC-05 | P0 | Ujian terkunci menampilkan ajakan membeli akses ujian/level. Latihan dan pelajaran mengikuti aturan cakupan Bagian 6. |
| FR-ACC-06 | P0 | Setelah enrollment dibuat/dicabut/kedaluwarsa, status akses terbaru tercermin pada permintaan berikutnya (tanpa menunggu deploy ulang; invalidasi cache). |
| FR-ACC-07 | P1 | Halaman Langganan menampilkan seluruh akses aktif, tanggal berakhir, dan tombol perpanjang; akses yang habis tetap terlihat di riwayat. |

**Kriteria penerimaan FR-ACC**

- Pengguna tanpa grant membuka `/learn/TK1`; ia dapat melihat judul/ringkasan level
  tetapi tidak dapat membaca isi pelajaran atau mengambil ujian; semua panggilan API
  terkait ditolak server.
- Grant `level` untuk TK1 membuka semua pelajaran TK1, latihan TK1, dan ujian TK1;
  level TK2 tetap terkunci.
- Grant `lesson` hanya membuka pelajaran itu; pelajaran lain dalam level yang sama tetap terkunci.
- Grant `assessment` untuk TK1 hanya membuka ujian TK1; pelajaran dan latihan tetap terkunci.
- Setelah admin mencabut enrollment, permintaan berikutnya ditolak, tetapi baris progres
  dan badge pengguna tetap utuh.

### 8.3 Enrollment Manual oleh Admin

| ID | Prioritas | Kebutuhan |
|---|---|---|
| FR-ENR-01 | P0 | Admin dapat mencari pengguna dan memberinya akses dari **produk** (snapshot cakupan & durasi produk saat itu) atau **konten tertentu** (satu cakupan langsung). |
| FR-ENR-02 | P0 | Admin menentukan `startsAt` (default sekarang), durasi (default dari produk, bisa diganti jumlah hari atau permanen), dan catatan internal. |
| FR-ENR-03 | P0 | Enrollment manual tercatat dengan `source = admin_grant`, `grantedBy`, dan waktu pembuatan; tidak membuat pesanan atau bukti bayar. |
| FR-ENR-04 | P0 | Admin dapat mencabut enrollment dengan alasan wajib; `revokedAt`, `revokedBy`, `revokeReason` tersimpan. |
| FR-ENR-05 | P0 | Admin dapat melihat daftar enrollment seorang pengguna (aktif, terjadwal, kedaluwarsa, dicabut) beserta sumber dan masa berlaku. |
| FR-ENR-06 | P1 | Admin dapat memperpanjang/menambah akses yang sudah ada dalam satu aksi; jika produk sama masih aktif, enrollment baru dimulai setelah akhir akses aktif terjauh produk tersebut. |

**Kriteria penerimaan FR-ENR**

- Admin memberi "Level TK1" permanen kepada pengguna tanpa pesanan; pengguna langsung
  dapat membuka semua isi TK1 dan tercatat `source = admin_grant`.
- Admin memberi durasi 7 hari mulai besok; hari ini belum aktif, besok aktif, dan lewat
  hari ke-7 otomatis tidak aktif tanpa job manual.
- Revoke langsung menutup akses; riwayat enrollment tetap menampilkan status dicabut.

### 8.4 Pesanan & Checkout

| ID | Prioritas | Kebutuhan |
|---|---|---|
| FR-ORD-01 | P0 | Pengguna login dapat membuat pesanan untuk satu produk publik aktif. Total dihitung server dari harga produk saat itu; klien tidak boleh mengirim harga/total sendiri. |
| FR-ORD-02 | P0 | Setiap pesanan punya `orderNo` yang mudah dibaca & tidak mudah ditebak (mis. `MSG-YYMMDD-XXXXXX`), snapshot item (nama, tipe, harga satuan, durasi, snapshot cakupan), status awal `pending_payment`, dan `expiresAt` (default 24 jam, dapat dikonfigurasi). |
| FR-ORD-03 | P0 | Jika pengguna sudah punya pesanan terbuka (`pending_payment`) untuk produk yang sama dan belum kedaluwarsa, aplikasi menawarkan melanjutkan pesanan itu daripada membuat duplikat. |
| FR-ORD-04 | P1 | Checkout mendukung lebih dari satu item per pesanan di database (`order_items`), tetapi UI MVP boleh membatasi satu produk per checkout. |
| FR-ORD-05 | P0 | Pesanan `pending_payment` yang melewati `expiresAt` berubah menjadi `expired` oleh job terjadwal; pengguna tidak dapat mengunggah bukti ke pesanan kedaluwarsa. |
| FR-ORD-06 | P1 | Pengguna dapat membatalkan pesanan selama belum ada bukti yang disetujui (lihat state machine untuk transisi yang diizinkan). |

**Kriteria penerimaan FR-ORD**

- Membuat pesanan untuk produk Rp49.000 menghasilkan `total = 49000` walau klien
  mengirim `total=1`; percobaan mengubah harga di request diabaikan/ditolak.
- Harga produk diubah setelah pesanan dibuat; detail pesanan lama tetap Rp49.000.
- Dua klik cepat pada tombol "Buat Pesanan" tidak menghasilkan dua pesanan terbuka untuk produk yang sama.

### 8.5 Pembayaran Transfer Manual & Unggah Bukti

| ID | Prioritas | Kebutuhan |
|---|---|---|
| FR-PAY-01 | P0 | Halaman pembayaran menampilkan nomor pesanan, total, batas waktu, daftar rekening bank aktif (nama bank, nomor, atas nama, catatan), tombol salin nomor rekening dan nominal, serta instruksi mencantumkan nomor pesanan pada berita transfer. |
| FR-PAY-02 | P0 | Pengguna dapat mengunggah bukti bayar dari kamera atau galeri. Format: JPEG, PNG, WebP, PDF; ukuran maksimum 5 MB; validasi tipe berdasarkan isi file (magic bytes), bukan hanya ekstensi. |
| FR-PAY-03 | P0 | Bukti disimpan di penyimpanan privat; **tidak boleh** memakai URL publik permanen. Akses file hanya untuk pemilik pesanan dan admin melalui endpoint terautentikasi/URL bertanda tangan berumur pendek. |
| FR-PAY-04 | P0 | Setelah unggah berhasil, status menjadi `payment_review`, `paymentSubmittedAt` diisi, dan event tercatat. Pengguna melihat status menunggu verifikasi tanpa perlu membayar lagi. |
| FR-PAY-05 | P0 | Selama status `payment_review` atau `rejected`, pengguna dapat mengganti/mengunggah ulang bukti (riwayat bukti lama tetap ada). Setelah `approved`, bukti tidak dapat diubah pengguna. |
| FR-PAY-06 | P1 | Form unggah menampilkan progres/status gagal dan dapat dicoba ulang; batas laju unggah per pengguna (mis. 10 unggahan/jam) mencegah penyalahgunaan. |
| FR-PAY-07 | P0 | Pengguna hanya dapat melihat pesanan dan bukti miliknya sendiri; admin dapat melihat semua. Pengguna lain mendapat 404/403. |

**Kriteria penerimaan FR-PAY**

- Mengunggah file teks berekstensi `.jpg` ditolak; JPEG asli ≤5 MB diterima.
- File bukti tidak dapat diakses lewat URL publik tanpa autentikasi.
- Mengunggah bukti kedua saat status `payment_review` menjadikan bukti kedua sebagai bukti terbaru yang ditampilkan ke admin; bukti pertama tetap menjadi riwayat.
- Pesanan `expired` atau `approved` menolak unggahan bukti baru dari pengguna.

### 8.6 Verifikasi Admin & Aktivasi Akses

| ID | Prioritas | Kebutuhan |
|---|---|---|
| FR-VER-01 | P0 | Admin memiliki antrean **Perlu Diverifikasi** berisi pesanan `payment_review`, diurutkan dari `paymentSubmittedAt` paling lama; ada pencarian nomor pesanan/nama/email dan filter status. |
| FR-VER-02 | P0 | Halaman detail verifikasi menampilkan data pengguna, item & total pesanan, bukti bayar terbaru (dapat diperbesar), nama pengirim bila diisi, riwayat bukti, dan linimasa. |
| FR-VER-03 | P0 | Admin dapat **Setujui** atau **Tolak**. Penolakan wajib memiliki alasan (template + teks bebas). |
| FR-VER-04 | P0 | Persetujuan berjalan dalam satu transaksi database: ubah status ke `approved`, isi `reviewedBy`/`reviewedAt`, buat enrollment + grant dari snapshot item, simpan event. Jika gagal di tengah, tidak ada perubahan sebagian. |
| FR-VER-05 | P0 | Persetujuan idempoten: klik ganda, retry jaringan, atau dua admin yang membuka detail bersamaan hanya menghasilkan satu enrollment per item pesanan. |
| FR-VER-06 | P0 | Penolakan: status `rejected`, alasan tampil ke pengguna, event tercatat. Pengguna dapat mengunggah bukti baru; status kembali `payment_review`. |
| FR-VER-07 | P0 | Hak verifikasi hanya untuk `admin`; guru, manajer sekolah, dan pengguna biasa ditolak. |
| FR-VER-08 | P1 | Admin dapat menambahkan catatan internal pada pesanan (tidak terlihat pengguna) dan melihat ringkasan jumlah pesanan menunggu keputusan di navigasi. |

**Kriteria penerimaan FR-VER**

- Menekan **Setujui** dua kali hanya membuat satu enrollment dan satu kali penambahan akses.
- Menekan **Tolak** tanpa alasan tidak mengirim request; pesan validasi tampil.
- Setelah disetujui, akun pengguna dapat membuka konten sesuai cakupan pada request berikutnya, dan pesanan pindah dari antrean.
- Pesanan `approved` tidak dapat ditolak atau disetujui ulang untuk membuat akses baru.

### 8.7 Rekening Bank, Riwayat & Audit

| ID | Prioritas | Kebutuhan |
|---|---|---|
| FR-BANK-01 | P0 | Admin dapat menambah, mengubah, mengaktifkan/menonaktifkan, dan mengurutkan rekening bank tujuan. Data minimal: nama bank, nomor rekening, nama pemilik, catatan opsional. |
| FR-BANK-02 | P0 | Pengguna hanya melihat rekening berstatus aktif. Rekening nonaktif tidak boleh muncul di halaman pembayaran baru. |
| FR-HIST-01 | P0 | Pengguna dapat melihat daftar & detail pesanannya: produk, total, status, waktu, alasan penolakan, akses yang dihasilkan. |
| FR-AUDIT-01 | P0 | Setiap perubahan status pesanan dicatat di `order_events`: status asal/tujuan, aktor, waktu, bukti terkait, catatan. Event tidak boleh diedit pengguna. |
| FR-AUDIT-02 | P0 | Perubahan produk (harga/cakupan/status) dan pencabutan enrollment menyimpan waktu, aktor, dan nilai setelah perubahan. Minimal enrollment revoke tercatat lengkap. |
| FR-NOTIF-01 | P1 | Navigasi menampilkan jumlah pesanan yang perlu ditindaklanjuti (untuk admin) / pesanan yang butuh tindakan pengguna (ditolak) setelah halaman dimuat ulang atau polling ringan. Notifikasi email/WhatsApp tidak termasuk MVP. |

### 8.8 Admin: Daftar & Detail yang Wajib Ada

**Menu Admin → Pembayaran**

- Ringkasan: jumlah menunggu verifikasi, disetujui hari ini, ditolak hari ini (opsional).
- Tab/filter: `Perlu dicek`, `Disetujui`, `Ditolak`, `Semua`.
- Kartu/baris: nomor pesanan, nama & email pengguna, produk, total, waktu unggah bukti,
  status. Aksi utama: **Periksa**.
- Detail verifikasi: lihat bukti ukuran besar/zoom, data pembanding, tombol Setujui/Tolak di bawah.

**Menu Admin → Produk & Harga**

- Daftar produk dengan status aktif/nonaktif, tipe, cakupan ringkas, harga, durasi.
- Form produk baru/edit: nama, tipe, harga, durasi, publik, aktif, urutan, cakupan.
- Pintasan **Atur Harga** pada daftar konten (level → pelajaran → ujian, dan konten lain).
- Toggle aktif/nonaktif langsung dari daftar dengan konfirmasi ringan.

**Menu Admin → Pengguna → Akses**

- Pencarian pengguna (nama/email).
- Ringkasan akses aktif & riwayat enrollment.
- Tombol **Beri Akses**, **Cabut**, dan (opsional) **Perpanjang**.
- Form enrollment manual dengan pilihan produk/konten, tanggal mulai, durasi/permanen, catatan.

**Menu Admin → Rekening**

- Daftar rekening, tambah/edit, toggle aktif, urutan.

---

## 9. State Machine Pesanan

```mermaid
stateDiagram-v2
    [*] --> pending_payment: Buat pesanan
    pending_payment --> payment_review: Unggah bukti
    pending_payment --> expired: Lewat expiresAt
    pending_payment --> cancelled: Dibatalkan pengguna/admin
    payment_review --> payment_review: Ganti bukti
    payment_review --> approved: Admin setujui
    payment_review --> rejected: Admin tolak + alasan
    rejected --> payment_review: Unggah ulang bukti
    rejected --> cancelled: Dibatalkan admin
    approved --> [*]
    cancelled --> [*]
    expired --> [*]
```

| Transisi | Pemicu | Aturan |
|---|---|---|
| `pending_payment → payment_review` | Pengguna mengunggah bukti valid | Hanya jika `now <= expiresAt`; isi `paymentSubmittedAt`; event `proof_uploaded` |
| `pending_payment → expired` | Job terjadwal | Hanya jika belum ada bukti; event `expired` oleh system |
| `pending_payment → cancelled` | Pengguna/admin | Pengguna hanya pesanan sendiri; event mencatat aktor |
| `payment_review → payment_review` | Pengguna mengganti bukti | Bukti lama tetap; `paymentSubmittedAt` diperbarui; event `proof_replaced` |
| `payment_review → approved` | Admin | Transaksi; buat enrollment; idempoten; event `approved` |
| `payment_review → rejected` | Admin | Alasan wajib; event `rejected` dengan alasan |
| `rejected → payment_review` | Pengguna mengunggah ulang | Batas waktu unggah ulang mengikuti `expiresAt` atau kebijakan admin; event `proof_reuploaded` |
| `rejected → cancelled` | Admin | Alasan; event |

Transisi lain tidak diizinkan dan harus ditolak server. Pesanan `approved`, `cancelled`, dan
`expired` bersifat final untuk alur pembayaran. Untuk koreksi setelah `approved`, admin
menggunakan enrollment (revoke/beri akses), bukan mengubah pesanan lama.

```mermaid
stateDiagram-v2
    [*] --> terjadwal: startsAt di masa depan
    [*] --> aktif: startsAt sekarang
    terjadwal --> aktif: startsAt tercapai
    aktif --> kedaluwarsa: expiresAt terlewati
    aktif --> dicabut: admin revoke
    terjadwal --> dicabut: admin revoke
    kedaluwarsa --> [*]
    dicabut --> [*]
```

Status enrollment diturunkan dari tanggal dan `revokedAt`; tidak ada kolom status
tersimpan yang perlu di-update oleh job. "Aktif" berarti `startsAt <= now < expiresAt`
(atau `expiresAt IS NULL`) dan `revokedAt IS NULL`.

---

## 10. Aturan Bisnis Penting

1. **Mata uang tunggal IDR, tanpa desimal.** Semua harga/total bilangan bulat rupiah.
   Harga produk publik ≥ Rp1. Total dihitung server; snapshot harga disimpan di `order_items`.
2. **Snapshot cakupan dan durasi.** Saat pesanan dibuat, salin daftar cakupan produk ke
   `order_items.grantSnapshot` (JSON). Saat enrollment dibuat (dari pesanan maupun manual
   produk), salin cakupan ke `enrollment_grants`. Mengubah cakupan produk kemudian tidak
   mengubah hak pengguna lama. Untuk produk `all_access`, snapshot berisi `all`.
3. **Perpanjangan produk yang sama.** Saat enrollment berasal dari pembelian produk yang
   durasinya terbatas, dan pengguna masih memiliki enrollment aktif (tidak dicabut) untuk
   `productId` yang sama, `startsAt` enrollment baru = waktu berakhir terjauh produk itu;
   `expiresAt = startsAt + accessDurationDays`. Jika belum ada, `startsAt = now`.
   Pembelian produk berbeda yang cakupannya beririsan tidak menggeser masa aktif produk lain
   (akses tetap union). Enrollment permanen tidak bisa dibeli ulang; UI menonaktifkan pembelian.
4. **Masa berlaku manual.** Admin boleh memilih `startsAt` di masa depan. Hari dihitung
   sebagai hari kalender 24 jam dari `startsAt`; UI menampilkan tanggal & jam dalam WIB.
5. **Tidak ada grace period setelah kedaluwarsa.** Saat `expiresAt` lewat, akses berhenti.
   Progres tetap disimpan; memperpanjang mengaktifkan kembali akses.
6. **Pembatalan & kedaluwarsa bukan refund otomatis.** Jika pengguna sudah transfer tetapi
   pesanan kedaluwarsa, admin dapat memberi enrollment manual atau mengaktifkan kembali
   lewat kebijakan manual di luar MVP.
7. **Persetujuan tetap memakai snapshot** walau produk sudah dinonaktifkan/diarsipkan
   setelah pesanan dibuat. Produk yang dihapus permanen tidak disarankan; cukup nonaktifkan.
8. **Tidak ada akses ganda.** Satu order item hanya menghasilkan satu enrollment
   (`enrollments.orderItemId` unik). Satu enrollment menyimpan salinan grant di `enrollment_grants`.
9. **Perubahan konten setelah dibeli.** Jika admin menambah pelajaran baru ke level yang
   sudah dibeli dengan grant `level`, pelajaran baru otomatis ikut karena cakupan level
   mengikuti `levelId`. Untuk produk `all_access`, semua konten aktif baru ikut selama masa aktif.
10. **Penghapusan akun/konten** tidak dilakukan di MVP; konten dinonaktifkan. Enrollment
    yang menunjuk konten nonaktif tetap ada tetapi tidak membuka konten tersebut.

---

## 11. Matriks Hak Akses

| Aksi | Tamu | Pengguna | Guru / Manajer Sekolah | Admin |
|---|---|---|---|---|
| Lihat katalog & harga produk publik | ✅ | ✅ | ✅ | ✅ |
| Buat pesanan, unggah bukti, lihat pesanan sendiri | ❌ (login dulu) | ✅ | ✅ (jika membeli) | ✅ |
| Lihat bukti bayar pengguna lain | ❌ | ❌ | ❌ | ✅ |
| Setujui/tolak pembayaran | ❌ | ❌ | ❌ | ✅ |
| Kelola produk, harga, cakupan | ❌ | ❌ | ❌ | ✅ |
| Beri/cabut enrollment manual | ❌ | ❌ | ❌ | ✅ |
| Kelola rekening bank | ❌ | ❌ | ❌ | ✅ |
| Kelola konten (soal, materi, video) | ❌ | ❌ | ✅ (sesuai fitur yang ada) | ✅ |
| Buka konten aktif untuk belajar | Sesuai cakupan (setelah login) | Sesuai cakupan | **Usulan:** bypass semua konten aktif | ✅ bypass |

Semua pemeriksaan peran dan kepemilikan dilakukan di backend. Endpoint bukti bayar,
approval, katalog admin, enrollment, dan rekening bank tidak boleh hanya dilindungi UI.

---

## 12. Dampak Teknis ke Aplikasi yang Ada

### 12.1 Database

Detail lengkap, ERD, dan DDL ada di [`RANCANGAN-DATABASE.md`](./RANCANGAN-DATABASE.md)
dan [`rancangan-database.sql`](./rancangan-database.sql). Ringkasnya:

- **Tabel baru:** `products`, `product_grants`, `enrollments`, `enrollment_grants`,
  `orders`, `order_items`, `payment_proofs`, `order_events`, `bank_accounts`.
- **Tidak ada perubahan destruktif** pada tabel konten yang ada. Kolom lama
  `users.subscriptionType` tidak dipakai sebagai sumber kebenaran akses.
- **Penambahan index** pada tabel baru untuk pencarian katalog, antrean verifikasi,
  pengecekan akses per pengguna, dan riwayat.

### 12.2 Backend

- Modul baru untuk billing: katalog produk (admin & publik), pesanan, unggah bukti,
  verifikasi admin, enrollment, rekening bank.
- **Access service** terpusat yang menghitung grant aktif pengguna dan dipakai oleh semua
  endpoint konten; error `ACCESS_REQUIRED` / `ACCESS_EXPIRED` dikembalikan konsisten.
- Penyimpanan bukti di storage privat; endpoint streaming hanya untuk pemilik/admin.
- Job ringan untuk menandai `pending_payment` yang lewat `expiresAt` menjadi `expired`.
- Transaksi database untuk approval, pencabutan, dan pembuatan pesanan.
- Semua angka uang, durasi, dan hak akses ditentukan server; klien hanya mengirim ID produk/order.

### 12.3 Frontend & rute yang diusulkan

| Rute | Isi |
|---|---|
| `/langganan` | Halaman pelanggan: ringkasan akses aktif + katalog paket (mobile-first) |
| `/langganan/:slug` atau bottom sheet dari katalog | Detail produk & checkout |
| `/pesanan/:orderNo` | Instruksi transfer, unggah bukti, status & linimasa |
| `/akun/pesanan` | Riwayat pesanan & tindakan unggah ulang |
| `/admin/pembayaran` | Antrean verifikasi admin |
| `/admin/pembayaran/:id` | Detail verifikasi |
| `/admin/produk` | Katalog produk & harga |
| `/admin/rekening` | Rekening bank |
| `/admin/pengguna` → panel akses | Pemberian & pencabutan enrollment |

Penyesuaian halaman yang ada:

- Navigasi utama mendapat tautan **Langganan** (mobile: bottom nav atau menu).
- `/learn`, `/learn/:id`: kunci pada level/pelajaran/ujian yang belum dimiliki + kartu CTA beli.
- `/videos`, `/materi`, konten lain: status terkunci serupa bila dijual terpisah.
- Dashboard menampilkan ringkasan akses aktif/tanggal berakhir (opsional P1).
- `/admin` mendapat menu **Pembayaran**, **Produk**, **Rekening** (dan akses enrollment dari Pengguna).

### 12.4 Konfigurasi & batasan awal (usulan)

| Konstanta | Nilai default usulan |
|---|---|
| Zona waktu tampilan | Asia/Jakarta (WIB) |
| Batas waktu pembayaran `pending_payment` | 24 jam |
| Ukuran maksimum bukti | 5 MB |
| Tipe bukti | JPEG, PNG, WebP, PDF |
| Batas unggah | 10 unggahan/pengguna/jam |
| Maksimum hari produk | 3.650 hari (±10 tahun) atau permanen |
| Nominal minimum produk publik | Rp1 |

Nilai-nilai ini dapat diubah pada implementasi tanpa mengubah skema database.

---

## 13. Kebutuhan Non-Fungsional

### Keamanan

- Otorisasi server untuk semua endpoint; cek kepemilikan pesanan dan bukti (IDOR dicegah).
- Validasi input ketat (Zod) pada ID, jumlah, status, file; whitelist MIME & ukuran.
- Bukti bayar disimpan privat dengan nama acak; tidak ada URL publik permanen;
  akses file lewat proxy terautentikasi/URL sementara yang tidak dapat ditebak.
- Rate limit untuk pembuatan pesanan, unggah bukti, dan login; log aktivitas admin.
- Approval dan pencabutan memakai transaksi + row lock untuk mencegah balapan (race).
- Tidak mencatat isi bukti atau data sensitif ke log; error tidak membocorkan detail internal.

### Privasi

- Bukti transfer hanya dapat diakses pemilik pesanan dan admin.
- Data pembeli tidak ditampilkan ke pengguna lain.
- Kebijakan retensi bukti dan penghapusan data mengikuti kebijakan pemilik aplikasi;
  MVP menyimpan bukti selama diperlukan untuk audit.

### Performa & keandalan

- Pemeriksaan akses memakai query terindeks; target p95 < 150 ms untuk request biasa.
- Halaman katalog ringan di 4G: tidak memuat gambar berat; lazy-load bila ada.
- Job expiry bersifat idempoten; approval idempoten; kegagalan unggah tidak mengubah status.
- Target ketersediaan mengikuti hosting yang ada; tidak ada penyimpanan state di memori proses.

### Aksesibilitas

- Target WCAG 2.1 AA: kontras teks, label form, fokus keyboard, status dengan teks/ikon.
- Target sentuh ≥ 44 px; teks utama ≥ 16 px; tidak mengandalkan warna saja.
- Bottom sheet dapat ditutup Esc/back, fokus terkunci di dalam sheet saat terbuka.
- Bahasa seluruh antarmuka: Indonesia; pesan error jelas dan memberi langkah berikutnya.

### Kompatibilitas

- Mobile web 360–430 px: Chrome Android, Safari iOS versi terkini, serta desktop modern.
- Tidak memerlukan aplikasi tambahan untuk mengunggah bukti; kamera memakai input file biasa.

---

## 14. Rencana Migrasi & Peluncuran

### 14.1 Prinsip

- Migrasi database **aditif**: hanya `CREATE TABLE` baru; tidak ada drop/alter tabel konten.
- Backup penuh database sebelum migrasi dijalankan.
- Fitur di balik feature flag (usulan `BILLING_ENFORCEMENT`): rilis backend & UI dulu
  dalam mode "katalog & pesanan aktif tetapi akses belum dikunci", lalu aktifkan penegakan
  setelah admin mengisi produk, rekening, dan kebijakan pengguna lama.
- Rollback fase awal: matikan feature flag → semua pengguna kembali dapat mengakses konten;
  data pesanan/enrollment tetap tersimpan dan tidak hilang.

### 14.2 Tahapan

| Fase | Isi | Hasil yang bisa diuji |
|---|---|---|
| 0 — Desain | PRD, ERD, DDL rancangan, mockup ini | Persetujuan pemilik & jawaban pertanyaan terbuka |
| 1 — Fondasi data & backend | Buat 9 tabel baru; access service; endpoint katalog admin & enrollment manual | Admin bisa membuat produk/enrollment; belum mengunci konten |
| 2 — Pengalaman pengguna | Halaman Langganan, detail produk, pesanan, unggah bukti, riwayat; kunci UI di halaman belajar | Uji end-to-end di staging dengan pembayaran dummy manual |
| 3 — Verifikasi admin | Antrean, detail, approve/reject, rekening bank, audit | Admin dapat menyetujui & akses muncul otomatis |
| 4 — Aktivasi | Isi produk harga & rekening; kebijakan pengguna lama; aktifkan penegakan akses | Peluncuran terbatas lalu penuh; pantau metrik |

### 14.3 Kebijakan pengguna lama (perlu keputusan)

Terdapat pengguna dan progres sebelum monetisasi. Tiga opsi:

1. **Grandfather permanen (disarankan untuk uji coba awal):** semua pengguna yang sudah
   terdaftar sebelum tanggal aktivasi mendapat enrollment `all_access` permanen
   (`source = migration`), atau sampai tanggal tertentu.
2. **Masa transisi:** semua pengguna lama mendapat akses semua konten selama 30 hari,
   lalu harus membeli.
3. **Langsung berbayar:** semua pengguna harus membeli sejak aktivasi (risiko pengalaman
   pengguna tinggi; tidak disarankan).

Implementasi tidak mengubah skema untuk opsi ini: cukup jalankan backfill enrollment
`source = migration` pada tanggal aktivasi.

### 14.4 Data awal yang perlu disiapkan admin

- Minimal satu rekening bank aktif.
- Paket `all_access` (mis. 30 hari, 90 hari, 1 tahun) beserta harga & durasi.
- Produk per level yang ingin dijual (pintasan Atur Harga).
- Produk ujian/pelajaran/video/materi bila ingin dijual terpisah.
- Kebijakan pengguna lama dan konfirmasi akses staf.

---

## 15. Kriteria Penerimaan Rilis (Ringkasan)

Rilis dianggap siap jika seluruh poin P0 berikut lulus di staging/produksi:

- [ ] Admin dapat membuat, mengubah, menonaktifkan produk untuk semua jenis cakupan.
- [ ] Katalog publik mobile menampilkan hanya produk aktif & publik dengan harga yang benar.
- [ ] Pengguna tanpa akses tidak dapat membuka konten atau memanggil API konten yang dilindungi.
- [ ] Grant level membuka pelajaran + latihan + ujian level itu, bukan level lain.
- [ ] Grant pelajaran/ujian tunggal membuka hanya item tersebut.
- [ ] Enrollment manual admin langsung berlaku, tercatat, bisa dicabut, dan tidak membuat pesanan.
- [ ] Pesanan menghitung total di server, menyimpan snapshot, dan tidak bisa dimanipulasi klien.
- [ ] Unggah bukti tervalidasi, privat, dapat diganti sebelum disetujui, dan memiliki riwayat.
- [ ] Admin dapat menyetujui/menolak dengan alasan; approval idempoten dan membuat akses aktif seketika.
- [ ] Penolakan terlihat oleh pengguna beserta tombol unggah ulang; unggah ulang mengembalikan ke antrean.
- [ ] Bukti/akses hanya bisa dilihat pihak berwenang; IDOR diuji.
- [ ] Job expiry menandai pesanan tanpa bukti yang lewat batas; akses habis otomatis tidak aktif.
- [ ] Seluruh alur utama dapat diselesaikan di viewport 360×800 tanpa horizontal scroll.
- [ ] Feature flag memungkinkan penegakan akses dimatikan kembali tanpa kehilangan data.

---

## 16. Rencana Pengujian

### 16.1 Skenario utama (Given/When/Then)

| ID | Given | When | Then |
|---|---|---|---|
| T-01 | Produk level TK1 Rp25.000 aktif | Pengguna tanpa grant membuka halaman belajar TK1 | Hanya judul/ringkasan yang tampil; pelajaran terkunci; API konten menolak |
| T-02 | Pengguna punya enrollment level TK1 aktif | Membuka pelajaran/ujian TK1 | Konten dapat diakses; level TK2 tetap terkunci |
| T-03 | Pengguna hanya punya grant lesson X | Membuka lesson X dan lesson Y | X terbuka; Y terkunci; latihan/ujian terkunci |
| T-04 | Admin mengisi harga 25.000; pengguna membuat pesanan | Harga produk diubah menjadi 50.000 | Total pesanan lama tetap 25.000 |
| T-05 | Pesanan `pending_payment` | Pengguna mengunggah JPG valid | Status `payment_review`, event tercatat, bukti dapat dilihat admin |
| T-06 | Pesanan `payment_review` | Pengguna lain membuka URL bukti | Ditolak (403/404), tidak ada data bocor |
| T-07 | Pesanan `payment_review` | Admin menekan Setujui dua kali | Satu enrollment, satu event approved, akses aktif |
| T-08 | Pesanan `payment_review` | Admin menolak tanpa alasan | Validasi menolak aksi |
| T-09 | Pesanan `rejected` beralasan | Pengguna mengunggah bukti baru | Status `payment_review`; riwayat 2 bukti tampil |
| T-10 | Enrollment produk 30 hari aktif sisa 10 hari | Admin/pembelian menyetujui produk sama 30 hari | Enrollment baru dimulai setelah sisa berakhir; total bertambah 30 hari |
| T-11 | Enrollment aktif | Admin mencabut dengan alasan | Akses langsung tertutup; progres & nilai tetap ada |
| T-12 | User biasa/guru | Memanggil endpoint verifikasi atau kelola produk | Ditolak 403 |
| T-13 | Pesanan `pending_payment` lewat 24 jam tanpa bukti | Job expiry berjalan | Status `expired`; unggah bukti ditolak |
| T-14 | Enrollment dengan `startsAt` besok | Dicek hari ini | Belum aktif; setelah besok aktif |

### 16.2 Pengujian non-fungsional

- Uji unggah file rusak, file sangat besar, MIME palsu, nama file berbahaya.
- Uji balapan: dua request approve bersamaan; dua request buat pesanan bersamaan.
- Uji akses horizontal mobile, zoom 200%, keyboard-only untuk sheet & form.
- Uji performa katalog & access check dengan data seed 10.000 enrollment sintetis.

---

## 17. Pertanyaan Terbuka & Keputusan yang Dibutuhkan

Sebelum implementasi, pemilik produk perlu mengonfirmasi:

1. **Kebijakan pengguna lama:** permanen, masa transisi 30 hari, atau langsung berbayar?
   Rekomendasi: masa transisi atau grandfather terbatas.
2. **Akses guru/manajer sekolah:** bypass semua konten (rekomendasi) atau harus punya enrollment?
3. **Cakupan produk level:** apakah otomatis termasuk ujian level (rekomendasi: ya)?
4. **Batas waktu pembayaran:** 24 jam (rekomendasi) atau lain?
5. **Produk permanen:** boleh dijual (rekomendasi: ya) selain produk berdurasi?
6. **Perpanjangan produk sama:** otomatis ditumpuk setelah masa aktif (rekomendasi: ya)?
7. **Apakah pelajaran/ujian tertentu boleh dilihat gratis sebagai preview?**
   Rekomendasi MVP: belum; konten gratis diberikan lewat enrollment manual.
8. **Apakah perlu email/WhatsApp notifikasi status pesanan?** Rekomendasi MVP: belum,
   cukup status di halaman pesanan.
9. **Siapa yang mengisi produk & rekening awal?** Admin melalui UI, atau perlu seed data?
10. **Nama bank/rekening final** dan apakah nominal unik (3 digit terakhir) perlu ditambahkan
    untuk mempermudah pencocokan manual. Rekomendasi MVP: tidak; gunakan nomor pesanan di berita transfer.

---

## 18. Lampiran & Referensi Rancangan

- [Rancangan Database & ERD](./RANCANGAN-DATABASE.md)
- [DDL MySQL rancangan](./rancangan-database.sql)
- [Mockup mobile interaktif](./mockup-mobile.html)
- [Dokumentasi implementasi backend nyata](./IMPLEMENTASI-BACKEND.md)
- [Backend mockup — penjelasan & cara menjalankan](./backend-mockup/README.md)
- [Kontrak API backend & pemetaan tRPC/REST](./backend-mockup/API-CONTRACT.md)
- [Indeks dokumen](./README.md)

### Ringkasan perubahan dari kondisi sekarang

| Area | Sekarang | Setelah perubahan |
|---|---|---|
| Akses konten | Semua user login | Berdasarkan enrollment aktif; UI menampilkan kunci & CTA |
| Harga | Tidak ada | Produk & cakupan diatur admin |
| Enrollment | Tidak ada | Pembelian disetujui atau hadiah admin, dengan masa berlaku/revoke |
| Pembayaran | Tidak ada | Transfer bank manual + unggah bukti privat + verifikasi admin |
| Audit | Terbatas | `order_events`, kolom grant/revoke, snapshot pesanan |

**Status:** dokumen ini adalah rancangan. Belum ada perubahan kode aplikasi, migrasi
database, atau deploy yang dijalankan untuk fitur langganan ini.
