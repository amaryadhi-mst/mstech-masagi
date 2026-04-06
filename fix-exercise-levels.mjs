import mysql from 'mysql2/promise';

// Mapping from old level IDs (1-8) to new level IDs (9-16)
// TK1=1→9, TK2=2→10, TK3=3→11, SD1=4→12, SD2=5→13, SD3=6→14, SD4=7→15, SD5=8→16
const mapping = [
  [1, 9],
  [2, 10],
  [3, 11],
  [4, 12],
  [5, 13],
  [6, 14],
  [7, 15],
  [8, 16],
];

async function fixExerciseLevels() {
  const conn = await mysql.createConnection(process.env.DATABASE_URL);
  
  try {
    // Check current state
    const [before] = await conn.execute(
      'SELECT levelId, isAssessment, COUNT(*) as count FROM exercises GROUP BY levelId, isAssessment ORDER BY levelId'
    );
    console.log('Before fix:', JSON.stringify(before));
    
    // Update exercises levelId from old to new
    for (const [oldId, newId] of mapping) {
      const [result] = await conn.execute(
        'UPDATE exercises SET levelId = ? WHERE levelId = ?',
        [newId, oldId]
      );
      console.log(`Updated levelId ${oldId} → ${newId}: ${result.affectedRows} rows`);
    }
    
    // Verify after fix
    const [after] = await conn.execute(
      'SELECT levelId, isAssessment, COUNT(*) as count FROM exercises GROUP BY levelId, isAssessment ORDER BY levelId'
    );
    console.log('After fix:', JSON.stringify(after));
    
    // Also fix user_progress if it references old level IDs
    try {
      const [progressBefore] = await conn.execute(
        'SELECT levelId, COUNT(*) as count FROM user_progress GROUP BY levelId ORDER BY levelId'
      );
      console.log('Progress before fix:', JSON.stringify(progressBefore));
      
      for (const [oldId, newId] of mapping) {
        const [result] = await conn.execute(
          'UPDATE user_progress SET levelId = ? WHERE levelId = ?',
          [newId, oldId]
        );
        if (result.affectedRows > 0) {
          console.log(`Updated user_progress levelId ${oldId} → ${newId}: ${result.affectedRows} rows`);
        }
      }
    } catch (e) {
      console.log('user_progress update skipped:', e.message);
    }
    
    // Also fix exercise_submissions if it references old level IDs
    try {
      const [subBefore] = await conn.execute(
        'SELECT levelId, COUNT(*) as count FROM exercise_submissions GROUP BY levelId ORDER BY levelId LIMIT 10'
      );
      console.log('Submissions before fix:', JSON.stringify(subBefore));
      
      for (const [oldId, newId] of mapping) {
        const [result] = await conn.execute(
          'UPDATE exercise_submissions SET levelId = ? WHERE levelId = ?',
          [newId, oldId]
        );
        if (result.affectedRows > 0) {
          console.log(`Updated exercise_submissions levelId ${oldId} → ${newId}: ${result.affectedRows} rows`);
        }
      }
    } catch (e) {
      console.log('exercise_submissions update skipped:', e.message);
    }
    
    console.log('Fix completed successfully!');
  } catch (e) {
    console.error('Error:', e.message);
  } finally {
    await conn.end();
  }
}

fixExerciseLevels();
