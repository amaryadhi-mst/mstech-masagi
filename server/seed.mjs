import mysql from "mysql2/promise";

const DATABASE_URL = process.env.DATABASE_URL;
if (!DATABASE_URL) { console.error("DATABASE_URL not set"); process.exit(1); }

const connection = await mysql.createConnection(DATABASE_URL);

function makeOptions(correct, count = 4) {
  const opts = new Set([correct]);
  let attempts = 0;
  while (opts.size < count && attempts < 50) {
    attempts++;
    const offset = Math.floor(Math.random() * 8) - 4;
    const v = correct + offset;
    if (v >= 0 && v !== correct) opts.add(v);
  }
  while (opts.size < count) opts.add(correct + opts.size);
  return JSON.stringify([...opts].sort(() => Math.random() - 0.5));
}

const levelsData = [
  { code: "TK1", name: "TK1 - Mengenal Angka 1-5", description: "Belajar mengenal dan menghitung angka 1 sampai 5 menggunakan jari tangan kiri", targetAge: "4-5 tahun", duration: "1-2 minggu", orderIndex: 1, maxNumber: 5, color: "#f59e0b", icon: "🌟", topics: JSON.stringify(["Mengenal angka 1-5", "Formasi jari 1-5", "Menghitung benda"]) },
  { code: "TK2", name: "TK2 - Mengenal Angka 6-10", description: "Belajar mengenal angka 6 sampai 10 menggunakan kedua tangan", targetAge: "5-6 tahun", duration: "1-2 minggu", orderIndex: 2, maxNumber: 10, color: "#10b981", icon: "🌈", topics: JSON.stringify(["Mengenal angka 6-10", "Formasi jari 6-10", "Penjumlahan sederhana"]) },
  { code: "TK3", name: "TK3 - Penjumlahan Dasar", description: "Belajar penjumlahan angka 1-10 menggunakan metode jari", targetAge: "5-6 tahun", duration: "2-3 minggu", orderIndex: 3, maxNumber: 10, color: "#3b82f6", icon: "➕", topics: JSON.stringify(["Penjumlahan 1-10", "Penjumlahan dengan jari", "Soal cerita sederhana"]) },
  { code: "SD1", name: "SD1 - Penjumlahan 1-20", description: "Penjumlahan angka hingga 20 dengan metode jari aljabar", targetAge: "6-7 tahun", duration: "2-3 minggu", orderIndex: 4, maxNumber: 20, color: "#8b5cf6", icon: "🔢", topics: JSON.stringify(["Penjumlahan 1-20", "Pengurangan 1-20", "Soal cerita"]) },
  { code: "SD2", name: "SD2 - Operasi Bilangan 1-50", description: "Penjumlahan dan pengurangan bilangan 1-50", targetAge: "7-8 tahun", duration: "3-4 minggu", orderIndex: 5, maxNumber: 50, color: "#ec4899", icon: "🧮", topics: JSON.stringify(["Penjumlahan 1-50", "Pengurangan 1-50", "Soal cerita lanjutan"]) },
  { code: "SD3", name: "SD3 - Perkalian Jari 6-9", description: "Perkalian 6-9 menggunakan metode dua tangan yang ajaib!", targetAge: "8-9 tahun", duration: "3-4 minggu", orderIndex: 6, maxNumber: 81, color: "#f97316", icon: "✖️", topics: JSON.stringify(["Perkalian 6-9", "Metode dua tangan", "Tabel perkalian"]) },
  { code: "SD4", name: "SD4 - Perkalian & Pembagian", description: "Perkalian dan pembagian bilangan dengan metode jari lanjutan", targetAge: "9-10 tahun", duration: "4-5 minggu", orderIndex: 7, maxNumber: 100, color: "#06b6d4", icon: "🔄", topics: JSON.stringify(["Perkalian lengkap", "Pembagian dasar", "Soal campuran"]) },
  { code: "SD5", name: "SD5 - Operasi Campuran", description: "Operasi campuran: penjumlahan, pengurangan, perkalian, dan pembagian", targetAge: "10-11 tahun", duration: "4-5 minggu", orderIndex: 8, maxNumber: 100, color: "#dc2626", icon: "🏆", topics: JSON.stringify(["Operasi campuran", "Soal cerita kompleks", "Evaluasi akhir"]) },
];

