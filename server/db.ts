import { and, asc, count, desc, eq, gt, sql } from "drizzle-orm";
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
import { gradeAssessmentAnswers, gradePracticeAnswer, planAssessmentProgress } from "../shared/exercises";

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
  const [progressRows, lessonCountRows] = await Promise.all([
    db.select().from(userProgress).where(eq(userProgress.userId, userId)),
    db.select({ levelId: lessons.levelId, total: count() })
      .from(lessons)
      .where(eq(lessons.isActive, true))
      .groupBy(lessons.levelId),
  ]);
  const progressMap = new Map(progressRows.map(p => [p.levelId, p]));
  const lessonCountMap = new Map(lessonCountRows.map(row => [row.levelId, Number(row.total)]));

  return allLevels.map((level, idx) => {
    const p = progressMap.get(level.id);
    const totalLessons = lessonCountMap.get(level.id) ?? p?.totalLessons ?? 0;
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
        lessonsCompleted: Math.min(p?.lessonsCompleted || 0, totalLessons),
        totalLessons,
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

export async function getExerciseById(id: number) {
  const db = await getDb();
  if (!db) return null;
  const [row] = await db.select().from(exercises).where(eq(exercises.id, id)).limit(1);
  return row ?? null;
}

export async function submitExerciseAttempt(data: {
  userId: number;
  exerciseId: number;
  userAnswer: number;
  timeSpentMs: number;
}) {
  const db = await getDb();
  if (!db) throw new Error("Database tidak tersedia");

  // Look up the question and its answer key on the server. Never trust a
  // `correctAnswer` or `levelId` supplied by the browser.
  const [exercise] = await db.select().from(exercises)
    .where(and(eq(exercises.id, data.exerciseId), eq(exercises.isAssessment, false)))
    .limit(1);
  if (!exercise) throw new Error("Soal latihan tidak ditemukan");

  const levelId = exercise.levelId;

  // Practice points are awarded only on the first correct attempt for a
  // question, so repeating the same question cannot farm unlimited points.
  const alreadyAnsweredCorrectly = data.userAnswer !== exercise.correctAnswer
    ? false
    : Boolean((await db.select({ id: exerciseAttempts.id }).from(exerciseAttempts)
        .where(and(
          eq(exerciseAttempts.userId, data.userId),
          eq(exerciseAttempts.exerciseId, exercise.id),
          eq(exerciseAttempts.isCorrect, true),
        ))
        .limit(1))[0]);
  const { isCorrect, pointsEarned } = gradePracticeAnswer(exercise.correctAnswer, data.userAnswer, alreadyAnsweredCorrectly);

  await db.insert(exerciseAttempts).values({
    userId: data.userId,
    exerciseId: exercise.id,
    levelId,
    userAnswer: data.userAnswer,
    isCorrect,
    pointsEarned,
    timeSpentMs: Math.max(0, Math.round(data.timeSpentMs || 0)),
  });

  if (isCorrect) {
    if (pointsEarned > 0) {
      await db.update(users).set({ totalPoints: sql`${users.totalPoints} + ${pointsEarned}` }).where(eq(users.id, data.userId));
    }
    const existing = await getUserProgressByLevel(data.userId, levelId);
    if (existing) {
      await db.update(userProgress).set({
        exercisesCompleted: sql`${userProgress.exercisesCompleted} + 1`,
        correctAnswers: sql`${userProgress.correctAnswers} + 1`,
        totalAttempts: sql`${userProgress.totalAttempts} + 1`,
        pointsEarned: sql`${userProgress.pointsEarned} + ${pointsEarned}`,
      }).where(eq(userProgress.id, existing.id));
    } else {
      await db.insert(userProgress).values({
        userId: data.userId, levelId, status: "in_progress",
        exercisesCompleted: 1, correctAnswers: 1, totalAttempts: 1, pointsEarned,
      });
    }
  } else {
    const existing = await getUserProgressByLevel(data.userId, levelId);
    if (existing) {
      await db.update(userProgress).set({ totalAttempts: sql`${userProgress.totalAttempts} + 1` }).where(eq(userProgress.id, existing.id));
    }
  }
  return { isCorrect, pointsEarned, correctAnswer: exercise.correctAnswer, levelId };
}

// ─── ASSESSMENT ───────────────────────────────────────────────────────────────
export async function submitAssessment(userId: number, levelId: number, answers: { exerciseId: number; userAnswer: number }[]) {
  const db = await getDb();
  if (!db) throw new Error("Database tidak tersedia");

  // Grade against every active assessment question stored in the database.
  // Ignore IDs from other levels/types and never use a client-provided key.
  const questions = await db.select().from(exercises)
    .where(and(eq(exercises.levelId, levelId), eq(exercises.isAssessment, true)))
    .orderBy(asc(exercises.orderIndex));
  const total = questions.length;
  if (total === 0) {
    return {
      score: 0, passed: false, alreadyPassed: false, bestScore: 0,
      correct: 0, total: 0, bonusPoints: 0,
      message: "Belum ada soal ujian untuk level ini.",
    };
  }

  const grade = gradeAssessmentAnswers(questions, answers);
  const { graded, correct, score } = grade;
  const passedThisAttempt = grade.passed;

  for (const g of graded) {
    await db.insert(exerciseAttempts).values({
      userId, exerciseId: g.question.id, levelId,
      userAnswer: g.userAnswer, isCorrect: g.isCorrect,
      pointsEarned: 0, timeSpentMs: 0,
    });
  }

  const existing = await getUserProgressByLevel(userId, levelId);
  // Keep the best result: a failed retake must never erase a pass or lower
  // the recorded score of a level that was already completed.
  const plan = planAssessmentProgress(existing, score, passedThisAttempt);
  const { alreadyPassed, bestScore, progressUpdate, bonusPoints } = plan;
  if (plan.needsCompletedAt) progressUpdate.completedAt = new Date();

  if (passedThisAttempt) {
    // Bonus points and unlocking happen once, on the first pass only.
    if (plan.unlockNextLevel) {
      progressUpdate.pointsEarned = sql`${userProgress.pointsEarned} + ${bonusPoints}`;
      await db.update(users).set({ totalPoints: sql`${users.totalPoints} + ${bonusPoints}` }).where(eq(users.id, userId));

      const [currentLevel] = await db.select().from(levels).where(eq(levels.id, levelId)).limit(1);
      if (currentLevel) {
        const [nextLevel] = await db.select().from(levels)
          .where(and(eq(levels.isActive, true), gt(levels.orderIndex, currentLevel.orderIndex)))
          .orderBy(asc(levels.orderIndex))
          .limit(1);
        if (nextLevel) {
          const nextProgress = await getUserProgressByLevel(userId, nextLevel.id);
          // Never downgrade a next level that is already in progress/completed.
          if (!nextProgress || nextProgress.status === "locked") {
            await upsertUserProgress(userId, nextLevel.id, { status: "in_progress", unlockedAt: new Date() });
          }
        }
      }
    }
  }

  await upsertUserProgress(userId, levelId, progressUpdate);
  await checkAndAwardBadges(userId, levelId, score, passedThisAttempt);

  let message: string;
  if (passedThisAttempt) {
    message = alreadyPassed
      ? `Hebat! Kamu lulus lagi dengan nilai ${score}! 🎉`
      : `Selamat! Kamu lulus dengan nilai ${score}! Level berikutnya sudah terbuka! 🎉`;
  } else if (alreadyPassed) {
    message = `Nilai percobaan ini ${score}. Level ini sudah kamu lulus sebelumnya dengan nilai terbaik ${bestScore}.`;
  } else {
    message = `Nilai kamu ${score}. Minimal 70 untuk lulus. Coba lagi ya! 💪`;
  }

  return {
    score, passed: passedThisAttempt, alreadyPassed, bestScore,
    correct, total, bonusPoints, message,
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

  const [currentLevel] = await db.select().from(levels).where(eq(levels.id, levelId)).limit(1);

  // Level IDs are auto-increment and are not guaranteed to start at 1.
  // "First level" is the level with orderIndex 1.
  if (passed && currentLevel?.orderIndex === 1) await awardBadge("first_level");
  if (score === 100) await awardBadge("perfect_score");
  if (passed && currentLevel) await awardBadge(`${currentLevel.code.toLowerCase()}_complete`);

  const completedProgress = await db.select().from(userProgress).where(and(eq(userProgress.userId, userId), eq(userProgress.status, "completed")));
  if (completedProgress.length >= 3) await awardBadge("three_levels");
  const [levelCount] = await db.select({ total: count() }).from(levels).where(eq(levels.isActive, true));
  const totalLevels = Number(levelCount?.total ?? 0);
  if (totalLevels > 0 && completedProgress.length >= totalLevels) await awardBadge("all_levels");

  // Re-read the balance before each check because awarding a badge also adds
  // points and may cross the next threshold.
  for (const [threshold, code] of [[100, "points_100"], [500, "points_500"]] as const) {
    const [u] = await db.select({ totalPoints: users.totalPoints }).from(users).where(eq(users.id, userId)).limit(1);
    if (u && u.totalPoints >= threshold) await awardBadge(code);
  }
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
export async function completeLesson(userId: number, lessonId: number) {
  const db = await getDb();
  if (!db) throw new Error("Database tidak tersedia");

  const [lesson] = await db.select().from(lessons)
    .where(and(eq(lessons.id, lessonId), eq(lessons.isActive, true)))
    .limit(1);
  if (!lesson) throw new Error("Pelajaran tidak ditemukan");

  const levelId = lesson.levelId;
  const levelLessons = await db.select({ id: lessons.id }).from(lessons)
    .where(and(eq(lessons.levelId, levelId), eq(lessons.isActive, true)))
    .orderBy(asc(lessons.orderIndex));
  const totalLessons = levelLessons.length;
  const lessonIndex = levelLessons.findIndex(l => l.id === lessonId);
  const existing = await getUserProgressByLevel(userId, levelId);
  const completed = Math.min(existing?.lessonsCompleted || 0, totalLessons);

  // Lessons are completed in order. Re-opening a finished lesson (or calling
  // this procedure again) can never award points twice.
  if (lessonIndex < completed) {
    return { awarded: false, alreadyCompleted: true, pointsEarned: 0, lessonsCompleted: completed, totalLessons, levelId };
  }
  if (lessonIndex > completed) {
    throw new Error("Selesaikan pelajaran sebelumnya terlebih dahulu");
  }

  const pointsReward = lesson.pointsReward ?? 0;
  const newCompleted = Math.min(completed + 1, totalLessons);
  const status = existing?.status === "completed" || newCompleted >= totalLessons ? "completed" : "in_progress";

  await upsertUserProgress(userId, levelId, {
    lessonsCompleted: newCompleted,
    totalLessons,
    pointsEarned: sql`${userProgress.pointsEarned} + ${pointsReward}`,
    status,
  });
  if (pointsReward > 0) {
    await db.update(users).set({ totalPoints: sql`${users.totalPoints} + ${pointsReward}` }).where(eq(users.id, userId));
  }

  return { awarded: true, alreadyCompleted: false, pointsEarned: pointsReward, lessonsCompleted: newCompleted, totalLessons, levelId };
}
