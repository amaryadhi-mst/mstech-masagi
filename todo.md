# Jari Aljabar - MSTech Masagi TODO

## Database & Backend
- [x] Schema: levels, lessons, exercises, user_progress, badges, user_badges tables
- [x] Schema: videos, extra_exercises, other_subject_materials tables
- [x] Schema: student_profiles, parent_profiles, schools, teacher_materials, teacher_exercises
- [x] Schema: exercise_attempts table
- [x] Run migration SQL
- [x] db.ts: all query helpers
- [x] routers.ts: levels, lessons, exercises, progress, assessment, badges
- [x] routers.ts: videos, extra exercises, teacher portal, admin, biodata
- [x] Seed data: 8 levels (TK1-TK3, SD1-SD5)
- [x] Seed data: lessons per level
- [x] Seed data: practice exercises per level
- [x] Seed data: assessment exercises per level
- [x] Seed data: badges (14 badges)
- [x] Seed data: 6 tutorial videos

## Frontend Pages
- [x] index.css: game/fun theme with custom fonts (Fredoka One + Nunito)
- [x] App.tsx: all routes
- [x] Home.tsx: landing page with features
- [x] Learn.tsx: level list with TK/SD sections
- [x] LevelDetail.tsx: lesson + practice + assessment tabs
- [x] FingerHand component: visual finger display
- [x] Badges.tsx: badges collection page
- [x] Videos.tsx: video tutorials with YouTube player
- [x] Admin.tsx: admin panel (users, schools, videos)
- [x] Teacher.tsx: teacher portal (materials, exercises)
- [x] Dashboard.tsx: user dashboard with stats and progress

## Features
- [x] Multi-role: admin, teacher, school_manager, user
- [x] Progress tracking per level
- [x] Badge/achievement system (14 badges)
- [x] Point system
- [x] Level-up exam (70% passing score)
- [x] Finger visualization for numbers 1-10
- [x] Dual-hand multiplication visualization (6-9)
- [x] Story problems in exercises
- [x] Video tutorials
- [x] Teacher custom materials/exercises
- [x] Vitest tests (8 tests passing)

## Bug Fixes
- [x] Fix @import CSS error - moved Google Fonts to index.html
- [x] Fix TypeScript errors in Learn.tsx
- [x] Fix getLoginUrl() usage

## Update - Aset & Materi PPT
- [x] Upload gambar jari kartun (1-10) ke CDN
- [x] Upload logo MSTech Masagi ke CDN
- [x] Ganti logo di navbar dengan logo MSTech Masagi asli (semua halaman)
- [x] Update komponen FingerHand: tangan kanan (satuan) di kanan, tangan kiri (puluhan) di kiri dengan flip horizontal
- [x] Baca materi dari PowerPoint (72 slide) dan tambahkan 24 pelajaran baru ke database

## Bug Fix - Latihan & Ujian Tidak Muncul
- [x] Investigasi query DB untuk exercises dan assessment (DB berisi 156 soal, query OK)
- [x] Cek routers.ts procedure untuk exercises (exercises.getByLevel = publicProcedure, benar)
- [x] Cek LevelDetail.tsx bagian practice dan assessment tab
- [x] Perbaiki bug: hapus `enabled: isAuthenticated` dari publicProcedure queries di LevelDetail.tsx
- [x] Tambahkan login prompt untuk tab latihan/ujian saat belum login
- [x] Tambahkan 3 test baru untuk verifikasi bug fix (10 test total, semua lulus)

## Update Logo Text
- [x] Hilangkan tulisan "Jari Aljabar" di NavLogo
- [x] Tampilkan "MSTech Masagi" sebagai teks utama
- [x] Tambahkan "PT. Menara Sains dan Teknologi" di bawahnya
- [x] Update title halaman HTML
- [x] Cek semua halaman yang hardcode teks logo (hanya ada di konten deskripsi, bukan navbar)

## Bug Fix - Tab Latihan & Ujian Tidak Tampil
- [x] Investigasi LevelDetail.tsx tab latihan dan ujian
- [x] Perbaiki rendering konten tab latihan
- [x] Perbaiki rendering konten tab ujian

