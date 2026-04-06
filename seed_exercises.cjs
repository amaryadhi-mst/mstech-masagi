const mysql = require('mysql2/promise');

function makeOptions(correct) {
  const opts = new Set([correct]);
  let attempts = 0;
  while (opts.size < 4 && attempts < 50) {
    attempts++;
    const offset = Math.floor(Math.random() * 8) - 4;
    const v = correct + offset;
    if (v >= 0 && v !== correct) opts.add(v);
  }
  while (opts.size < 4) opts.add(correct + opts.size * 2 + 1);
  return JSON.stringify([...opts].sort(() => Math.random() - 0.5));
}

async function run() {
  const conn = await mysql.createConnection(process.env.DATABASE_URL);
  
  // Lookup level IDs by code (dynamic, not hardcoded)
  const [levelRows] = await conn.execute('SELECT id, code FROM levels ORDER BY id');
  const levelMap = {};
  for (const row of levelRows) {
    levelMap[row.code] = row.id;
  }
  console.log('Level map:', levelMap);
  
  const TK1 = levelMap['TK1'];
  const TK2 = levelMap['TK2'];
  const TK3 = levelMap['TK3'];
  const SD1 = levelMap['SD1'];
  const SD2 = levelMap['SD2'];
  const SD3 = levelMap['SD3'];
  const SD4 = levelMap['SD4'];
  const SD5 = levelMap['SD5'];
  
  if (!TK1 || !TK2 || !TK3 || !SD1 || !SD2 || !SD3 || !SD4 || !SD5) {
    console.error('ERROR: Missing level codes in database. Found:', Object.keys(levelMap));
    await conn.end();
    process.exit(1);
  }
  
  const exs = [];
  
  // TK1 practice
  [[1,2],[2,3],[1,3],[2,2],[1,4],[3,1],[2,1],[1,1],[3,2],[4,1]].forEach(([a,b],i) => {
    exs.push([TK1,'addition',`${a} + ${b} = ?`,a,b,'+',a+b,makeOptions(a+b),`Tunjukkan ${a} jari, lalu tambah ${b} jari lagi`,null,'easy',0,i+1]);
  });
  // TK1 assessment
  [[1,2],[2,2],[3,1],[1,3],[2,3]].forEach(([a,b],i) => {
    exs.push([TK1,'addition',`${a} + ${b} = ?`,a,b,'+',a+b,makeOptions(a+b),null,null,'easy',1,i+1]);
  });
  
  // TK2 practice
  [[5,1],[5,2],[5,3],[5,4],[5,5],[6,1],[7,2],[8,1],[6,2],[7,1]].forEach(([a,b],i) => {
    exs.push([TK2,'addition',`${a} + ${b} = ?`,a,b,'+',a+b,makeOptions(a+b),`Gunakan kedua tangan: ${a} jari kiri + ${b} jari kanan`,null,'easy',0,i+1]);
  });
  [[5,2],[6,1],[5,4],[7,2],[5,3]].forEach(([a,b],i) => {
    exs.push([TK2,'addition',`${a} + ${b} = ?`,a,b,'+',a+b,makeOptions(a+b),null,null,'easy',1,i+1]);
  });
  
  // TK3 practice
  [[3,4],[5,3],[4,4],[6,2],[7,1],[5,4],[3,6],[4,5],[2,8],[1,9]].forEach(([a,b],i) => {
    exs.push([TK3,'addition',`${a} + ${b} = ?`,a,b,'+',a+b,makeOptions(a+b),null,null,'easy',0,i+1]);
  });
  [['Budi punya 3 kelereng. Ani memberi 4 kelereng. Berapa kelereng Budi sekarang?',7,3,4],
   ['Ada 5 burung di pohon. Datang lagi 2 burung. Berapa burung sekarang?',7,5,2],
   ['Ibu membeli 4 apel dan 3 jeruk. Berapa buah semuanya?',7,4,3]].forEach(([q,a,o1,o2],i) => {
    exs.push([TK3,'story_problem',q,o1,o2,'+',a,makeOptions(a),null,q,'medium',0,11+i]);
  });
  [[4,5],[3,6],[5,4],[6,3],[7,2]].forEach(([a,b],i) => {
    exs.push([TK3,'addition',`${a} + ${b} = ?`,a,b,'+',a+b,makeOptions(a+b),null,null,'easy',1,i+1]);
  });
  
  // SD1 practice
  [[8,7],[9,6],[7,8],[11,5],[12,4],[13,3],[9,9],[8,8],[7,9],[6,8]].forEach(([a,b],i) => {
    exs.push([SD1,'addition',`${a} + ${b} = ?`,a,b,'+',a+b,makeOptions(a+b),null,null,'medium',0,i+1]);
  });
  [[15,7],[18,9],[20,8],[16,7],[14,6],[12,5],[17,8],[19,11],[13,7],[11,4]].forEach(([a,b],i) => {
    exs.push([SD1,'subtraction',`${a} - ${b} = ?`,a,b,'-',a-b,makeOptions(a-b),null,null,'medium',0,11+i]);
  });
  [[9,8],[15,6],[12,7],[18,9],[11,5]].forEach(([a,b],i) => {
    exs.push([SD1,'addition',`${a} + ${b} = ?`,a,b,'+',a+b,makeOptions(a+b),null,null,'medium',1,i+1]);
  });
  
  // SD2 practice
  [[23,14],[31,15],[25,18],[42,7],[16,27],[33,12],[28,19],[35,14],[41,8],[22,23]].forEach(([a,b],i) => {
    exs.push([SD2,'addition',`${a} + ${b} = ?`,a,b,'+',a+b,makeOptions(a+b),null,null,'medium',0,i+1]);
  });
  [[45,18],[38,19],[50,12],[42,15],[35,17],[48,23],[40,14],[37,18],[44,26],[50,28]].forEach(([a,b],i) => {
    exs.push([SD2,'subtraction',`${a} - ${b} = ?`,a,b,'-',a-b,makeOptions(a-b),null,null,'medium',0,11+i]);
  });
  [[24,16],[33,15],[42,8],[27,19],[35,12]].forEach(([a,b],i) => {
    exs.push([SD2,'addition',`${a} + ${b} = ?`,a,b,'+',a+b,makeOptions(a+b),null,null,'medium',1,i+1]);
  });
  
  // SD3 practice
  [[6,6],[6,7],[6,8],[6,9],[7,7],[7,8],[7,9],[8,8],[8,9],[9,9]].forEach(([a,b],i) => {
    const hint = `Lipat ${a-5} jari kiri dan ${b-5} jari kanan. Puluhan: ${((a-5)+(b-5))*10}, Satuan: ${(10-a)*(10-b)}`;
    exs.push([SD3,'multiplication',`${a} x ${b} = ?`,a,b,'x',a*b,makeOptions(a*b),hint,null,'medium',0,i+1]);
  });
  [[6,8],[7,7],[8,9],[6,9],[7,8]].forEach(([a,b],i) => {
    exs.push([SD3,'multiplication',`${a} x ${b} = ?`,a,b,'x',a*b,makeOptions(a*b),null,null,'medium',1,i+1]);
  });
  
  // SD4 practice
  [[3,7],[4,8],[5,9],[6,4],[7,3],[8,4],[9,5],[4,6],[5,7],[6,5]].forEach(([a,b],i) => {
    exs.push([SD4,'multiplication',`${a} x ${b} = ?`,a,b,'x',a*b,makeOptions(a*b),null,null,'medium',0,i+1]);
  });
  [[42,6],[56,7],[72,8],[81,9],[48,6],[63,7],[64,8],[45,9],[36,6],[49,7]].forEach(([a,b],i) => {
    exs.push([SD4,'division',`${a} : ${b} = ?`,a,b,':',a/b,makeOptions(a/b),null,null,'hard',0,11+i]);
  });
  [[5,8],[6,7],[48,6],[63,9],[4,9]].forEach(([a,b],i) => {
    const isMul = i < 2;
    exs.push([SD4,isMul?'multiplication':'division',isMul?`${a} x ${b} = ?`:`${a} : ${b} = ?`,a,b,isMul?'x':':',isMul?a*b:a/b,makeOptions(isMul?a*b:a/b),null,null,'hard',1,i+1]);
  });
  
  // SD5 practice
  [['12 + 8 x 3 = ?',36],['50 - 6 x 5 = ?',20],['4 x 9 - 12 = ?',24],['7 x 8 - 16 = ?',40],
   ['100 - 8 x 9 = ?',28],['6 x 7 + 8 = ?',50],['48 : 6 + 15 = ?',23],['9 x 9 - 31 = ?',50],
   ['72 : 8 x 3 = ?',27],['5 x 7 + 9 x 2 = ?',53]].forEach(([q,a],i) => {
    exs.push([SD5,'mixed',q,0,0,'mixed',a,makeOptions(a),null,null,'hard',0,i+1]);
  });
  [['Pak Budi membeli 6 kotak pensil, masing-masing berisi 8 pensil. Ia memberikan 12 pensil kepada muridnya. Berapa pensil yang tersisa?',36],
   ['Ibu membeli 7 lusin kue (12 per lusin). Kue dijual 9 per bungkus. Berapa bungkus kue yang bisa dijual?',84],
   ['Ada 9 kelompok siswa, masing-masing 8 orang. Mereka duduk di 6 baris kursi. Berapa kursi per baris?',12]].forEach(([q,a],i) => {
    exs.push([SD5,'story_problem',q,0,0,'mixed',a,makeOptions(a),null,q,'hard',0,11+i]);
  });
  [['5 x 8 + 20 = ?',60],['72 : 9 + 14 = ?',22],['6 x 7 - 12 = ?',30],['8 x 8 - 24 = ?',40],['9 x 6 + 6 = ?',60]].forEach(([q,a],i) => {
    exs.push([SD5,'mixed',q,0,0,'mixed',a,makeOptions(a),null,null,'hard',1,i+1]);
  });
  
  for (const [levelId,exerciseType,question,operand1,operand2,operator,correctAnswer,options,hint,storyContext,difficulty,isAssessment,orderIndex] of exs) {
    await conn.execute(
      'INSERT INTO exercises (levelId,exerciseType,question,operand1,operand2,operator,correctAnswer,options,hint,storyContext,difficulty,isAssessment,orderIndex) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)',
      [levelId,exerciseType,question,operand1,operand2,operator,correctAnswer,options,hint,storyContext,difficulty,isAssessment,orderIndex]
    );
  }
  console.log('Exercises done:', exs.length);
  
  // Badges
  const badges = [
    ['first_level','Langkah Pertama','Selesaikan level pertama','🌟','#fbbf24',50],
    ['perfect_score','Bintang Sempurna','Raih nilai 100 pada ujian','💯','#ef4444',100],
    ['three_levels','Petualang Jari','Selesaikan 3 level','🏃','#3b82f6',75],
    ['all_levels','Master Jari Aljabar','Selesaikan semua level','🏆','#8b5cf6',500],
    ['points_100','Pengumpul Poin','Kumpulkan 100 poin','💰','#10b981',25],
    ['points_500','Jutawan Poin','Kumpulkan 500 poin','💎','#06b6d4',100],
    ['tk1_complete','Lulus TK1','Lulus ujian TK1','🎓','#f59e0b',50],
    ['tk2_complete','Lulus TK2','Lulus ujian TK2','🎓','#10b981',50],
    ['tk3_complete','Lulus TK3','Lulus ujian TK3','🎓','#3b82f6',50],
    ['sd1_complete','Lulus SD1','Lulus ujian SD1','🎓','#8b5cf6',75],
    ['sd2_complete','Lulus SD2','Lulus ujian SD2','🎓','#ec4899',75],
    ['sd3_complete','Lulus SD3','Lulus ujian SD3','🎓','#f97316',100],
    ['sd4_complete','Lulus SD4','Lulus ujian SD4','🎓','#06b6d4',100],
    ['sd5_complete','Lulus SD5','Lulus ujian SD5','🏆','#dc2626',200],
  ];
  for (const [code,name,description,icon,color,pointsReward] of badges) {
    await conn.execute('INSERT INTO badges (code,name,description,icon,color,pointsReward,isActive) VALUES (?,?,?,?,?,?,1)',[code,name,description,icon,color,pointsReward]);
  }
  console.log('Badges done:', badges.length);
  
  // Videos
  const videos = [
    ['Pengenalan Metode Jari Aljabar','Video pengenalan metode belajar matematika menggunakan jari','https://www.youtube.com/watch?v=dQw4w9WgXcQ','Pengenalan','Semua'],
    ['Tutorial Angka 1-5 dengan Jari','Cara menunjukkan angka 1-5 menggunakan jari tangan','https://www.youtube.com/watch?v=dQw4w9WgXcQ','TK','TK1'],
    ['Tutorial Angka 6-10 dengan Jari','Cara menunjukkan angka 6-10 menggunakan kedua tangan','https://www.youtube.com/watch?v=dQw4w9WgXcQ','TK','TK2'],
    ['Penjumlahan dengan Metode Jari','Tutorial penjumlahan menggunakan metode jari aljabar','https://www.youtube.com/watch?v=dQw4w9WgXcQ','Penjumlahan','TK3'],
    ['Perkalian 6-9 dengan Dua Tangan','Cara ajaib perkalian 6-9 menggunakan dua tangan','https://www.youtube.com/watch?v=dQw4w9WgXcQ','Perkalian','SD3'],
    ['Tips Belajar Matematika untuk Anak','Tips dan trik belajar matematika yang menyenangkan','https://www.youtube.com/watch?v=dQw4w9WgXcQ','Tips','Semua'],
  ];
  for (const [title,description,youtubeUrl,category,level] of videos) {
    await conn.execute('INSERT INTO videos (title,description,youtubeUrl,category,level,isActive) VALUES (?,?,?,?,?,1)',[title,description,youtubeUrl,category,level]);
  }
  console.log('Videos done:', videos.length);
  
  await conn.end();
  console.log('ALL DONE!');
}

run().catch(e => { console.error('ERROR:', e.message); process.exit(1); });
