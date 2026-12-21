import { beforeEach, describe, expect, it, vi } from "vitest";
import type { TrpcContext } from "./_core/context";

vi.mock("./db", async (importOriginal) => {
  const actual = await importOriginal<typeof import("./db")>();
  return {
    ...actual,
    getDb: vi.fn(),
    getExercisesByLevel: vi.fn(),
    submitExerciseAttempt: vi.fn(),
    submitAssessment: vi.fn(),
    completeLesson: vi.fn(),
  };
});

import { appRouter } from "./routers";
import * as db from "./db";

type Role = "user" | "admin" | "teacher" | "school_manager";

function createAuthContext(role: Role = "user"): TrpcContext {
  return {
    user: {
      id: 1,
      openId: "test-user-openid",
      email: "test@example.com",
      name: "Test User",
      loginMethod: "test",
      role,
      schoolId: null,
      totalPoints: 0,
      currentLevelId: 1,
      verificationStatus: "pending",
      subscriptionType: "trial",
      verifiedAt: null,
      verifiedBy: null,
      verificationNote: null,
      biodataCompleted: false,
      createdAt: new Date(),
      updatedAt: new Date(),
      lastSignedIn: new Date(),
    },
    req: { protocol: "https", headers: {} } as TrpcContext["req"],
    res: { clearCookie: () => {} } as TrpcContext["res"],
  };
}

function createCapturingDb() {
  let inserted: any;
  const values = vi.fn((row: any) => {
    inserted = row;
    return Promise.resolve();
  });
  const insert = vi.fn(() => ({ values }));
  return { fakeDb: { insert } as any, getInserted: () => inserted, insert };
}

beforeEach(() => {
  vi.clearAllMocks();
});

describe("student-facing exercise payload", () => {
  it("strips correctAnswer and includes options, preserving option 0", async () => {
    vi.mocked(db.getExercisesByLevel).mockResolvedValue([
      { id: 10, levelId: 9, question: "0 + 0 = ?", correctAnswer: 0, options: [0, 1, 2, 3], isAssessment: false },
      { id: 11, levelId: 9, question: "3 + 4 = ?", correctAnswer: 7, options: null, isAssessment: false },
    ] as any);
    const caller = appRouter.createCaller(createAuthContext());
    const result = await caller.exercises.getByLevel({ levelId: 9, isAssessment: false });
    expect(result).toHaveLength(2);
    expect(result[0]).not.toHaveProperty("correctAnswer");
    expect(result[0].options).toEqual([0, 1, 2, 3]);
    expect(result[1]).not.toHaveProperty("correctAnswer");
    expect(result[1].options).toContain(7);
    expect(result[1].options.length).toBeGreaterThanOrEqual(4);
  });

  it("strips correctAnswer from assessment questions too", async () => {
    vi.mocked(db.getExercisesByLevel).mockResolvedValue([
      { id: 20, levelId: 9, question: "6 + 1 = ?", correctAnswer: 7, options: [7, 5, 6, 8], isAssessment: true },
    ] as any);
    const caller = appRouter.createCaller(createAuthContext());
    const result = await caller.assessment.getQuestions({ levelId: 9 });
    expect(result[0]).not.toHaveProperty("correctAnswer");
    expect(result[0].options).toContain(7);
  });
});

describe("server-authoritative mutations", () => {
  it("exercise submit ignores spoofed correctAnswer and levelId", async () => {
    vi.mocked(db.submitExerciseAttempt).mockResolvedValue({ isCorrect: true, pointsEarned: 10, correctAnswer: 7, levelId: 9 });
    const caller = appRouter.createCaller(createAuthContext());
    const result = await caller.exercises.submit({
      exerciseId: 10,
      userAnswer: 7,
      correctAnswer: 0,
      levelId: 999,
    } as any);
    expect(db.submitExerciseAttempt).toHaveBeenCalledWith({
      userId: 1,
      exerciseId: 10,
      userAnswer: 7,
      timeSpentMs: 0,
    });
    expect(result).toMatchObject({ isCorrect: true, pointsEarned: 10, correctAnswer: 7 });
    expect(result.message).toContain("+10 poin");
  });

  it("assessment submit ignores spoofed correctAnswer", async () => {
    vi.mocked(db.submitAssessment).mockResolvedValue({
      score: 100, passed: true, alreadyPassed: false, bestScore: 100,
      correct: 1, total: 1, bonusPoints: 100, message: "ok",
    });
    const caller = appRouter.createCaller(createAuthContext());
    await caller.assessment.submit({
      levelId: 9,
      answers: [{ exerciseId: 1, userAnswer: 0, correctAnswer: 7 }],
    } as any);
    expect(db.submitAssessment).toHaveBeenCalledWith(1, 9, [{ exerciseId: 1, userAnswer: 0 }]);
  });

  it("completeLesson ignores spoofed levelId and pointsEarned", async () => {
    vi.mocked(db.completeLesson).mockResolvedValue({
      awarded: true, alreadyCompleted: false, pointsEarned: 10,
      lessonsCompleted: 1, totalLessons: 3, levelId: 9,
    });
    const caller = appRouter.createCaller(createAuthContext());
    const result = await caller.progress.completeLesson({ lessonId: 55, levelId: 999, pointsEarned: 99999 } as any);
    expect(db.completeLesson).toHaveBeenCalledWith(1, 55);
    expect(result.pointsEarned).toBe(10);
  });
});

describe("teacher portal permissions and answer options", () => {
  it("allows a teacher to add a video and records the author", async () => {
    const { fakeDb, getInserted } = createCapturingDb();
    vi.mocked(db.getDb).mockResolvedValue(fakeDb);
    const caller = appRouter.createCaller(createAuthContext("teacher"));
    await expect(caller.videos.add({
      title: "Tutorial",
      youtubeUrl: "https://youtu.be/abcdefghijk",
      category: "Tutorial",
    })).resolves.toEqual({ success: true });
    expect(getInserted()).toMatchObject({ title: "Tutorial", addedBy: 1 });
  });

  it("allows a school manager to add a question and keeps option 0", async () => {
    const { fakeDb, getInserted } = createCapturingDb();
    vi.mocked(db.getDb).mockResolvedValue(fakeDb);
    const caller = appRouter.createCaller(createAuthContext("school_manager"));
    await expect(caller.adminExercises.add({
      levelId: 9,
      exerciseType: "subtraction",
      question: "1 - 1 = ?",
      correctAnswer: 0,
      options: [0, 1, 2, 3],
    })).resolves.toEqual({ success: true });
    expect(getInserted()).toMatchObject({ correctAnswer: 0, options: [0, 1, 2, 3] });
  });

  it("rejects stored options that do not include the correct answer", async () => {
    const { fakeDb, insert } = createCapturingDb();
    vi.mocked(db.getDb).mockResolvedValue(fakeDb);
    const caller = appRouter.createCaller(createAuthContext("teacher"));
    await expect(caller.adminExercises.add({
      levelId: 9,
      exerciseType: "addition",
      question: "1 + 1 = ?",
      correctAnswer: 2,
      options: [1, 3],
    })).rejects.toThrow("Jawaban benar harus ada di salah satu pilihan");
    expect(insert).not.toHaveBeenCalled();
  });

  it("still rejects a regular user adding a video", async () => {
    const caller = appRouter.createCaller(createAuthContext("user"));
    await expect(caller.videos.add({
      title: "Tutorial", youtubeUrl: "https://youtu.be/abcdefghijk", category: "Tutorial",
    })).rejects.toThrow("Forbidden");
  });
});