const lessonsData = [
  { levelId: 1, title: "Mengenal Angka 1 dan 2", description: "Belajar menunjukkan angka 1 dan 2 dengan jari", lessonType: "finger_formation", orderIndex: 1, pointsReward: 10, content: JSON.stringify({ steps: ["Angka 1: Acungkan jari telunjuk tangan kiri", "Angka 2: Acungkan jari telunjuk dan jari tengah", "Latih bergantian!"] }) },
  { levelId: 1, title: "Mengenal Angka 3 dan 4", description: "Belajar menunjukkan angka 3 dan 4 dengan jari", lessonType: "finger_formation", orderIndex: 2, pointsReward: 10, content: JSON.stringify({ steps: ["Angka 3: Acungkan 3 jari (telunjuk, tengah, manis)", "Angka 4: Acungkan 4 jari (semua kecuali ibu jari)", "Latih bergantian!"] }) },
  { levelId: 1, title: "Mengenal Angka 5", description: "Belajar menunjukkan angka 5 dengan jari", lessonType: "finger_formation", orderIndex: 3, pointsReward: 10, content: JSON.stringify({ steps: ["Angka 5: Buka semua jari tangan kiri", "Hitung jari satu per satu", "Latih berulang-ulang!"] }) },
  { levelId: 1, title: "Menghitung Benda 1-5", description: "Latihan menghitung benda menggunakan jari", lessonType: "intro", orderIndex: 4, pointsReward: 15, content: JSON.stringify({ steps: ["Hitung benda di sekitarmu", "Tunjukkan dengan jari berapa jumlahnya", "Cocokkan angka dengan benda"] }) },
  { levelId: 2, title: "Mengenal Angka 6 dan 7", description: "Belajar angka 6 dan 7 dengan dua tangan", lessonType: "finger_formation", orderIndex: 1, pointsReward: 10, content: JSON.stringify({ steps: ["Angka 6: 5 jari kiri + 1 jari kanan (telunjuk)", "Angka 7: 5 jari kiri + 2 jari kanan", "Latih dengan kedua tangan!"] }) },
  { levelId: 2, title: "Mengenal Angka 8 dan 9", description: "Belajar angka 8 dan 9 dengan dua tangan", lessonType: "finger_formation", orderIndex: 2, pointsReward: 10, content: JSON.stringify({ steps: ["Angka 8: 5 jari kiri + 3 jari kanan", "Angka 9: 5 jari kiri + 4 jari kanan", "Latih dengan kedua tangan!"] }) },
  { levelId: 2, title: "Mengenal Angka 10", description: "Belajar angka 10 dengan semua jari", lessonType: "finger_formation", orderIndex: 3, pointsReward: 10, content: JSON.stringify({ steps: ["Angka 10: Buka semua 10 jari!", "Hitung satu per satu", "Latih berulang!"] }) },
  { levelId: 2, title: "Menghitung Benda 6-10", description: "Latihan menghitung benda 6-10", lessonType: "intro", orderIndex: 4, pointsReward: 15, content: JSON.stringify({ steps: ["Hitung benda 6-10 di sekitarmu", "Tunjukkan dengan jari berapa jumlahnya"] }) },
  { levelId: 3, title: "Penjumlahan dengan Jari (1-5)", description: "Belajar menjumlahkan angka 1-5 dengan jari", lessonType: "addition", orderIndex: 1, pointsReward: 15, content: JSON.stringify({ steps: ["Tunjukkan angka pertama dengan jari", "Tambahkan jari sesuai angka kedua", "Hitung total jari yang teracung"] }) },
  { levelId: 3, title: "Penjumlahan dengan Jari (6-10)", description: "Belajar menjumlahkan angka hingga 10", lessonType: "addition", orderIndex: 2, pointsReward: 15, content: JSON.stringify({ steps: ["Gunakan kedua tangan", "Tunjukkan angka pertama", "Tambahkan angka kedua"] }) },
  { levelId: 3, title: "Soal Cerita Penjumlahan", description: "Latihan soal cerita penjumlahan sederhana", lessonType: "story_problem", orderIndex: 3, pointsReward: 20, content: JSON.stringify({ steps: ["Baca soal dengan teliti", "Tentukan angka yang dijumlahkan", "Gunakan jari untuk menghitung"] }) },
  { levelId: 4, title: "Penjumlahan Bilangan 11-20", description: "Penjumlahan bilangan hingga 20", lessonType: "addition", orderIndex: 1, pointsReward: 15, content: JSON.stringify({ steps: ["Gunakan konsep puluhan dan satuan", "Jumlahkan satuan terlebih dahulu", "Tambahkan puluhan"] }) },
  { levelId: 4, title: "Pengurangan Bilangan 1-20", description: "Pengurangan bilangan hingga 20", lessonType: "subtraction", orderIndex: 2, pointsReward: 15, content: JSON.stringify({ steps: ["Tunjukkan angka pertama dengan jari", "Lipat jari sesuai angka yang dikurangi", "Hitung jari yang tersisa"] }) },
  { levelId: 4, title: "Soal Cerita Campuran", description: "Soal cerita penjumlahan dan pengurangan", lessonType: "story_problem", orderIndex: 3, pointsReward: 20, content: JSON.stringify({ steps: ["Baca soal dengan teliti", "Tentukan operasi yang digunakan", "Hitung dengan jari"] }) },
  { levelId: 5, title: "Penjumlahan Bilangan 21-50", description: "Penjumlahan bilangan hingga 50", lessonType: "addition", orderIndex: 1, pointsReward: 20, content: JSON.stringify({ steps: ["Gunakan metode puluhan", "Jumlahkan puluhan dulu", "Kemudian jumlahkan satuan"] }) },
  { levelId: 5, title: "Pengurangan Bilangan 21-50", description: "Pengurangan bilangan hingga 50", lessonType: "subtraction", orderIndex: 2, pointsReward: 20, content: JSON.stringify({ steps: ["Kurangi puluhan dulu", "Kemudian kurangi satuan", "Gabungkan hasilnya"] }) },
  { levelId: 5, title: "Soal Cerita Lanjutan", description: "Soal cerita dengan bilangan besar", lessonType: "story_problem", orderIndex: 3, pointsReward: 25, content: JSON.stringify({ steps: ["Baca soal dengan teliti", "Identifikasi operasi", "Hitung langkah demi langkah"] }) },
  { levelId: 6, title: "Perkalian Jari: Konsep Dasar", description: "Memahami konsep perkalian 6-9 dengan dua tangan", lessonType: "multiplication", orderIndex: 1, pointsReward: 25, content: JSON.stringify({ steps: ["Lipat jari sesuai angka (6=1 jari, 7=2 jari, dst)", "Hitung jari yang terlipat = puluhan", "Kalikan jari yang tidak terlipat = satuan", "Jumlahkan puluhan dan satuan"] }) },
  { levelId: 6, title: "Perkalian 6x6 sampai 6x9", description: "Latihan perkalian dengan angka 6", lessonType: "multiplication", orderIndex: 2, pointsReward: 25, content: JSON.stringify({ steps: ["Tangan kiri: 1 jari terlipat (6)", "Tangan kanan: 1 jari terlipat (6)", "Puluhan: (1+1)x10=20", "Satuan: 4x4=16", "Hasil: 20+16=36"] }) },
  { levelId: 6, title: "Perkalian 7x7 sampai 9x9", description: "Latihan perkalian angka 7-9", lessonType: "multiplication", orderIndex: 3, pointsReward: 30, content: JSON.stringify({ steps: ["Terapkan metode yang sama", "Hitung jari terlipat (puluhan)", "Hitung jari tidak terlipat (satuan)", "Jumlahkan hasilnya"] }) },
  { levelId: 7, title: "Perkalian Lengkap 1-10", description: "Perkalian semua angka 1-10", lessonType: "multiplication", orderIndex: 1, pointsReward: 25, content: JSON.stringify({ steps: ["Hafal tabel perkalian", "Gunakan metode jari untuk 6-9", "Latihan soal campuran"] }) },
  { levelId: 7, title: "Pembagian Dasar", description: "Konsep pembagian sebagai kebalikan perkalian", lessonType: "division", orderIndex: 2, pointsReward: 25, content: JSON.stringify({ steps: ["Pembagian adalah kebalikan perkalian", "Jika 6x7=42, maka 42÷6=7", "Gunakan tabel perkalian untuk membantu"] }) },
  { levelId: 7, title: "Soal Campuran Perkalian-Pembagian", description: "Soal campuran perkalian dan pembagian", lessonType: "mixed", orderIndex: 3, pointsReward: 30, content: JSON.stringify({ steps: ["Identifikasi operasi", "Kerjakan dari kiri ke kanan", "Periksa kembali jawaban"] }) },
  { levelId: 8, title: "Operasi Campuran Dasar", description: "Penjumlahan, pengurangan, perkalian, pembagian", lessonType: "mixed", orderIndex: 1, pointsReward: 30, content: JSON.stringify({ steps: ["Kerjakan perkalian/pembagian dulu", "Kemudian penjumlahan/pengurangan", "Gunakan aturan BODMAS"] }) },
  { levelId: 8, title: "Soal Cerita Kompleks", description: "Soal cerita dengan operasi campuran", lessonType: "story_problem", orderIndex: 2, pointsReward: 35, content: JSON.stringify({ steps: ["Baca soal dengan teliti", "Buat persamaan matematika", "Selesaikan langkah demi langkah"] }) },
  { levelId: 8, title: "Evaluasi Akhir", description: "Persiapan ujian akhir semua materi", lessonType: "mixed", orderIndex: 3, pointsReward: 40, content: JSON.stringify({ steps: ["Review semua materi", "Latihan soal campuran", "Persiapkan diri untuk ujian"] }) },
];

