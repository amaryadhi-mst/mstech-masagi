import { and, desc, eq, like, sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/mysql2";
import { InsertUser, users } from "../drizzle/schema";
import {
  badges, exerciseAttempts, exercises,
  lessons, levels,
  userBadges, userProgress, videos,
  schools, teacherMaterials, teacherExercises,
  studentProfiles, parentProfiles,
} from "../drizzle/schema";
import { ENV } from "./_core/env";

let _db: ReturnType<typeof drizzle> | null = null;

export async function getDb() {
  if (!_db && process.env.DATABASE_URL) {
    try {
      _db = drizzle(process.env.DATABASE_URL);
    } catch (error) {
      console.warn("[Database] Failed to connect:", error);
      _db = null;
    }
  }
  return _db;
}

// ─── USER ─────────────────────────────────────────────────────────────────────
export async function upsertUser(user: InsertUser): Promise<void> {
  if (!user.openId) throw new Error("User openId is required for upsert");
  const db = await getDb();
  if (!db) { console.warn("[Database] Cannot upsert user: database not available"); return; }
  try {
    const values: InsertUser = { openId: user.openId };
    const updateSet: Record<string, unknown> = {};
    const textFields = ["name", "email", "loginMethod"] as const;
    type TextField = (typeof textFields)[number];
    const assignNullable = (field: TextField) => {
      const value = user[field];
      if (value === undefined) return;
      const normalized = value ?? null;
      values[field] = normalized;
      updateSet[field] = normalized;
    };
    textFields.forEach(assignNullable);
    if (user.lastSignedIn !== undefined) { values.lastSignedIn = user.lastSignedIn; updateSet.lastSignedIn = user.lastSignedIn; }
    if (user.role !== undefined) { values.role = user.role; updateSet.role = user.role; }
    else if (user.openId === ENV.ownerOpenId) { values.role = "admin"; updateSet.role = "admin"; }
    if (!values.lastSignedIn) values.lastSignedIn = new Date();
    if (Object.keys(updateSet).length === 0) updateSet.lastSignedIn = new Date();
    await db.insert(users).values(values).onDuplicateKeyUpdate({ set: updateSet });
  } catch (error) { console.error("[Database] Failed to upsert user:", error); throw error; }
}

export async function getUserByOpenId(openId: string) {
  const db = await getDb();
  if (!db) return undefined;
  const result = await db.select().from(users).where(eq(users.openId, openId)).limit(1);
  return result.length > 0 ? result[0] : undefined;
}

// ─── LEVELS ───────────────────────────────────────────────────────────────────
export async function getAllLevels() {
  const db = await getDb();
  if (!db) return [];
  return db.select().from(levels).where(eq(levels.isActive, true)).orderBy(levels.orderIndex);
}

export async function getLevelById(id: number) {
  const db = await getDb();
  if (!db) return null;
  const [level] = await db.select().from(levels).where(eq(levels.id, id)).limit(1);
  if (!level) return null;
  const lessonList = await db.select().from(lessons).where(and(eq(lessons.levelId, id), eq(lessons.isActive, true))).orderBy(lessons.orderIndex);
  return { ...level, lessons: lessonList };
}

// ─── PROGRESS ─────────────────────────────────────────────────────────────────
export async function getUserProgressAll(userId: number) {
  const db = await getDb();
  if (!db) return [];
  const allLevels = await getAllLevels();
  const progressRows = await db.select().from(userProgress).where(eq(userProgress.userId, userId));
  const progressMap = new Map(progressRows.map(p => [p.levelId, p]));

  return allLevels.map((level, idx) => {
    const p = progressMap.get(level.id);
    let status: "locked" | "in_progress" | "completed" = "locked";
    if (p) {
      status = p.status as "locked" | "in_progress" | "completed";
    } else if (idx === 0) {
      status = "in_progress";
    }
    return {
      level,
      progress: {
        id: p?.id || null,
        status,
        lessonsCompleted: p?.lessonsCompleted || 0,
        totalLessons: p?.totalLessons || 0,
        pointsEarned: p?.pointsEarned || 0,
        assessmentScore: p?.assessmentScore ?? null,
        assessmentPassed: p?.assessmentPassed || false,
      }
    };
  });
}

export async function getUserProgressByLevel(userId: number, levelId: number) {
  const db = await getDb();
  if (!db) return null;
  const [p] = await db.select().from(userProgress).where(and(eq(userProgress.userId, userId), eq(userProgress.levelId, levelId))).limit(1);
  return p || null;
}

export async function upsertUserProgress(userId: number, levelId: number, data: Record<string, any>) {
  const db = await getDb();
  if (!db) return;
  const existing = await getUserProgressByLevel(userId, levelId);
  if (existing) {
    await db.update(userProgress).set({ ...data, updatedAt: new Date() }).where(eq(userProgress.id, existing.id));
  } else {
    await db.insert(userProgress).values({ userId, levelId, status: "in_progress", lessonsCompleted: 0, pointsEarned: 0, ...data });
  }
}

// ─── EXERCISES ────────────────────────────────────────────────────────────────
export async function getExercisesByLevel(levelId: number, isAssessment: boolean = false) {
  const db = await getDb();
  if (!db) return [];
  return db.select().from(exercises)
    .where(and(eq(exercises.levelId, levelId), eq(exercises.isAssessment, isAssessment)))
    .orderBy(exercises.orderIndex);
}

export async function submitExerciseAttempt(data: {
  userId: number;
  exerciseId: number;
  levelId: number;
  userAnswer: number;
  correctAnswer: number;
  timeSpentMs: number;
}) {
  const db = await getDb();
  if (!db) return { isCorrect: false, pointsEarned: 0 };
  const isCorrect = data.userAnswer === data.correctAnswer;
  const pointsEarned = isCorrect ? 10 : 0;
  await db.insert(exerciseAttempts).values({
    userId: data.userId,
    exerciseId: data.exerciseId,
    levelId: data.levelId,
    userAnswer: data.userAnswer,
    isCorrect,
    pointsEarned,
    timeSpentMs: data.timeSpentMs,
  });
  if (isCorrect) {
    await db.update(users).set({ totalPoints: sql`${users.totalPoints} + ${pointsEarned}` }).where(eq(users.id, data.userId));
    const existing = await getUserProgressByLevel(data.userId, data.levelId);
    if (existing) {
      await db.update(userProgress).set({
        exercisesCompleted: sql`${userProgress.exercisesCompleted} + 1`,
        correctAnswers: sql`${userProgress.correctAnswers} + 1`,
        totalAttempts: sql`${userProgress.totalAttempts} + 1`,
        pointsEarned: sql`${userProgress.pointsEarned} + ${pointsEarned}`,
      }).where(eq(userProgress.id, existing.id));
    } else {
      await db.insert(userProgress).values({
        userId: data.userId, levelId: data.levelId, status: "in_progress",
        exercisesCompleted: 1, correctAnswers: 1, totalAttempts: 1, pointsEarned,
      });
    }
  } else {
    const existing = await getUserProgressByLevel(data.userId, data.levelId);
    if (existing) {
      await db.update(userProgress).set({ totalAttempts: sql`${userProgress.totalAttempts} + 1` }).where(eq(userProgress.id, existing.id));
    }
  }
  return { isCorrect, pointsEarned };
}

// ─── ASSESSMENT ───────────────────────────────────────────────────────────────
export async function submitAssessment(userId: number, levelId: number, answers: { exerciseId: number; userAnswer: number; correctAnswer: number }[]) {
  const db = await getDb();
  if (!db) return { score: 0, passed: false, correct: 0, total: 0, message: "Database error" };
  const correct = answers.filter(a => a.userAnswer === a.correctAnswer).length;
  const total = answers.length;
  const score = total > 0 ? Math.round((correct / total) * 100) : 0;
  const passed = score >= 70;

  for (const a of answers) {
    const isCorrect = a.userAnswer === a.correctAnswer;
    await db.insert(exerciseAttempts).values({
      userId, exerciseId: a.exerciseId, levelId,
      userAnswer: a.userAnswer, isCorrect,
      pointsEarned: isCorrect ? 10 : 0, timeSpentMs: 0,
    });
  }

  const progressUpdate: Record<string, any> = { assessmentScore: score, assessmentPassed: passed };
  if (passed) {
    progressUpdate.status = "completed";
    progressUpdate.completedAt = new Date();
    // Unlock next level
    const [currentLevel] = await db.select().from(levels).where(eq(levels.id, levelId)).limit(1);
    if (currentLevel) {
      const [nextLevel] = await db.select().from(levels).where(eq(levels.orderIndex, currentLevel.orderIndex + 1)).limit(1);
      if (nextLevel) {
        await upsertUserProgress(userId, nextLevel.id, { status: "in_progress", unlockedAt: new Date() });
      }
    }
    const bonusPoints = score >= 90 ? 100 : score >= 80 ? 75 : 50;
    await db.update(users).set({ totalPoints: sql`${users.totalPoints} + ${bonusPoints}` }).where(eq(users.id, userId));
    progressUpdate.pointsEarned = sql`${userProgress.pointsEarned} + ${bonusPoints}`;
  }
  await upsertUserProgress(userId, levelId, progressUpdate);
  await checkAndAwardBadges(userId, levelId, score, passed);

  return {
    score, passed, correct, total,
    message: passed
      ? `Selamat! Kamu lulus dengan nilai ${score}! Level berikutnya sudah terbuka! 🎉`
      : `Nilai kamu ${score}. Minimal 70 untuk lulus. Coba lagi ya! 💪`
  };
}

// ─── BADGES ───────────────────────────────────────────────────────────────────
export async function getAllBadges() {
  const db = await getDb();
  if (!db) return [];
  return db.select().from(badges).where(eq(badges.isActive, true)).orderBy(badges.id);
}

export async function getUserBadges(userId: number) {
  const db = await getDb();
  if (!db) return [];
  const rows = await db.select({ badge: badges, earnedAt: userBadges.earnedAt })
    .from(userBadges)
    .innerJoin(badges, eq(userBadges.badgeId, badges.id))
    .where(eq(userBadges.userId, userId))
    .orderBy(desc(userBadges.earnedAt));
  return rows;
}

async function checkAndAwardBadges(userId: number, levelId: number, score: number, passed: boolean) {
  const db = await getDb();
  if (!db) return;
  const existingBadges = await getUserBadges(userId);
  const existingIds = new Set(existingBadges.map(b => b.badge.id));
  const allBadges = await getAllBadges();

  const awardBadge = async (code: string) => {
    const badge = allBadges.find(b => b.code === code);
    if (!badge || existingIds.has(badge.id)) return;
    await db!.insert(userBadges).values({ userId, badgeId: badge.id });
    await db!.update(users).set({ totalPoints: sql`${users.totalPoints} + ${badge.pointsReward}` }).where(eq(users.id, userId));
    existingIds.add(badge.id);
  };

  if (passed && levelId === 1) await awardBadge("first_level");
  if (score === 100) await awardBadge("perfect_score");
  if (passed) {
    const [currentLevel] = await db.select().from(levels).where(eq(levels.id, levelId)).limit(1);
    if (currentLevel) await awardBadge(`${currentLevel.code.toLowerCase()}_complete`);
  }
  const completedProgress = await db.select().from(userProgress).where(and(eq(userProgress.userId, userId), eq(userProgress.status, "completed")));
  if (completedProgress.length >= 3) await awardBadge("three_levels");
  if (completedProgress.length >= 8) await awardBadge("all_levels");
  const [u] = await db.select({ totalPoints: users.totalPoints }).from(users).where(eq(users.id, userId)).limit(1);
  if (u && u.totalPoints >= 100) await awardBadge("points_100");
  if (u && u.totalPoints >= 500) await awardBadge("points_500");
}

// ─── USER STATS ───────────────────────────────────────────────────────────────
export async function getUserStats(userId: number) {
  const db = await getDb();
  if (!db) return null;
  const [u] = await db.select().from(users).where(eq(users.id, userId)).limit(1);
  if (!u) return null;
  return { totalPoints: u.totalPoints || 0, currentLevelId: u.currentLevelId || 1, role: u.role };
}

// ─── ADMIN ────────────────────────────────────────────────────────────────────
export async function getAllUsers() {
  const db = await getDb();
  if (!db) return [];
  return db.select().from(users).orderBy(desc(users.createdAt));
}

export async function updateUserRole(userId: number, role: string) {
  const db = await getDb();
  if (!db) return;
  await db.update(users).set({ role: role as any }).where(eq(users.id, userId));
}

// ─── COMPLETE LESSON ──────────────────────────────────────────────────────────
export async function completeLesson(userId: number, levelId: number, lessonId: number, pointsEarned: number) {
  const db = await getDb();
  if (!db) return;
  const levelLessons = await db.select().from(lessons).where(and(eq(lessons.levelId, levelId), eq(lessons.isActive, true)));
  const totalLessons = levelLessons.length;
  const existing = await getUserProgressByLevel(userId, levelId);
  const newCompleted = Math.min((existing?.lessonsCompleted || 0) + 1, totalLessons);
  await upsertUserProgress(userId, levelId, {
    lessonsCompleted: newCompleted,
    totalLessons,
    pointsEarned: sql`${userProgress.pointsEarned} + ${pointsEarned}`,
    status: newCompleted >= totalLessons ? "completed" : "in_progress",
  });
  await db.update(users).set({ totalPoints: sql`${users.totalPoints} + ${pointsEarned}` }).where(eq(users.id, userId));
}
