import { describe, expect, it } from "vitest";
import {
  buildStudentOptions,
  gradeAssessmentAnswers,
  gradePracticeAnswer,
  planAssessmentProgress,
  toStudentExercise,
} from "../shared/exercises";

describe("buildStudentOptions", () => {
  it("preserves answer option 0", () => {
    expect(buildStudentOptions(0, [0, 1, 2, 3])).toEqual([0, 1, 2, 3]);
  });

  it("adds the correct answer when stored options omit it", () => {
    const options = buildStudentOptions(7, [5, 6, 8]);
    expect(options).toContain(7);
    expect(new Set(options).size).toBe(options.length);
  });

  it("generates four non-negative distinct options when none are stored", () => {
    const options = buildStudentOptions(0, null);
    expect(options).toHaveLength(4);
    expect(options).toContain(0);
    expect(options.every(n => n >= 0)).toBe(true);
    expect(new Set(options).size).toBe(4);
  });

  it("removes duplicates and non-numeric values", () => {
    expect(buildStudentOptions(7, ["7", 7, 5, "x", null, 6])).toEqual([7, 5, 6]);
  });
});

describe("toStudentExercise", () => {
  it("removes the answer key and always returns renderable options", () => {
    const result = toStudentExercise({
      id: 12,
      question: "7 + 0 = ?",
      correctAnswer: 7,
      options: null,
      isAssessment: false,
    });
    expect(result).not.toHaveProperty("correctAnswer");
    expect(result.question).toBe("7 + 0 = ?");
    expect(result.options).toContain(7);
    expect(result.options.length).toBeGreaterThanOrEqual(2);
  });
});

describe("gradePracticeAnswer", () => {
  it("awards 10 points for the first correct attempt", () => {
    expect(gradePracticeAnswer(7, 7, false)).toEqual({ isCorrect: true, pointsEarned: 10 });
  });

  it("does not award practice points again for the same question", () => {
    expect(gradePracticeAnswer(7, 7, true)).toEqual({ isCorrect: true, pointsEarned: 0 });
  });

  it("grades a wrong answer using the stored key", () => {
    expect(gradePracticeAnswer(7, 3, false)).toEqual({ isCorrect: false, pointsEarned: 0 });
  });
});

describe("gradeAssessmentAnswers", () => {
  const questions = [
    { id: 1, correctAnswer: 7 },
    { id: 2, correctAnswer: 0 },
    { id: 3, correctAnswer: 5 },
  ];

  it("ignores foreign question IDs and counts unanswered questions as wrong", () => {
    const result = gradeAssessmentAnswers(questions, [
      { exerciseId: 1, userAnswer: 7 },
      { exerciseId: 2, userAnswer: 0 },
      { exerciseId: 999, userAnswer: 5 },
    ]);
    expect(result.correct).toBe(2);
    expect(result.total).toBe(3);
    expect(result.score).toBe(67);
    expect(result.passed).toBe(false);
    expect(result.graded[2]).toMatchObject({ userAnswer: -1, isCorrect: false });
  });

  it("uses only the stored key, not any client-provided correctAnswer", () => {
    const result = gradeAssessmentAnswers(questions, [
      { exerciseId: 1, userAnswer: 0, correctAnswer: 0 } as any,
      { exerciseId: 2, userAnswer: 1, correctAnswer: 1 } as any,
      { exerciseId: 3, userAnswer: 4, correctAnswer: 4 } as any,
    ]);
    expect(result.correct).toBe(0);
    expect(result.score).toBe(0);
  });

  it("passes exactly at the 70 percent threshold", () => {
    const tenQuestions = Array.from({ length: 10 }, (_, index) => ({ id: index + 1, correctAnswer: index + 1 }));
    const answers = tenQuestions.map((question, index) => ({
      exerciseId: question.id,
      userAnswer: index < 7 ? question.correctAnswer : -99,
    }));
    const atThreshold = gradeAssessmentAnswers(tenQuestions, answers);
    expect(atThreshold.score).toBe(70);
    expect(atThreshold.passed).toBe(true);

    const belowThreshold = gradeAssessmentAnswers(tenQuestions, answers.map((answer, index) => (
      index === 6 ? { ...answer, userAnswer: -99 } : answer
    )));
    expect(belowThreshold.score).toBe(60);
    expect(belowThreshold.passed).toBe(false);
  });
});

describe("planAssessmentProgress", () => {
  it("awards the first-pass bonus and unlocks the next level", () => {
    const plan = planAssessmentProgress(null, 80, true);
    expect(plan.alreadyPassed).toBe(false);
    expect(plan.bestScore).toBe(80);
    expect(plan.progressUpdate).toMatchObject({
      assessmentScore: 80,
      assessmentPassed: true,
      status: "completed",
    });
    expect(plan.bonusPoints).toBe(75);
    expect(plan.unlockNextLevel).toBe(true);
    expect(plan.needsCompletedAt).toBe(true);
  });

  it("does not mark a failed first attempt as passed", () => {
    const plan = planAssessmentProgress(null, 40, false);
    expect(plan.bestScore).toBe(40);
    expect(plan.passedOverall).toBe(false);
    expect(plan.progressUpdate).toMatchObject({ assessmentScore: 40, assessmentPassed: false });
    expect(plan.progressUpdate).not.toHaveProperty("status");
    expect(plan.bonusPoints).toBe(0);
    expect(plan.unlockNextLevel).toBe(false);
  });

  it("keeps a previous pass and best score when a retake fails", () => {
    const completedAt = new Date("2026-01-01T00:00:00Z");
    const plan = planAssessmentProgress(
      { assessmentScore: 90, assessmentPassed: true, completedAt },
      40,
      false,
    );
    expect(plan.passedOverall).toBe(true);
    expect(plan.bestScore).toBe(90);
    expect(plan.progressUpdate).toMatchObject({ assessmentScore: 90, assessmentPassed: true });
    expect(plan.progressUpdate).not.toHaveProperty("status");
    expect(plan.bonusPoints).toBe(0);
    expect(plan.unlockNextLevel).toBe(false);
    expect(plan.needsCompletedAt).toBe(false);
  });

  it("never grants the first-pass bonus twice, but records a better score", () => {
    const plan = planAssessmentProgress(
      { assessmentScore: 90, assessmentPassed: true, completedAt: new Date() },
      100,
      true,
    );
    expect(plan.bestScore).toBe(100);
    expect(plan.progressUpdate).toMatchObject({
      assessmentScore: 100,
      assessmentPassed: true,
      status: "completed",
    });
    expect(plan.bonusPoints).toBe(0);
    expect(plan.unlockNextLevel).toBe(false);
    expect(plan.needsCompletedAt).toBe(false);
  });
});