const exercisesData = [];
// TK1 practice
[[1,2],[2,3],[1,3],[2,2],[1,4],[3,1],[2,1],[1,1],[3,2],[4,1]].forEach(([a,b],i) => {
  exercisesData.push([1,"addition",`${a} + ${b} = ?`,a,b,"+",a+b,makeOptions(a+b),`Tunjukkan ${a} jari, lalu tambah ${b} jari lagi`,null,"easy",0,i+1]);
});
[[1,2],[2,2],[3,1],[1,3],[2,3]].forEach(([a,b],i) => {
  exercisesData.push([1,"addition",`${a} + ${b} = ?`,a,b,"+",a+b,makeOptions(a+b),null,null,"easy",1,i+1]);
});
// TK2 practice
[[5,1],[5,2],[5,3],[5,4],[5,5],[6,1],[7,2],[8,1],[6,2],[7,1]].forEach(([a,b],i) => {
  exercisesData.push([2,"addition",`${a} + ${b} = ?`,a,b,"+",a+b,makeOptions(a+b),`Gunakan kedua tangan: ${a} jari kiri + ${b} jari kanan`,null,"easy",0,i+1]);
});
[[5,2],[6,1],[5,4],[7,2],[5,3]].forEach(([a,b],i) => {
  exercisesData.push([2,"addition",`${a} + ${b} = ?`,a,b,"+",a+b,makeOptions(a+b),null,null,"easy",1,i+1]);
});
// TK3 practice
[[3,4],[5,3],[4,4],[6,2],[7,1],[5,4],[3,6],[4,5],[2,8],[1,9]].forEach(([a,b],i) => {
  exercisesData.push([3,"addition",`${a} + ${b} = ?`,a,b,"+",a+b,makeOptions(a+b),null,null,"easy",0,i+1]);
});
[["Budi punya 3 kelereng. Ani memberi 4 kelereng. Berapa kelereng Budi sekarang?",7,3,4],
 ["Ada 5 burung di pohon. Datang lagi 2 burung. Berapa burung sekarang?",7,5,2],
 ["Ibu membeli 4 apel dan 3 jeruk. Berapa buah semuanya?",7,4,3]].forEach(([q,a,o1,o2],i) => {
  exercisesData.push([3,"story_problem",q,o1,o2,"+",a,makeOptions(a),null,q,"medium",0,11+i]);
});
[[4,5],[3,6],[5,4],[6,3],[7,2]].forEach(([a,b],i) => {
  exercisesData.push([3,"addition",`${a} + ${b} = ?`,a,b,"+",a+b,makeOptions(a+b),null,null,"easy",1,i+1]);
});
// SD1 practice
[[8,7],[9,6],[7,8],[11,5],[12,4],[13,3],[9,9],[8,8],[7,9],[6,8]].forEach(([a,b],i) => {
  exercisesData.push([4,"addition",`${a} + ${b} = ?`,a,b,"+",a+b,makeOptions(a+b),null,null,"medium",0,i+1]);
});
[[15,7],[18,9],[20,8],[16,7],[14,6],[12,5],[17,8],[19,11],[13,7],[11,4]].forEach(([a,b],i) => {
  exercisesData.push([4,"subtraction",`${a} - ${b} = ?`,a,b,"-",a-b,makeOptions(a-b),null,null,"medium",0,11+i]);
});
[[9,8],[15,6],[12,7],[18,9],[11,5]].forEach(([a,b],i) => {
  exercisesData.push([4,"addition",`${a} + ${b} = ?`,a,b,"+",a+b,makeOptions(a+b),null,null,"medium",1,i+1]);
});
// SD2 practice
[[23,14],[31,15],[25,18],[42,7],[16,27],[33,12],[28,19],[35,14],[41,8],[22,23]].forEach(([a,b],i) => {
  exercisesData.push([5,"addition",`${a} + ${b} = ?`,a,b,"+",a+b,makeOptions(a+b),null,null,"medium",0,i+1]);
});
[[45,18],[38,19],[50,12],[42,15],[35,17],[48,23],[40,14],[37,18],[44,26],[50,28]].forEach(([a,b],i) => {
  exercisesData.push([5,"subtraction",`${a} - ${b} = ?`,a,b,"-",a-b,makeOptions(a-b),null,null,"medium",0,11+i]);
});
[[24,16],[33,15],[42,8],[27,19],[35,12]].forEach(([a,b],i) => {
  exercisesData.push([5,"addition",`${a} + ${b} = ?`,a,b,"+",a+b,makeOptions(a+b),null,null,"medium",1,i+1]);
});
// SD3 practice
[[6,6],[6,7],[6,8],[6,9],[7,7],[7,8],[7,9],[8,8],[8,9],[9,9]].forEach(([a,b],i) => {
  const hint = `Lipat ${a-5} jari kiri dan ${b-5} jari kanan. Puluhan: ${((a-5)+(b-5))*10}, Satuan: ${(10-a)*(10-b)}`;
  exercisesData.push([6,"multiplication",`${a} × ${b} = ?`,a,b,"×",a*b,makeOptions(a*b),hint,null,"medium",0,i+1]);
});
[[6,8],[7,7],[8,9],[6,9],[7,8]].forEach(([a,b],i) => {
  exercisesData.push([6,"multiplication",`${a} × ${b} = ?`,a,b,"×",a*b,makeOptions(a*b),null,null,"medium",1,i+1]);
});
// SD4 practice
[[3,7],[4,8],[5,9],[6,4],[7,3],[8,4],[9,5],[4,6],[5,7],[6,5]].forEach(([a,b],i) => {
  exercisesData.push([7,"multiplication",`${a} × ${b} = ?`,a,b,"×",a*b,makeOptions(a*b),null,null,"medium",0,i+1]);
});
[[42,6],[56,7],[72,8],[81,9],[48,6],[63,7],[64,8],[45,9],[36,6],[49,7]].forEach(([a,b],i) => {
  exercisesData.push([7,"division",`${a} ÷ ${b} = ?`,a,b,"÷",a/b,makeOptions(a/b),null,null,"hard",0,11+i]);
});
[[5,8],[6,7],[48,6],[63,9],[4,9]].forEach(([a,b],i) => {
  const isMul = i < 2;
  exercisesData.push([7,isMul?"multiplication":"division",isMul?`${a} × ${b} = ?`:`${a} ÷ ${b} = ?`,a,b,isMul?"×":"÷",isMul?a*b:a/b,makeOptions(isMul?a*b:a/b),null,null,"hard",1,i+1]);
});
// SD5 practice
[["12 + 8 × 3 = ?",36],["50 - 6 × 5 = ?",20],["4 × 9 - 12 = ?",24],["7 × 8 - 16 = ?",40],["100 - 8 × 9 = ?",28],["6 × 7 + 8 = ?",50],["48 ÷ 6 + 15 = ?",23],["9 × 9 - 31 = ?",50],["72 ÷ 8 × 3 = ?",27],["5 × 7 + 9 × 2 = ?",53]].forEach(([q,a],i) => {
  exercisesData.push([8,"mixed",q,0,0,"mixed",a,makeOptions(a),null,null,"hard",0,i+1]);
});
[["Pak Budi membeli 6 kotak pensil, masing-masing berisi 8 pensil. Ia memberikan 12 pensil kepada muridnya. Berapa pensil yang tersisa?",36],["Ibu membeli 7 lusin kue (12 per lusin). Kue dijual 9 per bungkus. Berapa bungkus kue yang bisa dijual?",84],["Ada 9 kelompok siswa, masing-masing 8 orang. Mereka duduk di 6 baris kursi. Berapa kursi per baris?",12]].forEach(([q,a],i) => {
  exercisesData.push([8,"story_problem",q,0,0,"mixed",a,makeOptions(a),null,q,"hard",0,11+i]);
});
[["5 × 8 + 20 = ?",60],["72 ÷ 9 + 14 = ?",22],["6 × 7 - 12 = ?",30],["8 × 8 - 24 = ?",40],["9 × 6 + 6 = ?",60]].forEach(([q,a],i) => {
  exercisesData.push([8,"mixed",q,0,0,"mixed",a,makeOptions(a),null,null,"hard",1,i+1]);
});

