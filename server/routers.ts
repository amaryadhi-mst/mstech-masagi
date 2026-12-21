import { z } from "zod";
import { COOKIE_NAME } from "@shared/const";
import { getSessionCookieOptions } from "./_core/cookies";
import { systemRouter } from "./_core/systemRouter";
import { publicProcedure, protectedProcedure, router } from "./_core/trpc";
import {
  getAllLevels, getLevelById, getExercisesByLevel,
  getUserProgressAll, getUserProgressByLevel, upsertUserProgress,
  getAllBadges, getUserBadges,
  getUserByOpenId, getAllUsers, updateUserRole,
  submitExerciseAttempt, submitAssessment, completeLesson,
  getDb,
} from "./db";
import {
  videos, extraExercises, otherSubjectMaterials,
  studentProfiles, parentProfiles, users, schools,
  teacherMaterials, teacherExercises, userProgress
} from "../drizzle/schema";
import { eq, and, desc, asc } from "drizzle-orm";
import { normalizeOptionList, toStudentExercise } from "@shared/exercises";
import { canManageContent } from "@shared/roles";
import { createMaterialViewToken } from "./materialToken";

/**
 * Validate multiple-choice options before storing them. An empty option list
 * is allowed (the server generates distractors before sending the question to
 * students); otherwise there must be at least two distinct options and the
 * correct answer must be one of them. Zero is a valid option and is preserved.
 */
function validateStoredOptions(options: number[] | null | undefined, correctAnswer: number): number[] | null {
  if (!options || options.length === 0) return null;
  const unique = normalizeOptionList(options);
  if (unique.length < 2) throw new Error("Minimal dua pilihan jawaban yang berbeda");
  if (!unique.includes(correctAnswer)) throw new Error("Jawaban benar harus ada di salah satu pilihan");
  return unique;
}