## Update - Gambar Jari Kiri Puluhan
- [x] Upload gambar jari kiri puluhan (10-100) ke CDN
- [x] Ganti lambang puluhan di aplikasi dengan gambar jari kiri kartun baru

## Update - Penyederhanaan Latihan & Fitur Guru/Admin
- [x] Hapus tampilan gambar jari dari tab Latihan (hanya tampilkan soal + pilihan jawaban)
- [x] Backend: tRPC procedures CRUD soal (tambah, edit, hapus) untuk guru/admin
- [x] Backend: tRPC procedures upload materi (lesson content) untuk guru/admin
- [x] Backend: tRPC procedures upload/manage video untuk guru/admin
- [x] Frontend: Halaman manajemen soal di portal guru/admin
- [x] Frontend: Halaman upload materi dan video di portal guru/admin
- [x] Integrasi S3 untuk upload file materi (PDF, gambar)

## Feature - Bulk Upload Soal dari CSV
- [x] Backend: tRPC procedure `adminExercises.bulkImportCSV` untuk parse dan insert soal dari CSV
- [x] Frontend: Tombol "Upload CSV" di tab Kelola Soal dengan template download
- [x] Frontend: Preview soal sebelum diimport (validasi format CSV)
- [x] Frontend: Feedback hasil import (berhasil/gagal per baris)

## Feature - Halaman Materi untuk Siswa
- [x] Backend: tRPC procedure `materials.getAll` untuk siswa mengakses materi yang diupload guru
- [x] Frontend: Halaman Materi.tsx dengan viewer in-app (PDF iframe, gambar) tanpa tombol download
- [x] Frontend: Proteksi file - disable klik kanan, sembunyikan URL asli, blokir download
- [x] Frontend: Tambahkan link navigasi "Materi" di navbar/menu utama
- [x] Frontend: Tampilkan materi per level/kategori

## Perbaikan Integritas Penilaian & Progres
- [x] Penilaian latihan dan ujian dipindah ke server; `correctAnswer` tidak lagi dikirim ke siswa atau dipercaya dari klien
- [x] Poin latihan hanya diberikan pada jawaban benar pertama per soal; ujian dinilai dari seluruh soal tersimpan
- [x] Poin pelajaran diambil dari database, hanya untuk pelajaran berikutnya secara berurutan, dan tidak bisa diklaim ulang
- [x] Retake ujian tidak menurunkan nilai terbaik/status lulus; bonus dan unlock level berikutnya hanya sekali
- [x] Badge level pertama memakai `orderIndex` (bukan ID auto-increment) dan badge poin dicek ulang setelah hadiah badge
- [x] Opsi jawaban `0` tidak lagi hilang; opsi manual/CSV divalidasi harus memuat jawaban benar
- [x] Peran guru/manajer sekolah diselaraskan untuk kelola video, soal, materi, dan upload
- [x] Upload materi dibatasi ke tipe dokumen yang didukung; token viewer materi memakai HMAC tanpa fallback secret
- [x] Progres total pelajaran dihitung dari data aktif; Dashboard menampilkan kode level saat ini dengan benar
- [x] Placeholder analytics yang tidak dikonfigurasi tidak lagi ikut ke build produksi
- [x] Test regresi ditambah (38 test lulus), type-check dan build produksi lulus

## Backend Langganan, Enrollment & Verifikasi Transfer
- [x] Skema Drizzle 9 tabel billing + migrasi `0002_billing.sql`, `0003_billing_indexes.sql`
- [x] Katalog produk publik & manajemen produk/harga/cakupan oleh admin
- [x] Access resolver: level/pelajaran/ujian/konten, staff bypass, konten gratis sampai dijual
- [x] Enrollment manual admin: produk/konten, jadwal, durasi/permanen, perpanjangan, revoke beralasan
- [x] Pesanan transfer manual: snapshot harga/cakupan, resume pending, expiry, cancel, bukti privat
- [x] Verifikasi admin: antrean terlama, reject beralasan, approve idempoten + enrollment otomatis
- [x] REST upload bukti multipart & pengambilan bukti privat (pemilik/admin)
- [x] Penegakan akses di endpoint level, latihan, ujian, progres, video, materi, dan konten lain
- [x] 20 test billing baru; total 58 test lulus; type-check & build produksi lulus