const badgesData = [
  ["first_level","Langkah Pertama","Selesaikan level pertama","🌟","#fbbf24",50],
  ["perfect_score","Bintang Sempurna","Raih nilai 100 pada ujian","💯","#ef4444",100],
  ["three_levels","Petualang Jari","Selesaikan 3 level","🏃","#3b82f6",75],
  ["all_levels","Master Jari Aljabar","Selesaikan semua level","🏆","#8b5cf6",500],
  ["points_100","Pengumpul Poin","Kumpulkan 100 poin","💰","#10b981",25],
  ["points_500","Jutawan Poin","Kumpulkan 500 poin","💎","#06b6d4",100],
  ["tk1_complete","Lulus TK1","Lulus ujian TK1","🎓","#f59e0b",50],
  ["tk2_complete","Lulus TK2","Lulus ujian TK2","🎓","#10b981",50],
  ["tk3_complete","Lulus TK3","Lulus ujian TK3","🎓","#3b82f6",50],
  ["sd1_complete","Lulus SD1","Lulus ujian SD1","🎓","#8b5cf6",75],
  ["sd2_complete","Lulus SD2","Lulus ujian SD2","🎓","#ec4899",75],
  ["sd3_complete","Lulus SD3","Lulus ujian SD3","🎓","#f97316",100],
  ["sd4_complete","Lulus SD4","Lulus ujian SD4","🎓","#06b6d4",100],
  ["sd5_complete","Lulus SD5","Lulus ujian SD5","🏆","#dc2626",200],
];