export const appRouter = router({
  system: systemRouter,

  auth: router({
    me: publicProcedure.query(opts => opts.ctx.user),
    logout: publicProcedure.mutation(({ ctx }) => {
      const cookieOptions = getSessionCookieOptions(ctx.req);
      ctx.res.clearCookie(COOKIE_NAME, { ...cookieOptions, maxAge: -1 });
      return { success: true } as const;
    }),
  }),

  // ─── USER STATS ──────────────────────────────────────────────────────────
  userStats: router({
    get: protectedProcedure.query(async ({ ctx }) => {
      const db = await getDb();
      if (!db) return { totalPoints: 0, currentLevelId: 1, role: "user", biodataCompleted: false, verificationStatus: "pending" };
      const result = await db.select({
        totalPoints: users.totalPoints,
        currentLevelId: users.currentLevelId,
        role: users.role,
        biodataCompleted: users.biodataCompleted,
        verificationStatus: users.verificationStatus,
      }).from(users).where(eq(users.id, ctx.user.id)).limit(1);
      return result[0] || { totalPoints: 0, currentLevelId: 1, role: "user", biodataCompleted: false, verificationStatus: "pending" };
    }),
  }),

  // ─── LEVELS ──────────────────────────────────────────────────────────────
  levels: router({
    list: publicProcedure.query(async () => getAllLevels()),
    getById: publicProcedure.input(z.object({ id: z.number() })).query(async ({ input }) => {
      const level = await getLevelById(input.id);
      if (!level) throw new Error("Level not found");
      return level;
    }),
  }),

  // ─── EXERCISES ───────────────────────────────────────────────────────────
  exercises: router({
    getByLevel: publicProcedure
      .input(z.object({ levelId: z.number(), isAssessment: z.boolean().optional() }))
      .query(async ({ input }) => {
        const rows = await getExercisesByLevel(input.levelId, input.isAssessment ?? false);
        // Never send the answer key to the browser for student-facing lists.
        return rows.map(toStudentExercise);
      }),

    submit: protectedProcedure
      .input(z.object({
        exerciseId: z.number(),
        userAnswer: z.number(),
        timeSpentMs: z.number().min(0).max(86_400_000).optional(),
      }))
      .mutation(async ({ ctx, input }) => {
        const result = await submitExerciseAttempt({
          userId: ctx.user.id,
          exerciseId: input.exerciseId,
          userAnswer: input.userAnswer,
          timeSpentMs: input.timeSpentMs || 0,
        });
        return {
          isCorrect: result.isCorrect,
          pointsEarned: result.pointsEarned,
          correctAnswer: result.correctAnswer,
          message: result.isCorrect
            ? (result.pointsEarned > 0 ? `Hebat! Jawaban benar! +${result.pointsEarned} poin 🎉` : "Hebat! Jawaban benar! 🎉")
            : "Coba lagi ya! Kamu pasti bisa! 💪",
        };
      }),
  }),

  // ─── PROGRESS ────────────────────────────────────────────────────────────
  progress: router({
    getAll: protectedProcedure.query(async ({ ctx }) => {
      return getUserProgressAll(ctx.user.id);
    }),

    getByLevel: protectedProcedure
      .input(z.object({ levelId: z.number() }))
      .query(async ({ ctx, input }) => {
        return getUserProgressByLevel(ctx.user.id, input.levelId);
      }),

    completeLesson: protectedProcedure
      .input(z.object({ lessonId: z.number() }))
      .mutation(async ({ ctx, input }) => {
        return completeLesson(ctx.user.id, input.lessonId);
      }),

    unlockLevel: protectedProcedure
      .input(z.object({ levelId: z.number() }))
      .mutation(async ({ ctx, input }) => {
        await upsertUserProgress(ctx.user.id, input.levelId, { status: "in_progress" });
        return { success: true };
      }),
  }),

  // ─── ASSESSMENT ──────────────────────────────────────────────────────────
  assessment: router({
    getQuestions: protectedProcedure
      .input(z.object({ levelId: z.number() }))
      .query(async ({ input }) => {
        const rows = await getExercisesByLevel(input.levelId, true);
        return rows.map(toStudentExercise);
      }),

    submit: protectedProcedure
      .input(z.object({
        levelId: z.number(),
        answers: z.array(z.object({ exerciseId: z.number(), userAnswer: z.number() })),
      }))
      .mutation(async ({ ctx, input }) => {
        return submitAssessment(ctx.user.id, input.levelId, input.answers);
      }),
  }),

  // ─── BADGES ──────────────────────────────────────────────────────────────
  badges: router({
    list: publicProcedure.query(async () => getAllBadges()),
    getUserBadges: protectedProcedure.query(async ({ ctx }) => getUserBadges(ctx.user.id)),
  }),

  // ─── VIDEOS ─────────────────────────────────────────────────────────────
  videos: router({
    list: publicProcedure
      .input(z.object({ search: z.string().optional(), category: z.string().optional() }))
      .query(async ({ input }) => {
        const db = await getDb();
        if (!db) return [];
        let results = await db.select().from(videos).where(eq(videos.isActive, true)).orderBy(desc(videos.createdAt));
        if (input.category && input.category !== "Semua") results = results.filter(v => v.category === input.category);
        if (input.search) {
          const s = input.search.toLowerCase();
          results = results.filter(v => v.title.toLowerCase().includes(s));
        }
        return results;
      }),
    add: protectedProcedure
      .input(z.object({ title: z.string().min(1), description: z.string().optional(), youtubeUrl: z.string(), category: z.string(), level: z.string().optional() }))
      .mutation(async ({ ctx, input }) => {
        if (!canManageContent(ctx.user.role)) throw new Error("Forbidden");
        const db = await getDb();
        if (!db) throw new Error("Database not available");
        await db.insert(videos).values({ title: input.title, youtubeUrl: input.youtubeUrl, description: input.description, category: input.category, level: input.level, addedBy: ctx.user.id });
        return { success: true };
      }),
    delete: protectedProcedure
      .input(z.object({ id: z.number() }))
      .mutation(async ({ ctx, input }) => {
        if (!canManageContent(ctx.user.role)) throw new Error("Forbidden");
        const db = await getDb();
        if (!db) throw new Error("Database not available");
        await db.update(videos).set({ isActive: false }).where(eq(videos.id, input.id));
        return { success: true };
      }),
  }),

  // ─── EXTRA EXERCISES ─────────────────────────────────────────────────────
  extraExercises: router({
    list: publicProcedure
      .input(z.object({ subject: z.string().optional(), level: z.string().optional() }))
      .query(async ({ input }) => {
        const db = await getDb();
        if (!db) return [];
        let results = await db.select().from(extraExercises).where(eq(extraExercises.isActive, true));
        if (input.subject && input.subject !== "Semua") results = results.filter(e => e.subject === input.subject);
        if (input.level && input.level !== "Semua") results = results.filter(e => e.level === input.level);
        return results;
      }),
  }),

  // ─── OTHER SUBJECTS ──────────────────────────────────────────────────────
  otherSubjects: router({
    list: publicProcedure
      .input(z.object({ subject: z.string().optional() }))
      .query(async ({ input }) => {
        const db = await getDb();
        if (!db) return [];
        let results = await db.select().from(otherSubjectMaterials).where(eq(otherSubjectMaterials.isActive, true));
        if (input.subject && input.subject !== "Semua") results = results.filter(m => m.subject === input.subject);
        return results;
      }),
  }),

  // ─── BIODATA ─────────────────────────────────────────────────────────────
  biodata: router({
    getStudent: protectedProcedure.query(async ({ ctx }) => {
      const db = await getDb();
      if (!db) return null;
      const result = await db.select().from(studentProfiles).where(eq(studentProfiles.userId, ctx.user.id)).limit(1);
      return result[0] || null;
    }),
    getParent: protectedProcedure.query(async ({ ctx }) => {
      const db = await getDb();
      if (!db) return null;
      const result = await db.select().from(parentProfiles).where(eq(parentProfiles.userId, ctx.user.id)).limit(1);
      return result[0] || null;
    }),
    saveStudent: protectedProcedure
      .input(z.object({
        fullName: z.string().min(1),
        nickname: z.string().optional(),
        birthDate: z.string().optional(),
        birthPlace: z.string().optional(),
        gender: z.enum(["L", "P"]).optional(),
        schoolName: z.string().optional(),
        schoolLevel: z.enum(["TK", "SD", "SMP", "SMA", "Lainnya"]).optional(),
        grade: z.string().optional(),
        address: z.string().optional(),
        city: z.string().optional(),
        province: z.string().optional(),
      }))
      .mutation(async ({ ctx, input }) => {
        const db = await getDb();
        if (!db) throw new Error("Database not available");
        const existing = await db.select().from(studentProfiles).where(eq(studentProfiles.userId, ctx.user.id)).limit(1);
        if (existing[0]) {
          await db.update(studentProfiles).set(input).where(eq(studentProfiles.userId, ctx.user.id));
        } else {
          await db.insert(studentProfiles).values({ userId: ctx.user.id, ...input });
        }
        return { success: true };
      }),
    saveParent: protectedProcedure
      .input(z.object({
        parentName: z.string().min(1),
        relationship: z.enum(["Ayah", "Ibu", "Wali"]).optional(),
        phone: z.string().min(1),
        email: z.string().optional(),
        occupation: z.string().optional(),
        address: z.string().optional(),
        city: z.string().optional(),
        province: z.string().optional(),
        institutionName: z.string().optional(),
        subscriptionInfo: z.string().optional(),
      }))
      .mutation(async ({ ctx, input }) => {
        const db = await getDb();
        if (!db) throw new Error("Database not available");
        const existing = await db.select().from(parentProfiles).where(eq(parentProfiles.userId, ctx.user.id)).limit(1);
        if (existing[0]) {
          await db.update(parentProfiles).set(input).where(eq(parentProfiles.userId, ctx.user.id));
        } else {
          await db.insert(parentProfiles).values({ userId: ctx.user.id, ...input });
        }
        await db.update(users).set({ biodataCompleted: true }).where(eq(users.id, ctx.user.id));
        return { success: true };
      }),
  }),

  // ─── ADMIN ───────────────────────────────────────────────────────────────
  admin: router({
    getUsers: protectedProcedure.query(async ({ ctx }) => {
      if (ctx.user.role !== "admin") throw new Error("Forbidden");
      return getAllUsers();
    }),
    updateUserRole: protectedProcedure
      .input(z.object({ userId: z.number(), role: z.enum(["user", "admin", "school_manager", "teacher"]) }))
      .mutation(async ({ ctx, input }) => {
        if (ctx.user.role !== "admin") throw new Error("Forbidden");
        await updateUserRole(input.userId, input.role);
        return { success: true };
      }),
    getSchools: protectedProcedure.query(async ({ ctx }) => {
      if (ctx.user.role !== "admin") throw new Error("Forbidden");
      const db = await getDb();
      if (!db) return [];
      return db.select().from(schools).orderBy(desc(schools.createdAt));
    }),
    addSchool: protectedProcedure
      .input(z.object({ name: z.string().min(1), city: z.string().optional(), province: z.string().optional(), address: z.string().optional() }))
      .mutation(async ({ ctx, input }) => {
        if (ctx.user.role !== "admin") throw new Error("Forbidden");
        const db = await getDb();
        if (!db) throw new Error("Database not available");
        await db.insert(schools).values(input);
        return { success: true };
      }),
    deleteSchool: protectedProcedure
      .input(z.object({ id: z.number() }))
      .mutation(async ({ ctx, input }) => {
        if (ctx.user.role !== "admin") throw new Error("Forbidden");
        const db = await getDb();
        if (!db) throw new Error("Database not available");
        await db.update(schools).set({ isActive: false }).where(eq(schools.id, input.id));
        return { success: true };
      }),
    verifyUser: protectedProcedure
      .input(z.object({ userId: z.number(), status: z.enum(["verified", "rejected"]), note: z.string().optional() }))
      .mutation(async ({ ctx, input }) => {
        if (ctx.user.role !== "admin") throw new Error("Forbidden");
        const db = await getDb();
        if (!db) throw new Error("Database not available");
        await db.update(users).set({
          verificationStatus: input.status,
          verifiedAt: new Date(),
          verifiedBy: ctx.user.id,
          verificationNote: input.note,
        }).where(eq(users.id, input.userId));
        return { success: true };
      }),
  }),

  // ─── ADMIN EXERCISE MANAGEMENT ─────────────────────────────────────────
  adminExercises: router({
    // List all exercises for a level (admin/teacher)
    listByLevel: protectedProcedure
      .input(z.object({ levelId: z.number(), isAssessment: z.boolean().optional() }))
      .query(async ({ ctx, input }) => {
        if (!canManageContent(ctx.user.role)) throw new Error('Forbidden');
        const db = await getDb();
        if (!db) return [];
        const { exercises: exercisesTable } = await import('../drizzle/schema');
        let q = db.select().from(exercisesTable).where(eq(exercisesTable.levelId, input.levelId));
        const results = await q.orderBy(asc(exercisesTable.orderIndex));
        if (input.isAssessment !== undefined) return results.filter(e => e.isAssessment === input.isAssessment);
        return results;
      }),

    // Add a new exercise
    add: protectedProcedure
      .input(z.object({
        levelId: z.number(),
        lessonId: z.number().optional(),
        exerciseType: z.enum(['addition', 'subtraction', 'multiplication', 'division', 'mixed', 'story_problem', 'finger_recognition', 'comparison']),
        question: z.string().min(1),
        operand1: z.number().optional(),
        operand2: z.number().optional(),
        operator: z.string().optional(),
        correctAnswer: z.number(),
        options: z.array(z.number()).optional(),
        hint: z.string().optional(),
        storyContext: z.string().optional(),
        difficulty: z.enum(['easy', 'medium', 'hard']).optional(),
        isAssessment: z.boolean().optional(),
        orderIndex: z.number().optional(),
      }))
      .mutation(async ({ ctx, input }) => {
        if (!canManageContent(ctx.user.role)) throw new Error('Forbidden');
        const db = await getDb();
        if (!db) throw new Error('Database not available');
        const { exercises: exercisesTable } = await import('../drizzle/schema');
        const options = validateStoredOptions(input.options, input.correctAnswer);
        await db.insert(exercisesTable).values({
          levelId: input.levelId,
          lessonId: input.lessonId,
          exerciseType: input.exerciseType,
          question: input.question,
          operand1: input.operand1,
          operand2: input.operand2,
          operator: input.operator,
          correctAnswer: input.correctAnswer,
          options,
          hint: input.hint,
          storyContext: input.storyContext,
          difficulty: input.difficulty ?? 'easy',
          isAssessment: input.isAssessment ?? false,
          orderIndex: input.orderIndex ?? 0,
        });
        return { success: true };
      }),

    // Update an exercise
    update: protectedProcedure
      .input(z.object({
        id: z.number(),
        question: z.string().min(1).optional(),
        operand1: z.number().optional(),
        operand2: z.number().optional(),
        operator: z.string().optional(),
        correctAnswer: z.number().optional(),
        options: z.array(z.number()).optional(),
        hint: z.string().optional(),
        storyContext: z.string().optional(),
        difficulty: z.enum(['easy', 'medium', 'hard']).optional(),
        isAssessment: z.boolean().optional(),
        orderIndex: z.number().optional(),
      }))
      .mutation(async ({ ctx, input }) => {
        if (!canManageContent(ctx.user.role)) throw new Error('Forbidden');
        const db = await getDb();
        if (!db) throw new Error('Database not available');
        const { exercises: exercisesTable } = await import('../drizzle/schema');
        const { id, options, correctAnswer, ...rest } = input;
        const updates: Record<string, any> = { ...rest };
        for (const key of Object.keys(updates)) {
          if (updates[key] === undefined) delete updates[key];
        }

        if (options !== undefined || correctAnswer !== undefined) {
          const [existing] = await db.select().from(exercisesTable).where(eq(exercisesTable.id, id)).limit(1);
          if (!existing) throw new Error("Soal tidak ditemukan");
          const nextCorrectAnswer = correctAnswer ?? existing.correctAnswer;
          const nextOptions = options !== undefined ? options : (existing.options as number[] | null);
          updates.options = validateStoredOptions(nextOptions, nextCorrectAnswer);
        }

        if (Object.keys(updates).length > 0) {
          await db.update(exercisesTable).set(updates).where(eq(exercisesTable.id, id));
        }
        return { success: true };
      }),

    // Delete an exercise
    delete: protectedProcedure
      .input(z.object({ id: z.number() }))
      .mutation(async ({ ctx, input }) => {
        if (!canManageContent(ctx.user.role)) throw new Error('Forbidden');
        const db = await getDb();
        if (!db) throw new Error('Database not available');
        const { exercises: exercisesTable } = await import('../drizzle/schema');
        await db.delete(exercisesTable).where(eq(exercisesTable.id, input.id));
        return { success: true };
      }),

    // Bulk import exercises from parsed CSV rows
    bulkImportCSV: protectedProcedure
      .input(z.object({
        levelId: z.number(),
        isAssessment: z.boolean().default(false),
        rows: z.array(z.object({
          question: z.string().min(1),
          correctAnswer: z.number(),
          option1: z.number(),
          option2: z.number(),
          option3: z.number(),
          option4: z.number(),
          hint: z.string().optional(),
          difficulty: z.enum(['easy', 'medium', 'hard']).optional(),
          exerciseType: z.enum(['addition', 'subtraction', 'multiplication', 'division', 'mixed', 'story_problem', 'finger_recognition', 'comparison']).optional(),
        })),
      }))
      .mutation(async ({ ctx, input }) => {
        if (!canManageContent(ctx.user.role)) throw new Error('Forbidden');
        const db = await getDb();
        if (!db) throw new Error('Database not available');
        const { exercises: exercisesTable } = await import('../drizzle/schema');

        const results: { row: number; success: boolean; error?: string }[] = [];
        let successCount = 0;

        for (let i = 0; i < input.rows.length; i++) {
          const row = input.rows[i];
          try {
            const options = normalizeOptionList([row.option1, row.option2, row.option3, row.option4]);
            if (options.length < 2) {
              results.push({ row: i + 1, success: false, error: 'Minimal dua pilihan jawaban yang berbeda' });
              continue;
            }
            // Ensure correctAnswer is among the distinct options
            if (!options.includes(row.correctAnswer)) {
              results.push({ row: i + 1, success: false, error: 'Jawaban benar harus ada di salah satu pilihan (option1-option4)' });
              continue;
            }
            await db.insert(exercisesTable).values({
              levelId: input.levelId,
              exerciseType: row.exerciseType ?? 'mixed',
              question: row.question,
              correctAnswer: row.correctAnswer,
              options: options,
              hint: row.hint ?? null,
              difficulty: row.difficulty ?? 'easy',
              isAssessment: input.isAssessment,
              orderIndex: 0,
            });
            successCount++;
            results.push({ row: i + 1, success: true });
          } catch (err: unknown) {
            const msg = err instanceof Error ? err.message : 'Unknown error';
            results.push({ row: i + 1, success: false, error: msg });
          }
        }

        return { successCount, totalRows: input.rows.length, results };
      }),
  }),

  // ─── FILE UPLOAD ─────────────────────────────────────────────────────────
  // Student-facing materials list (approved materials visible to all logged-in users)
  materials: router({
    // Returns a short-lived token (5 min) for viewing a specific material in iframe
    getViewToken: protectedProcedure
      .input(z.object({ id: z.number() }))
      .query(async ({ ctx, input }) => {
        const db = await getDb();
        if (!db) throw new Error('Database unavailable');
        const rows = await db.select().from(teacherMaterials)
          .where(and(
            eq(teacherMaterials.id, input.id),
            eq(teacherMaterials.isActive, true),
            eq(teacherMaterials.status, "approved"),
          ));
        if (!rows.length) throw new Error('Material not found');
        const { token } = createMaterialViewToken(input.id, ctx.user.id);
        return { token, fileType: rows[0].fileType };
      }),
    getAll: protectedProcedure
      .input(z.object({
        subject: z.string().optional(),
        gradeLevel: z.string().optional(),
      }).optional())
      .query(async ({ input }) => {
        const db = await getDb();
        if (!db) return [];
        let query = db.select({
          id: teacherMaterials.id,
          title: teacherMaterials.title,
          description: teacherMaterials.description,
          subject: teacherMaterials.subject,
          gradeLevel: teacherMaterials.gradeLevel,
          fileType: teacherMaterials.fileType,
          fileSize: teacherMaterials.fileSize,
          createdAt: teacherMaterials.createdAt,
        }).from(teacherMaterials)
          .where(and(eq(teacherMaterials.isActive, true), eq(teacherMaterials.status, "approved")));
        const rows = await query.orderBy(desc(teacherMaterials.createdAt));
        return rows;
      }),
  }),

  upload: router({
    // Get a presigned upload URL for material files
    getUploadUrl: protectedProcedure
      .input(z.object({ filename: z.string(), contentType: z.string() }))
      .mutation(async ({ ctx, input }) => {
        if (!canManageContent(ctx.user.role)) throw new Error('Forbidden');
        // Return a server-side upload endpoint URL
        return { uploadEndpoint: '/api/upload/material', filename: input.filename, contentType: input.contentType };
      }),
  }),

  // ─── TEACHER PORTAL ──────────────────────────────────────────────────────
  teacher: router({
    getMaterials: protectedProcedure.query(async ({ ctx }) => {
      if (!canManageContent(ctx.user.role)) throw new Error("Forbidden");
      const db = await getDb();
      if (!db) return [];
      if (ctx.user.role === "admin") {
        return db.select().from(teacherMaterials).where(eq(teacherMaterials.isActive, true)).orderBy(desc(teacherMaterials.createdAt));
      }
      return db.select().from(teacherMaterials)
        .where(and(eq(teacherMaterials.uploadedBy, ctx.user.id), eq(teacherMaterials.isActive, true)))
        .orderBy(desc(teacherMaterials.createdAt));
    }),
    addMaterial: protectedProcedure
      .input(z.object({
        title: z.string().min(1),
        description: z.string().optional(),
        subject: z.string().min(1),
        gradeLevel: z.string().optional(),
        fileUrl: z.string().trim().url().refine(
          value => /^https?:\/\//i.test(value),
          "URL file harus menggunakan http atau https",
        ),
        fileType: z.enum(["pdf", "ppt", "pptx", "doc", "docx"]),
        fileSize: z.number().optional(),
      }))
      .mutation(async ({ ctx, input }) => {
        if (!canManageContent(ctx.user.role)) throw new Error("Forbidden");
        const db = await getDb();
        if (!db) throw new Error("Database not available");
        await db.insert(teacherMaterials).values({ ...input, schoolId: ctx.user.schoolId ?? 1, uploadedBy: ctx.user.id, status: 'approved' });
        return { success: true };
      }),
    getExercises: protectedProcedure.query(async ({ ctx }) => {
      if (!canManageContent(ctx.user.role)) throw new Error("Forbidden");
      const db = await getDb();
      if (!db) return [];
      if (ctx.user.role === "admin") {
        return db.select().from(teacherExercises).where(eq(teacherExercises.isActive, true)).orderBy(desc(teacherExercises.createdAt));
      }
      return db.select().from(teacherExercises)
        .where(and(eq(teacherExercises.uploadedBy, ctx.user.id), eq(teacherExercises.isActive, true)))
        .orderBy(desc(teacherExercises.createdAt));
    }),
    addExercise: protectedProcedure
      .input(z.object({
        title: z.string().min(1),
        description: z.string().optional(),
        subject: z.string().min(1),
        gradeLevel: z.string().optional(),
        questions: z.array(z.object({
          question: z.string(),
          type: z.string(),
          options: z.array(z.string()).optional(),
          correctAnswer: z.string(),
          explanation: z.string().optional(),
        })),
      }))
      .mutation(async ({ ctx, input }) => {
        if (!canManageContent(ctx.user.role)) throw new Error("Forbidden");
        const db = await getDb();
        if (!db) throw new Error("Database not available");
        await db.insert(teacherExercises).values({
          ...input,
          schoolId: ctx.user.schoolId ?? 1,
          uploadedBy: ctx.user.id,
          totalQuestions: input.questions.length,
        });
        return { success: true };
      }),
  }),
});

export type AppRouter = typeof appRouter;
