/**
 * Helpers for preparing exercises for students.
 *
 * The answer key must stay on the server. The student-facing payload only
 * contains the question and a ready-to-render list of answer options.
 */

function toFiniteNumber(value: unknown): number | null {
  if (typeof value === "number") return Number.isFinite(value) ? value : null;
  if (typeof value === "string" && value.trim() !== "") {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}

export function normalizeOptionList(options: unknown): number[] {
  if (!Array.isArray(options)) return [];
  const seen = new Set<number>();
  const result: number[] = [];
  for (const raw of options) {
    const value = toFiniteNumber(raw);
    if (value === null || seen.has(value)) continue;
    seen.add(value);
    result.push(value);
  }
  return result;
}

/**
 * Build deterministic multiple-choice options from a question's stored
 * options. Answer `0` is a valid option and must never be filtered out.
 * If the stored options are missing/insufficient, distractors are generated
 * around the correct answer so the question is always answerable.
 */
export function buildStudentOptions(correctAnswer: number, options: unknown): number[] {
  const stored = normalizeOptionList(options);
  if (stored.length >= 2) {
    return stored.includes(correctAnswer) ? stored : [...stored, correctAnswer];
  }

  const generated = new Set<number>([correctAnswer]);
  for (let delta = 1; generated.size < 4 && delta <= 1000; delta++) {
    if (correctAnswer - delta >= 0) generated.add(correctAnswer - delta);
    if (generated.size < 4) generated.add(correctAnswer + delta);
  }
  return Array.from(generated).sort((a, b) => a - b);
}

/**
 * Remove the answer key before sending an exercise to a student's browser.
 */
export function toStudentExercise<T extends { correctAnswer: number; options?: unknown }>(
  exercise: T,
): Omit<T, "correctAnswer"> & { options: number[] } {
  const { correctAnswer, ...rest } = exercise;
  return {
    ...(rest as Omit<T, "correctAnswer">),
    options: buildStudentOptions(correctAnswer, exercise.options),
  };
}

/**
 * Grade a practice answer using the answer key stored on the server.
 * Points are only awarded on the first correct attempt for that question.
 */
export function gradePracticeAnswer(
  correctAnswer: number,
  userAnswer: number,
  alreadyAnsweredCorrectly: boolean,
): { isCorrect: boolean; pointsEarned: number } {
  const isCorrect = userAnswer === correctAnswer;
  return {
    isCorrect,
    pointsEarned: isCorrect && !alreadyAnsweredCorrectly ? 10 : 0,
  };
}

export type AssessmentAnswerInput = { exerciseId: number; userAnswer: number };

/**
 * Grade an assessment against every stored assessment question. Answers for
 * unknown question IDs are ignored and unanswered questions count as wrong.
 */
export function gradeAssessmentAnswers<T extends { id: number; correctAnswer: number }>(
  questions: T[],
  answers: AssessmentAnswerInput[],
) {
  const questionIds = new Set(questions.map(question => question.id));
  const answerMap = new Map<number, number>();
  for (const answer of answers) {
    if (questionIds.has(answer.exerciseId)) answerMap.set(answer.exerciseId, answer.userAnswer);
  }

  const graded = questions.map(question => {
    const userAnswer = answerMap.get(question.id) ?? -1;
    return { question, userAnswer, isCorrect: userAnswer === question.correctAnswer };
  });
  const total = questions.length;
  const correct = graded.filter(item => item.isCorrect).length;
  const score = total > 0 ? Math.round((correct / total) * 100) : 0;

  return { graded, correct, total, score, passed: score >= 70 };
}

export type AssessmentProgressSnapshot = {
  assessmentScore?: number | null;
  assessmentPassed?: boolean | null;
  completedAt?: Date | null;
};

/**
 * Decide how an assessment attempt changes progress. A passing attempt is
 * sticky: a later failed retake never removes the pass, lowers the best score,
 * or grants the first-pass bonus/unlock again.
 */
export function planAssessmentProgress(
  existing: AssessmentProgressSnapshot | null | undefined,
  score: number,
  passedThisAttempt: boolean,
) {
  const alreadyPassed = Boolean(existing?.assessmentPassed);
  const bestScore = Math.max(existing?.assessmentScore ?? 0, score);
  const passedOverall = alreadyPassed || passedThisAttempt;
  const progressUpdate: Record<string, unknown> = {
    assessmentScore: bestScore,
    assessmentPassed: passedOverall,
  };

  let bonusPoints = 0;
  let unlockNextLevel = false;
  let needsCompletedAt = false;

  if (passedThisAttempt) {
    progressUpdate.status = "completed";
    if (!existing?.completedAt) needsCompletedAt = true;
    if (!alreadyPassed) {
      bonusPoints = score >= 90 ? 100 : score >= 80 ? 75 : 50;
      unlockNextLevel = true;
    }
  }

  return {
    alreadyPassed,
    bestScore,
    passedOverall,
    progressUpdate,
    bonusPoints,
    unlockNextLevel,
    needsCompletedAt,
  };
}