const videosData = [
  ["Pengenalan Metode Jari Aljabar","Video pengenalan metode belajar matematika menggunakan jari","https://www.youtube.com/watch?v=dQw4w9WgXcQ","Pengenalan","Semua"],
  ["Tutorial Angka 1-5 dengan Jari","Cara menunjukkan angka 1-5 menggunakan jari tangan","https://www.youtube.com/watch?v=dQw4w9WgXcQ","TK","TK1"],
  ["Tutorial Angka 6-10 dengan Jari","Cara menunjukkan angka 6-10 menggunakan kedua tangan","https://www.youtube.com/watch?v=dQw4w9WgXcQ","TK","TK2"],
  ["Penjumlahan dengan Metode Jari","Tutorial penjumlahan menggunakan metode jari aljabar","https://www.youtube.com/watch?v=dQw4w9WgXcQ","Penjumlahan","TK3"],
  ["Perkalian 6-9 dengan Dua Tangan","Cara ajaib perkalian 6-9 menggunakan dua tangan","https://www.youtube.com/watch?v=dQw4w9WgXcQ","Perkalian","SD3"],
  ["Tips Belajar Matematika untuk Anak","Tips dan trik belajar matematika yang menyenangkan","https://www.youtube.com/watch?v=dQw4w9WgXcQ","Tips","Semua"],
];

