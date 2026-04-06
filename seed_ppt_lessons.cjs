"use strict";
const mysql = require("mysql2/promise");

const DB_URL = process.env.DATABASE_URL;
if (!DB_URL) { console.error("No DATABASE_URL"); process.exit(1); }

async function main() {
  const conn = await mysql.createConnection(DB_URL);
  console.log("Connected to DB");

  // Get current level IDs
  const [levels] = await conn.execute("SELECT id, code FROM levels ORDER BY id");
  const levelMap = {};
  for (const l of levels) levelMap[l.code] = l.id;
  console.log("Levels:", levelMap);

  // ─── NEW LESSONS FROM PPT ─────────────────────────────────────────
  // Mapped to levels: TK1=1, TK2=2, TK3=3, SD1=4, SD2=5, SD3=6, SD4=7, SD5=8
  const newLessons = [
    // ── TK1: Formasi Jari Dasar (Slide 2-3) ──────────────────────────
    {
      levelId: levelMap["TK1"],
      title: "Formasi Jari: Tangan Kanan (Satuan 1-5)",
      description: "Belajar formasi jari tangan kanan untuk angka 1 sampai 5",
      lessonType: "finger_formation",
      orderIndex: 10,
      pointsReward: 15,
      content: JSON.stringify({
        explanation: "Tangan kanan digunakan untuk angka satuan (1-9). Setiap jari mewakili satu angka. Angka 1-5 menggunakan jari telunjuk hingga kelingking.",
        numbers: [1, 2, 3, 4, 5],
        steps: [
          "Angka 1: Acungkan jari telunjuk saja",
          "Angka 2: Acungkan jari telunjuk dan jari tengah",
          "Angka 3: Acungkan jari telunjuk, tengah, dan manis",
          "Angka 4: Acungkan semua jari kecuali ibu jari",
          "Angka 5: Acungkan semua 5 jari (termasuk ibu jari)"
        ],
        tip: "Tangan kanan = Satuan. Latih setiap hari sampai hafal!"
      })
    },
    {
      levelId: levelMap["TK1"],
      title: "Formasi Jari: Tangan Kanan (Satuan 6-10)",
      description: "Belajar formasi jari tangan kanan untuk angka 6 sampai 10",
      lessonType: "finger_formation",
      orderIndex: 11,
      pointsReward: 15,
      content: JSON.stringify({
        explanation: "Angka 6-9 menggunakan kombinasi ibu jari dengan jari-jari lainnya. Angka 10 berarti semua jari tertutup (kepalan).",
        numbers: [6, 7, 8, 9, 10],
        steps: [
          "Angka 6: Ibu jari + telunjuk (bentuk pistol/L)",
          "Angka 7: Ibu jari + telunjuk + jari tengah",
          "Angka 8: Ibu jari + telunjuk + tengah + manis",
          "Angka 9: Semua jari terbuka (5 jari)",
          "Angka 10: Kepalan tangan (semua jari tertutup)"
        ],
        tip: "Untuk angka 6-9: ibu jari selalu ikut! Ini yang membedakan dengan angka 1-5."
      })
    },
    {
      levelId: levelMap["TK1"],
      title: "Formasi Jari: Tangan Kiri (Puluhan 10-50)",
      description: "Belajar formasi jari tangan kiri untuk puluhan 10 sampai 50",
      lessonType: "finger_formation",
      orderIndex: 12,
      pointsReward: 15,
      content: JSON.stringify({
        explanation: "Tangan kiri digunakan untuk angka puluhan (10, 20, 30, ..., 90). Formasi jarinya sama dengan tangan kanan, tetapi nilainya ×10.",
        numbers: [1, 2, 3, 4, 5],
        steps: [
          "Jari 1 di tangan kiri = 10 (sepuluh)",
          "Jari 2 di tangan kiri = 20 (dua puluh)",
          "Jari 3 di tangan kiri = 30 (tiga puluh)",
          "Jari 4 di tangan kiri = 40 (empat puluh)",
          "Jari 5 di tangan kiri = 50 (lima puluh)"
        ],
        tip: "Tangan kiri = Puluhan. Nilai setiap jari kiri = 10 × nilai jari kanan yang sama."
      })
    },
    {
      levelId: levelMap["TK1"],
      title: "Formasi Jari: Tangan Kiri (Puluhan 60-100)",
      description: "Belajar formasi jari tangan kiri untuk puluhan 60 sampai 100",
      lessonType: "finger_formation",
      orderIndex: 13,
      pointsReward: 15,
      content: JSON.stringify({
        explanation: "Puluhan 60-90 menggunakan kombinasi ibu jari kiri dengan jari-jari lainnya. 100 berarti kepalan tangan kiri.",
        numbers: [6, 7, 8, 9, 10],
        steps: [
          "Jari 6 di tangan kiri = 60 (enam puluh)",
          "Jari 7 di tangan kiri = 70 (tujuh puluh)",
          "Jari 8 di tangan kiri = 80 (delapan puluh)",
          "Jari 9 di tangan kiri = 90 (sembilan puluh)",
          "Jari 10 di tangan kiri = 100 (seratus)"
        ],
        tip: "Ingat: tangan kiri selalu ×10 dari tangan kanan!"
      })
    },

    // ── TK2: Membaca Angka Dua Digit ──────────────────────────────────
    {
      levelId: levelMap["TK2"],
      title: "Membaca Angka Dua Digit dengan Dua Tangan",
      description: "Cara membaca angka 11-99 menggunakan kedua tangan",
      lessonType: "finger_formation",
      orderIndex: 10,
      pointsReward: 20,
      content: JSON.stringify({
        explanation: "Untuk angka dua digit, gunakan KEDUA tangan sekaligus. Tangan kiri menunjukkan puluhan, tangan kanan menunjukkan satuan.",
        examples: [
          { question: "23 = ?", answer: "2 jari kiri (20) + 3 jari kanan (3) = 23" },
          { question: "45 = ?", answer: "4 jari kiri (40) + 5 jari kanan (5) = 45" },
          { question: "67 = ?", answer: "6 jari kiri (60) + 7 jari kanan (7) = 67" },
          { question: "89 = ?", answer: "8 jari kiri (80) + 9 jari kanan (9) = 89" }
        ],
        steps: [
          "Lihat digit pertama (puluhan) → tunjukkan di tangan KIRI",
          "Lihat digit kedua (satuan) → tunjukkan di tangan KANAN",
          "Baca kedua tangan bersama-sama"
        ],
        tip: "Kiri = Puluhan, Kanan = Satuan. Selalu mulai dari tangan kiri!"
      })
    },

    // ── TK3: Penjumlahan dengan Jari ──────────────────────────────────
    {
      levelId: levelMap["TK3"],
      title: "Latihan Soal Penjumlahan dengan Jari Aljabar",
      description: "Teknik menjumlahkan angka menggunakan metode jari",
      lessonType: "addition",
      orderIndex: 10,
      pointsReward: 25,
      content: JSON.stringify({
        explanation: "Jari Aljabar dapat digunakan untuk menghitung penjumlahan secara cepat. Mulai dari kiri ke kanan, tambahkan puluhan dulu, baru satuan.",
        steps: [
          "Tampilkan angka pertama dengan kedua tangan",
          "Tambahkan angka kedua: mulai dari puluhan (tangan kiri)",
          "Jika satuan melebihi 9, pindahkan 10 ke puluhan",
          "Baca hasil akhir dari kedua tangan"
        ],
        examples: [
          { question: "16 + 16 = ?", answer: "32" },
          { question: "34 - 29 = ?", answer: "5" },
          { question: "18 + 9 = ?", answer: "27" }
        ],
        story: "Bayangkan kamu punya 16 kelereng, lalu temanmu memberi 16 lagi. Berapa total kelerengmu? Gunakan jarimu untuk menghitung!",
        tip: "Latihan soal: 16 + 16 - 17 + 34 - 29 + 18 + 9 = ? Coba hitung langkah demi langkah!"
      })
    },

    // ── SD1: Perkalian Dasar ──────────────────────────────────────────
    {
      levelId: levelMap["SD1"],
      title: "Perkalian Dasar: Konsep Penjumlahan Berulang",
      description: "Memahami perkalian sebagai penjumlahan berulang",
      lessonType: "multiplication",
      orderIndex: 10,
      pointsReward: 30,
      content: JSON.stringify({
        explanation: "Perkalian adalah cara cepat menjumlahkan angka yang sama berulang kali. Contoh: 3 × 4 artinya 4 + 4 + 4 = 12 (tiga kelompok berisi 4).",
        steps: [
          "Pahami: a × b = b dijumlahkan sebanyak a kali",
          "Contoh: 3 × 4 = 4 + 4 + 4 = 12",
          "Contoh: 5 × 2 = 2 + 2 + 2 + 2 + 2 = 10",
          "Latih tabel perkalian 1-5 terlebih dahulu"
        ],
        examples: [
          { question: "3 × 4 = ?", answer: "12 (4+4+4)" },
          { question: "2 × 6 = ?", answer: "12 (6+6)" },
          { question: "4 × 3 = ?", answer: "12 (3+3+3+3)" },
          { question: "5 × 5 = ?", answer: "25 (5+5+5+5+5)" }
        ],
        tip: "Perkalian bersifat komutatif: 3×4 = 4×3 = 12. Gunakan sifat ini untuk mempermudah!"
      })
    },
    {
      levelId: levelMap["SD1"],
      title: "Perkalian dengan Angka 5",
      description: "Teknik cepat perkalian dengan angka 5",
      lessonType: "multiplication",
      orderIndex: 11,
      pointsReward: 30,
      content: JSON.stringify({
        explanation: "Perkalian dengan 5 sangat mudah! Gunakan trik: kalikan dengan 10 lalu bagi 2. Atau: jika angkanya genap, hasilnya adalah angka ÷ 2 diikuti 0. Jika ganjil, hasilnya adalah (angka-1) ÷ 2 diikuti 5.",
        steps: [
          "Trik 1: n × 5 = (n × 10) ÷ 2",
          "Contoh: 6 × 5 = (6 × 10) ÷ 2 = 60 ÷ 2 = 30",
          "Trik 2 (angka genap): 8 × 5 → 8÷2 = 4 → hasil = 40",
          "Trik 3 (angka ganjil): 7 × 5 → (7-1)÷2 = 3 → hasil = 35"
        ],
        examples: [
          { question: "3 × 5 = ?", answer: "15" },
          { question: "6 × 5 = ?", answer: "30" },
          { question: "7 × 5 = ?", answer: "35" },
          { question: "9 × 5 = ?", answer: "45" }
        ],
        tip: "Hafal: semua hasil perkalian 5 selalu berakhir dengan 0 atau 5!"
      })
    },
    {
      levelId: levelMap["SD1"],
      title: "Pembagian Dasar: Konsep Pengurangan Berulang",
      description: "Memahami pembagian sebagai pengurangan berulang",
      lessonType: "division",
      orderIndex: 12,
      pointsReward: 30,
      content: JSON.stringify({
        explanation: "Pembagian adalah kebalikan dari perkalian. 12 ÷ 4 artinya: berapa kali kita bisa mengurangi 4 dari 12? Jawabannya 3 kali, jadi 12 ÷ 4 = 3.",
        steps: [
          "Pahami: a ÷ b = berapa kali b bisa dikurangi dari a",
          "Contoh: 12 ÷ 4 → 12-4=8, 8-4=4, 4-4=0 → 3 kali → hasilnya 3",
          "Cara cepat: gunakan tabel perkalian terbalik",
          "Jika 3 × 4 = 12, maka 12 ÷ 4 = 3"
        ],
        examples: [
          { question: "12 ÷ 4 = ?", answer: "3" },
          { question: "15 ÷ 5 = ?", answer: "3" },
          { question: "20 ÷ 4 = ?", answer: "5" },
          { question: "18 ÷ 3 = ?", answer: "6" }
        ],
        tip: "Pembagian dan perkalian adalah pasangan! Jika hafal perkalian, pembagian jadi mudah."
      })
    },

    // ── SD2: Perkalian 6-9 dengan Jari ────────────────────────────────
    {
      levelId: levelMap["SD2"],
      title: "Perkalian Angka 6-9 dengan Metode Jari",
      description: "Teknik perkalian angka 6-9 menggunakan kedua tangan",
      lessonType: "multiplication",
      orderIndex: 10,
      pointsReward: 40,
      content: JSON.stringify({
        explanation: "Metode Jari Aljabar untuk perkalian 6-9: Tangan kiri = angka pertama, tangan kanan = angka kedua. Jari yang 'naik' (terbuka) = jari di atas 5. Hitung: (jari naik kiri + jari naik kanan) × 10 + (jari turun kiri × jari turun kanan).",
        steps: [
          "Contoh: 7 × 8",
          "Tangan kiri (7): 7-5 = 2 jari naik, 3 jari turun",
          "Tangan kanan (8): 8-5 = 3 jari naik, 2 jari turun",
          "Puluhan: (2+3) × 10 = 50",
          "Satuan: 3 × 2 = 6",
          "Hasil: 50 + 6 = 56 ✓"
        ],
        examples: [
          { a: 6, b: 6 },
          { a: 7, b: 8 },
          { a: 8, b: 9 },
          { a: 9, b: 9 }
        ],
        tip: "Rumus: (jari_naik_kiri + jari_naik_kanan) × 10 + (jari_turun_kiri × jari_turun_kanan)"
      })
    },
    {
      levelId: levelMap["SD2"],
      title: "Pembagian dengan Jari Aljabar",
      description: "Teknik pembagian menggunakan metode jari",
      lessonType: "division",
      orderIndex: 11,
      pointsReward: 40,
      content: JSON.stringify({
        explanation: "Pembagian Jari Aljabar: Tangan kiri menunjukkan pembagi, tangan kanan menunjukkan hasil. Contoh: 64 ÷ 8 = 8. Tangan kiri tunjukkan 8 (pembagi), tangan kanan tunjukkan 8 (hasil).",
        steps: [
          "Langkah 1: Tangan kiri = pembagi (angka yang membagi)",
          "Langkah 2: Cari hasil dengan mengingat tabel perkalian",
          "Langkah 3: Tangan kanan = hasil pembagian",
          "Contoh: 64 ÷ 8 → kiri=8, kanan=8 (karena 8×8=64)"
        ],
        examples: [
          { question: "64 ÷ 8 = ?", answer: "8" },
          { question: "49 ÷ 7 = ?", answer: "7" },
          { question: "56 ÷ 7 = ?", answer: "8" },
          { question: "72 ÷ 9 = ?", answer: "8" }
        ],
        tip: "Kunci pembagian: hafal tabel perkalian! Pembagian hanyalah perkalian yang dibalik."
      })
    },

    // ── SD3: KPK dan FPB ──────────────────────────────────────────────
    {
      levelId: levelMap["SD3"],
      title: "Apa itu KPK dan FPB?",
      description: "Mengenal Kelipatan Persekutuan Terkecil dan Faktor Persekutuan Terbesar",
      lessonType: "mixed",
      orderIndex: 10,
      pointsReward: 35,
      content: JSON.stringify({
        explanation: "KPK (Kelipatan Persekutuan Terkecil) adalah bilangan terkecil yang menjadi kelipatan dari dua bilangan atau lebih. FPB (Faktor Persekutuan Terbesar) adalah bilangan terbesar yang dapat membagi habis dua bilangan atau lebih.",
        steps: [
          "Kelipatan: hasil perkalian suatu bilangan dengan 1, 2, 3, ...",
          "Kelipatan 3: 3, 6, 9, 12, 15, 18, ...",
          "Kelipatan 4: 4, 8, 12, 16, 20, 24, ...",
          "KPK dari 3 dan 4 = 12 (kelipatan persekutuan terkecil)",
          "Faktor 12: 1, 2, 3, 4, 6, 12",
          "Faktor 18: 1, 2, 3, 6, 9, 18",
          "FPB dari 12 dan 18 = 6 (faktor persekutuan terbesar)"
        ],
        examples: [
          { question: "KPK dari 4 dan 6 = ?", answer: "12" },
          { question: "FPB dari 12 dan 18 = ?", answer: "6" },
          { question: "KPK dari 3 dan 5 = ?", answer: "15" },
          { question: "FPB dari 8 dan 12 = ?", answer: "4" }
        ],
        tip: "KPK = untuk menyamakan penyebut pecahan. FPB = untuk menyederhanakan pecahan."
      })
    },
    {
      levelId: levelMap["SD3"],
      title: "Metode Faktorisasi Prima untuk KPK dan FPB",
      description: "Cara mencari KPK dan FPB menggunakan faktorisasi prima",
      lessonType: "mixed",
      orderIndex: 11,
      pointsReward: 35,
      content: JSON.stringify({
        explanation: "Faktorisasi prima adalah cara memecah bilangan menjadi perkalian bilangan prima. Bilangan prima: 2, 3, 5, 7, 11, 13, ...",
        steps: [
          "Langkah 1: Faktorkan setiap bilangan menjadi faktor prima",
          "Contoh: 12 = 2² × 3, dan 18 = 2 × 3²",
          "Untuk KPK: ambil SEMUA faktor prima dengan pangkat TERTINGGI",
          "KPK(12,18) = 2² × 3² = 4 × 9 = 36",
          "Untuk FPB: ambil faktor prima yang SAMA dengan pangkat TERENDAH",
          "FPB(12,18) = 2¹ × 3¹ = 2 × 3 = 6"
        ],
        examples: [
          { question: "KPK dari 12 dan 18 = ?", answer: "36" },
          { question: "FPB dari 12 dan 18 = ?", answer: "6" },
          { question: "KPK dari 8 dan 12 = ?", answer: "24" },
          { question: "FPB dari 24 dan 36 = ?", answer: "12" }
        ],
        tip: "Pohon faktor membantu! Buat pohon faktor untuk setiap bilangan, lalu identifikasi faktor primanya."
      })
    },
    {
      levelId: levelMap["SD3"],
      title: "KPK dan FPB dalam Kehidupan Sehari-hari",
      description: "Penerapan KPK dan FPB dalam soal cerita",
            lessonType: "story_problem",
      orderIndex: 12,
      pointsReward: 35,
      content: JSON.stringify({
        explanation: "KPK digunakan untukk menjadwalkan kejadian berulang. FPB digunakan untuk membagi sesuatu secara merata.",
        steps: [
          "KPK digunakan saat: menjadwalkan pertemuan, menentukan kapan dua kejadian bertepatan",
          "FPB digunakan saat: membagi barang secara merata, menyederhanakan pecahan"
        ],
        examples: [
          { question: "Lampu A menyala setiap 4 menit, Lampu B setiap 6 menit. Kapan keduanya menyala bersamaan?", answer: "KPK(4,6) = 12 menit" },
          { question: "24 apel dan 36 jeruk dibagi rata. Berapa kelompok maksimal?", answer: "FPB(24,36) = 12 kelompok" }
        ],
        story: "Ani les piano setiap 3 hari sekali. Budi les gitar setiap 4 hari sekali. Hari ini keduanya les bersama. Berapa hari lagi mereka akan les bersama lagi? (Jawab: KPK(3,4) = 12 hari)",
        tip: "Kata kunci KPK: 'bersamaan', 'bertepatan', 'sekaligus'. Kata kunci FPB: 'dibagi rata', 'kelompok sama besar'."
      })
    },

    // ── SD3: Bangun Datar ─────────────────────────────────────────────
    {
      levelId: levelMap["SD3"],
      title: "Bangun Datar: Keliling dan Luas",
      description: "Rumus keliling dan luas berbagai bangun datar",
      lessonType: "geometry",
      orderIndex: 13,
      pointsReward: 35,
      content: JSON.stringify({
        explanation: "Bangun datar adalah bentuk 2 dimensi. Keliling = panjang garis luar. Luas = besar daerah yang dibatasi.",
        steps: [
          "Persegi: Keliling = 4×s, Luas = s×s",
          "Persegi Panjang: Keliling = 2×(p+l), Luas = p×l",
          "Segitiga: Keliling = a+b+c, Luas = ½×alas×tinggi",
          "Lingkaran: Keliling = 2×π×r, Luas = π×r²",
          "Trapesium: Keliling = a+b+c+d, Luas = ½×(a+b)×t",
          "Jajar Genjang: Keliling = 2×(a+b), Luas = alas×tinggi"
        ],
        examples: [
          { question: "Persegi sisi 12 cm: Keliling = ?", answer: "48 cm" },
          { question: "Persegi sisi 12 cm: Luas = ?", answer: "144 cm²" },
          { question: "Persegi panjang 8×5 cm: Luas = ?", answer: "40 cm²" },
          { question: "Segitiga alas 6 cm, tinggi 4 cm: Luas = ?", answer: "12 cm²" }
        ],
        tip: "Ingat: Keliling = mengelilingi (garis luar), Luas = mengisi (daerah dalam)."
      })
    },

    // ── SD4: Satuan Pengukuran ────────────────────────────────────────
    {
      levelId: levelMap["SD4"],
      title: "Satuan Jarak dan Cara Konversinya",
      description: "Memahami satuan jarak dan cara mengkonversi antar satuan",
      lessonType: "measurement",
      orderIndex: 10,
      pointsReward: 40,
      content: JSON.stringify({
        explanation: "Satuan jarak digunakan untuk mengukur panjang atau jarak. Satuan dasar internasional adalah meter (m). Tangga satuan: km → hm → dam → m → dm → cm → mm",
        steps: [
          "Turun 1 tangga = ×10 (kali 10)",
          "Naik 1 tangga = ÷10 (bagi 10)",
          "1 km = 1.000 m",
          "1 m = 100 cm",
          "1 cm = 10 mm",
          "Contoh: 4 km = 4 × 1.000 = 4.000 m"
        ],
        examples: [
          { question: "4 km = ... m", answer: "4.000 m" },
          { question: "250 cm = ... m", answer: "2,5 m" },
          { question: "3,5 m = ... cm", answer: "350 cm" },
          { question: "2 km = ... cm", answer: "200.000 cm" }
        ],
        tip: "Ingat tangga satuan: King Henry Died (km, hm, dam) By Drinking Cold Milk (m, dm, cm, mm)"
      })
    },
    {
      levelId: levelMap["SD4"],
      title: "Satuan Massa dan Cara Konversinya",
      description: "Memahami satuan massa/berat dan cara mengkonversi",
      lessonType: "measurement",
      orderIndex: 11,
      pointsReward: 40,
      content: JSON.stringify({
        explanation: "Satuan massa digunakan untuk mengukur banyaknya zat dalam suatu benda. Satuan dasar internasional adalah kilogram (kg). Tangga satuan: kg → hg → dag → g → dg → cg → mg",
        steps: [
          "Turun 1 tangga = ×10",
          "Naik 1 tangga = ÷10",
          "1 kg = 1.000 g",
          "1 g = 1.000 mg",
          "1 ton = 1.000 kg",
          "Contoh: 2,5 kg = 2.500 g"
        ],
        examples: [
          { question: "3 kg = ... g", answer: "3.000 g" },
          { question: "500 g = ... kg", answer: "0,5 kg" },
          { question: "2 ton = ... kg", answer: "2.000 kg" },
          { question: "750 mg = ... g", answer: "0,75 g" }
        ],
        tip: "Dalam kehidupan sehari-hari: berat badan dalam kg, berat buah dalam g, obat dalam mg."
      })
    },

    // ── SD4: Statistik Dasar ──────────────────────────────────────────
    {
      levelId: levelMap["SD4"],
      title: "Statistik Dasar: Mean, Median, Modus",
      description: "Mengenal dan menghitung mean, median, dan modus",
      lessonType: "mixed",
      orderIndex: 12,
      pointsReward: 40,
      content: JSON.stringify({
        explanation: "Statistik adalah ilmu mengumpulkan, menyusun, dan menganalisis data. Tiga ukuran penting: Mean (rata-rata), Median (nilai tengah), Modus (nilai yang sering muncul).",
        steps: [
          "Mean = jumlah semua data ÷ banyak data",
          "Median = nilai tengah setelah data diurutkan",
          "Modus = nilai yang paling sering muncul",
          "Contoh data: 3, 5, 7, 5, 8, 5, 9",
          "Mean = (3+5+7+5+8+5+9) ÷ 7 = 42 ÷ 7 = 6",
          "Median: urutkan → 3,5,5,5,7,8,9 → tengah = 5",
          "Modus = 5 (muncul 3 kali)"
        ],
        examples: [
          { question: "Data: 4,6,8,6,2. Mean = ?", answer: "26÷5 = 5,2" },
          { question: "Data: 2,4,6,8,10. Median = ?", answer: "6" },
          { question: "Data: 1,2,2,3,4,2. Modus = ?", answer: "2" }
        ],
        tip: "Mean = rata-rata, Median = tengah, Modus = sering. Ingat: 3M!"
      })
    },

    // ── SD5: Pecahan ──────────────────────────────────────────────────
    {
      levelId: levelMap["SD5"],
      title: "Pecahan: Konsep dan Operasi Dasar",
      description: "Memahami pecahan dan cara melakukan operasi hitung",
      lessonType: "fraction",
      orderIndex: 10,
      pointsReward: 45,
      content: JSON.stringify({
        explanation: "Pecahan adalah bagian dari keseluruhan. Ditulis sebagai a/b dimana a = pembilang (bagian yang diambil) dan b = penyebut (jumlah bagian keseluruhan).",
        steps: [
          "Penjumlahan/Pengurangan: samakan penyebut terlebih dahulu",
          "Perkalian: kalikan pembilang × pembilang, penyebut × penyebut",
          "Pembagian: balik pecahan kedua lalu kalikan",
          "Menyederhanakan: bagi pembilang dan penyebut dengan FPB-nya",
          "Contoh: 1/2 + 1/3 = 3/6 + 2/6 = 5/6"
        ],
        examples: [
          { question: "1/2 + 1/3 = ?", answer: "5/6" },
          { question: "3/4 × 2/3 = ?", answer: "6/12 = 1/2" },
          { question: "2/3 ÷ 1/4 = ?", answer: "2/3 × 4/1 = 8/3" },
          { question: "Sederhanakan 6/8 = ?", answer: "3/4" }
        ],
        tip: "Trik mengurutkan pecahan beda penyebut: tambahkan 0 pada pembilang, bagi dengan penyebut, bandingkan hasilnya."
      })
    },
    {
      levelId: levelMap["SD5"],
      title: "Pecahan, Desimal, dan Persen",
      description: "Mengkonversi antara pecahan, desimal, dan persen",
      lessonType: "fraction",
      orderIndex: 11,
      pointsReward: 45,
      content: JSON.stringify({
        explanation: "Pecahan, desimal, dan persen adalah tiga cara berbeda untuk menyatakan nilai yang sama. Persen artinya 'per seratus'.",
        steps: [
          "Pecahan ke persen: ubah penyebut menjadi 100, atau kalikan dengan 100%",
          "Metode SMART: hafal pasangan 100 (5→20, 4→25, 20→5, 25→4, dst)",
          "Persen ke desimal: bagi dengan 100",
          "Desimal ke persen: kalikan dengan 100",
          "Contoh: 3/5 = 3 × 20 / 100 = 60%"
        ],
        examples: [
          { question: "3/4 = ... %", answer: "75%" },
          { question: "0,35 = ... %", answer: "35%" },
          { question: "60% = ... (desimal)", answer: "0,6" },
          { question: "1/5 = ... %", answer: "20%" }
        ],
        tip: "Pasangan 100 yang sering dipakai: 2→50, 4→25, 5→20, 10→10, 20→5, 25→4, 50→2"
      })
    },

    // ── SD5: Metode Vedic & Trik Cepat ───────────────────────────────
    {
      levelId: levelMap["SD5"],
      title: "Trik Cepat: Perkalian dengan 11",
      description: "Cara kilat mengalikan angka dua digit dengan 11",
      lessonType: "multiplication",
      orderIndex: 12,
      pointsReward: 50,
      content: JSON.stringify({
        explanation: "Trik 'Pisahkan dan Sisipkan': untuk mengalikan angka dua digit dengan 11, jumlahkan kedua angkanya dan letakkan di tengah!",
        steps: [
          "Contoh: 25 × 11",
          "Pisahkan: 2 _ 5",
          "Jumlahkan: 2 + 5 = 7",
          "Sisipkan di tengah: 2 7 5",
          "Hasil: 275 ✓",
          "Jika jumlah > 9: simpan puluhan ke digit kiri",
          "Contoh: 87 × 11 → 8+7=15 → 8(+1) 5 7 = 957"
        ],
        examples: [
          { question: "25 × 11 = ?", answer: "275" },
          { question: "43 × 11 = ?", answer: "473" },
          { question: "36 × 11 = ?", answer: "396" },
          { question: "87 × 11 = ?", answer: "957" }
        ],
        tip: "Pisahkan - Jumlahkan - Sisipkan. Tiga langkah mudah untuk perkalian 11!"
      })
    },
    {
      levelId: levelMap["SD5"],
      title: "Trik Cepat: Kuadrat Angka Berakhiran 5",
      description: "Cara kilat menghitung kuadrat angka yang berakhiran 5",
      lessonType: "multiplication",
      orderIndex: 13,
      pointsReward: 50,
      content: JSON.stringify({
        explanation: "Trik Super: Menguadratkan angka seperti 35, 75, atau 105 hanya dalam 2 detik! Kalikan angka di depan 5 dengan angka berikutnya, lalu tambahkan 25 di belakang.",
        steps: [
          "Contoh: 75²",
          "Ambil angka di depan 5: yaitu 7",
          "Kalikan dengan angka berikutnya: 7 × 8 = 56",
          "Tambahkan 25 di belakang: 5625",
          "Hasil: 75² = 5625 ✓",
          "Contoh: 35² → 3×4=12 → 1225",
          "Contoh: 45² → 4×5=20 → 2025"
        ],
        examples: [
          { question: "35² = ?", answer: "1225" },
          { question: "45² = ?", answer: "2025" },
          { question: "65² = ?", answer: "4225" },
          { question: "75² = ?", answer: "5625" }
        ],
        tip: "Rumus: (n5)² = n×(n+1) diikuti 25. Contoh: 85² = 8×9 = 72, hasil = 7225"
      })
    },
    {
      levelId: levelMap["SD5"],
      title: "Metode Vedic: Perkalian 2 Digit",
      description: "Teknik perkalian cepat dua digit menggunakan metode Vedic",
      lessonType: "multiplication",
      orderIndex: 14,
      pointsReward: 50,
      content: JSON.stringify({
        explanation: "Metode Vedic menggunakan pola silang untuk perkalian. Untuk 2 digit × 2 digit: kalikan satuan × satuan, lalu silang (satuan × puluhan + puluhan × satuan), lalu puluhan × puluhan.",
        steps: [
          "Contoh: 23 × 12",
          "Langkah 1 (satuan): 3 × 2 = 6",
          "Langkah 2 (silang): (2×2) + (3×1) = 4+3 = 7",
          "Langkah 3 (puluhan): 2 × 1 = 2",
          "Susun dari kanan: 2 | 7 | 6 = 276",
          "Jika ada yang > 9, simpan ke posisi berikutnya"
        ],
        examples: [
          { question: "23 × 12 = ?", answer: "276" },
          { question: "34 × 21 = ?", answer: "714" },
          { question: "45 × 13 = ?", answer: "585" },
          { question: "52 × 24 = ?", answer: "1248" }
        ],
        tip: "Metode Vedic: Kanan-Silang-Kiri. Latih dengan angka kecil dulu sebelum ke angka besar!"
      })
    },
    {
      levelId: levelMap["SD5"],
      title: "Penjumlahan dan Pengurangan Cepat",
      description: "Teknik menghitung penjumlahan dan pengurangan dengan cepat",
      lessonType: "addition",
      orderIndex: 15,
      pointsReward: 45,
      content: JSON.stringify({
        explanation: "Teknik penjumlahan kiri ke kanan: jumlahkan puluhan dulu, baru satuan. Ini lebih cepat dari cara konvensional kanan ke kiri.",
        steps: [
          "Penjumlahan kiri ke kanan: 47 + 35",
          "Puluhan dulu: 40 + 30 = 70",
          "Satuan: 70 + 7 = 77, lalu 77 + 5 = 82",
          "Pengurangan dari angka berpangkat 10 (trik nol):",
          "1000 - 368: semua digit kecuali terakhir dikurangi 9, digit terakhir dikurangi 10",
          "1000 - 368: 9-3=6, 9-6=3, 10-8=2 → hasil: 632"
        ],
        examples: [
          { question: "47 + 35 = ?", answer: "82" },
          { question: "1000 - 368 = ?", answer: "632" },
          { question: "10000 - 4567 = ?", answer: "5433" },
          { question: "63 + 48 = ?", answer: "111" }
        ],
        tip: "Kiri ke kanan lebih alami untuk otak! Coba latih setiap hari selama 5 menit."
      })
    }
  ];

  console.log(`Inserting ${newLessons.length} new lessons from PPT...`);

  let inserted = 0;
  for (const lesson of newLessons) {
    if (!lesson.levelId) {
      console.warn(`Skipping lesson "${lesson.title}" - level not found`);
      continue;
    }
    try {
      await conn.execute(
        `INSERT INTO lessons (levelId, title, description, lessonType, orderIndex, pointsReward, content, isActive)
         VALUES (?, ?, ?, ?, ?, ?, ?, 1)`,
        [lesson.levelId, lesson.title, lesson.description, lesson.lessonType, lesson.orderIndex, lesson.pointsReward, lesson.content]
      );
      inserted++;
    } catch (err) {
      console.error(`Failed to insert "${lesson.title}":`, err.message);
    }
  }

  console.log(`✓ Inserted ${inserted} lessons from PPT`);

  // Verify
  const [counts] = await conn.execute(
    "SELECT l.code, COUNT(ls.id) as lesson_count FROM levels l LEFT JOIN lessons ls ON l.id = ls.levelId GROUP BY l.id, l.code ORDER BY l.id"
  );
  console.log("\nLesson counts per level:");
  for (const row of counts) {
    console.log(`  ${row.code}: ${row.lesson_count} lessons`);
  }

  await conn.end();
  console.log("\nDone!");
}

main().catch(err => { console.error(err); process.exit(1); });