console.log("🌱 Seeding database...");
await connection.execute("DELETE FROM exercise_attempts");
await connection.execute("DELETE FROM user_badges");
await connection.execute("DELETE FROM user_progress");
await connection.execute("DELETE FROM exercises");
await connection.execute("DELETE FROM lessons");
await connection.execute("DELETE FROM levels");
await connection.execute("DELETE FROM badges");
await connection.execute("DELETE FROM videos");
console.log("✅ Cleared existing data");

for (const l of levelsData) {
  await connection.execute("INSERT INTO levels (code,name,description,targetAge,duration,orderIndex,maxNumber,topics,color,icon,isActive) VALUES (?,?,?,?,?,?,?,?,?,?,1)",[l.code,l.name,l.description,l.targetAge,l.duration,l.orderIndex,l.maxNumber,l.topics,l.color,l.icon]);
}
console.log(`✅ ${levelsData.length} levels`);

for (const l of lessonsData) {
  await connection.execute("INSERT INTO lessons (levelId,title,description,lessonType,orderIndex,pointsReward,content,isActive) VALUES (?,?,?,?,?,?,?,1)",[l.levelId,l.title,l.description,l.lessonType,l.orderIndex,l.pointsReward,l.content]);
}
console.log(`✅ ${lessonsData.length} lessons`);

for (const [levelId,exerciseType,question,operand1,operand2,operator,correctAnswer,options,hint,storyContext,difficulty,isAssessment,orderIndex] of exercisesData) {
  await connection.execute("INSERT INTO exercises (levelId,exerciseType,question,operand1,operand2,operator,correctAnswer,options,hint,storyContext,difficulty,isAssessment,orderIndex) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)",[levelId,exerciseType,question,operand1,operand2,operator,correctAnswer,options,hint,storyContext,difficulty,isAssessment,orderIndex]);
}
console.log(`✅ ${exercisesData.length} exercises`);

for (const [code,name,description,icon,color,pointsReward] of badgesData) {
  await connection.execute("INSERT INTO badges (code,name,description,icon,color,pointsReward,isActive) VALUES (?,?,?,?,?,?,1)",[code,name,description,icon,color,pointsReward]);
}
console.log(`✅ ${badgesData.length} badges`);

for (const [title,description,youtubeUrl,category,level] of videosData) {
  await connection.execute("INSERT INTO videos (title,description,youtubeUrl,category,level,isActive) VALUES (?,?,?,?,?,1)",[title,description,youtubeUrl,category,level]);
}
console.log(`✅ ${videosData.length} videos`);

console.log("🎉 Seeding complete!");
await connection.end();
process.exit(0);
