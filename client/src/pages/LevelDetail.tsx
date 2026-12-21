import { useState, useEffect, useRef } from "react";
import { useAuth } from "@/_core/hooks/useAuth";
import { trpc } from "@/lib/trpc";
import { Link, useParams } from "wouter";
import { Button } from "@/components/ui/button";
import FingerHand, { DualHand } from "@/components/FingerHand";
import { ArrowLeft, ArrowRight, CheckCircle, XCircle, Loader2, BookOpen, Pencil, Trophy, Star, Lock } from "lucide-react";
import { toast } from "sonner";
import { getLoginUrl } from "@/const";

type Tab = "learn" | "practice" | "assessment";

export default function LevelDetail() {
  const { id } = useParams<{ id: string }>();
  const levelId = parseInt(id || "1");
  const { isAuthenticated, loading: authLoading } = useAuth();
  const [tab, setTab] = useState<Tab>("learn");
  const [lessonIdx, setLessonIdx] = useState(0);
  const [exerciseIdx, setExerciseIdx] = useState(0);
  const [selectedAnswer, setSelectedAnswer] = useState<number | null>(null);
  const [feedback, setFeedback] = useState<"correct" | "wrong" | null>(null);
  const [correctAnswer, setCorrectAnswer] = useState<number | null>(null);
  const [score, setScore] = useState(0);
  const [answered, setAnswered] = useState(0);
  const [showResult, setShowResult] = useState(false);
  const [assessmentAnswers, setAssessmentAnswers] = useState<Record<number, number>>({});
  const [assessmentSubmitted, setAssessmentSubmitted] = useState(false);
  const [assessmentResult, setAssessmentResult] = useState<any>(null);
  const startTime = useRef<number>(Date.now());

  // levels.getById and exercises.getByLevel are publicProcedures - no auth needed
  const { data: levelData, isLoading: levelLoading } = trpc.levels.getById.useQuery({ id: levelId });
  const { data: exercises, isLoading: exLoading } = trpc.exercises.getByLevel.useQuery({ levelId, isAssessment: false });
  // assessment.getQuestions is protectedProcedure - requires auth
  const { data: assessmentQuestions } = trpc.assessment.getQuestions.useQuery({ levelId }, { enabled: isAuthenticated && tab === "assessment" });
  // progress is protectedProcedure - requires auth
  const { data: progress } = trpc.progress.getByLevel.useQuery({ levelId }, { enabled: isAuthenticated });

  const submitExercise = trpc.exercises.submit.useMutation();
  const completeLesson = trpc.progress.completeLesson.useMutation();
  const submitAssessment = trpc.assessment.submit.useMutation();
  const utils = trpc.useUtils();

  const lessons = levelData?.lessons || [];
  const currentLesson = lessons[lessonIdx];
  const completedLessons = Math.min(progress?.lessonsCompleted ?? 0, lessons.length);
  const currentExercise = exercises?.[exerciseIdx];
  const totalExercises = exercises?.length || 0;

  // Reset exercise state when switching tabs
  useEffect(() => {
    setExerciseIdx(0);
    setSelectedAnswer(null);
    setFeedback(null);
    setCorrectAnswer(null);
    setScore(0);
    setAnswered(0);
    setShowResult(false);
    startTime.current = Date.now();
  }, [tab]);

  const handleAnswerSelect = async (answer: number) => {
    if (selectedAnswer !== null || !currentExercise || submitExercise.isPending) return;
    setSelectedAnswer(answer);
    setFeedback(null);
    setCorrectAnswer(null);

    const timeSpentMs = Date.now() - startTime.current;

    try {
      const result = await submitExercise.mutateAsync({
        exerciseId: currentExercise.id,
        userAnswer: answer,
        timeSpentMs,
      });

      // The server grades the answer and returns the real verdict and key.
      setCorrectAnswer(result.correctAnswer);
      setFeedback(result.isCorrect ? "correct" : "wrong");
      if (result.isCorrect) {
        setScore(s => s + 1);
        toast.success(result.message, { duration: 1500 });
      } else {
        toast.error(result.message, { duration: 1500 });
      }
      setAnswered(a => a + 1);
    } catch (e) {
      console.error(e);
      // Allow the student to retry if saving the attempt failed.
      setSelectedAnswer(null);
      toast.error("Gagal mengirim jawaban. Periksa koneksi lalu coba lagi.");
    }
  };

  const handleNextExercise = () => {
    if (exerciseIdx < totalExercises - 1) {
      setExerciseIdx(i => i + 1);
      setSelectedAnswer(null);
      setFeedback(null);
      setCorrectAnswer(null);
      startTime.current = Date.now();
    } else {
      setShowResult(true);
    }
  };

  const handleLessonComplete = async () => {
    if (!currentLesson) return;
    try {
      const result = await completeLesson.mutateAsync({ lessonId: currentLesson.id });
      await Promise.all([
        utils.progress.getByLevel.invalidate({ levelId }),
        utils.progress.getAll.invalidate(),
        utils.userStats.get.invalidate(),
      ]);
      if (result.alreadyCompleted) {
        toast.info("Pelajaran ini sudah selesai. Tidak ada poin tambahan.");
      } else {
        toast.success(`Pelajaran selesai! +${result.pointsEarned} poin 🎉`);
      }
      if (lessonIdx < lessons.length - 1) {
        setLessonIdx(i => i + 1);
      } else if (!result.alreadyCompleted) {
        toast.success("Semua pelajaran selesai! Coba latihan sekarang! 🎯");
        setTab("practice");
      }
    } catch (e: any) {
      console.error(e);
      toast.error(e?.message || "Gagal menyimpan progres pelajaran");
    }
  };

  const handleAssessmentSubmit = async () => {
    if (!assessmentQuestions) return;
    const answers = assessmentQuestions.map(q => ({
      exerciseId: q.id,
      userAnswer: assessmentAnswers[q.id] ?? -1,
    }));
    try {
      const result = await submitAssessment.mutateAsync({ levelId, answers });
      setAssessmentResult(result);
      setAssessmentSubmitted(true);
      utils.progress.getAll.invalidate();
      utils.userStats.get.invalidate();
    } catch (e) {
      console.error(e);
    }
  };

  if (levelLoading || exLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-indigo-50">
        <Loader2 className="h-10 w-10 animate-spin text-indigo-600" />
      </div>
    );
  }

  if (!levelData) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center gap-4">
        <div className="text-4xl">😕</div>
        <p className="font-body text-gray-600">Level tidak ditemukan</p>
        <Link href="/learn"><Button className="font-body">Kembali</Button></Link>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-b from-indigo-50 to-white">
      {/* Navbar */}
      <nav className="bg-white border-b border-indigo-100 shadow-sm sticky top-0 z-50">
        <div className="container flex items-center justify-between h-16">
          <Link href="/learn" className="flex items-center gap-2 text-indigo-600 hover:text-indigo-800">
            <ArrowLeft className="h-5 w-5" />
            <span className="font-body text-sm">Kembali</span>
          </Link>
          <div className="flex items-center gap-2">
            <span className="text-xl">{levelData.icon}</span>
            <span className="font-game text-lg text-gray-800">{levelData.name}</span>
          </div>
          {progress && (
            <div className="flex items-center gap-1 text-yellow-600 font-body text-sm">
              <Star className="h-4 w-4 fill-yellow-500" />
              {progress.pointsEarned} poin
            </div>
          )}
        </div>
      </nav>

      {/* Tabs */}
      <div className="bg-white border-b border-gray-100">
        <div className="container flex gap-1 py-2">
          {([
            { key: "learn", label: "📖 Materi", icon: BookOpen },
            { key: "practice", label: "✏️ Latihan", icon: Pencil },
            { key: "assessment", label: "🏆 Ujian Level", icon: Trophy },
          ] as const).map(t => (
            <button
              key={t.key}
              onClick={() => setTab(t.key)}
              className={`px-4 py-2 rounded-xl font-body text-sm font-semibold transition-all ${
                tab === t.key
                  ? "bg-indigo-600 text-white shadow-sm"
                  : "text-gray-600 hover:bg-indigo-50"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      <div className="container py-6 max-w-2xl mx-auto">
        {/* ─── LEARN TAB ─────────────────────────────────────────── */}
        {tab === "learn" && (
          <div>
            {lessons.length === 0 ? (
              <div className="text-center py-12">
                <div className="text-5xl mb-3">📚</div>
                <p className="font-body text-gray-500">Belum ada materi untuk level ini.</p>
              </div>
            ) : (
              <>
                {/* Lesson nav */}
                <div className="flex gap-2 mb-6 overflow-x-auto pb-2">
                  {lessons.map((l, i) => (
                    <button
                      key={l.id}
                      onClick={() => setLessonIdx(i)}
                      className={`flex-shrink-0 px-3 py-1.5 rounded-full font-body text-xs font-semibold transition-all ${
                        i === lessonIdx ? "bg-indigo-600 text-white" : "bg-white border border-indigo-200 text-indigo-600"
                      }`}
                    >
                      {i + 1}. {l.title}
                    </button>
                  ))}
                </div>

                {currentLesson && (
                  <div className="bg-white rounded-3xl shadow-sm border border-indigo-100 overflow-hidden">
                    {/* Lesson header */}
                    <div className="bg-gradient-to-r from-indigo-500 to-purple-600 p-6 text-white">
                      <div className="font-body text-xs opacity-80 mb-1">Pelajaran {lessonIdx + 1} dari {lessons.length}</div>
                      <h2 className="font-game text-2xl">{currentLesson.title}</h2>
                      {currentLesson.description && (
                        <p className="font-body text-sm opacity-90 mt-1">{currentLesson.description}</p>
                      )}
                    </div>

                    {/* Lesson content */}
                    <div className="p-6">
                      <LessonContent lesson={currentLesson} levelCode={levelData.code} />

                      <div className="mt-6 flex items-center justify-between">
                        <Button
                          variant="outline"
                          onClick={() => setLessonIdx(i => Math.max(0, i - 1))}
                          disabled={lessonIdx === 0}
                          className="font-body"
                        >
                          <ArrowLeft className="mr-2 h-4 w-4" /> Sebelumnya
                        </Button>
                        <Button
                          onClick={handleLessonComplete}
                          disabled={completeLesson.isPending || lessonIdx < completedLessons || lessonIdx > completedLessons}
                          className="font-body bg-indigo-600 hover:bg-indigo-700 disabled:opacity-70"
                        >
                          {lessonIdx < completedLessons
                            ? "Pelajaran Sudah Selesai"
                            : lessonIdx > completedLessons
                              ? "Selesaikan Pelajaran Sebelumnya"
                              : lessonIdx < lessons.length - 1
                                ? "Selesai & Lanjut"
                                : "Selesai! Ke Latihan"} <ArrowRight className="ml-2 h-4 w-4" />
                        </Button>
                      </div>
                    </div>
                  </div>
                )}
              </>
            )}
          </div>
        )}

        {/* ─── PRACTICE TAB ──────────────────────────────────────── */}
        {tab === "practice" && (
          <div>
            {!isAuthenticated ? (
              <div className="text-center py-12">
                <div className="text-5xl mb-4">🔒</div>
                <h3 className="font-game text-xl text-gray-700 mb-2">Login untuk Mulai Latihan</h3>
                <p className="font-body text-sm text-gray-500 mb-6">Kamu perlu login terlebih dahulu untuk mengerjakan soal latihan dan menyimpan progresmu.</p>
                <a href={getLoginUrl()}>
                  <Button className="font-body bg-indigo-600 hover:bg-indigo-700 text-white px-8 py-3 rounded-2xl">
                    <Lock className="h-4 w-4 mr-2" /> Login Sekarang
                  </Button>
                </a>
              </div>
            ) : exercises === undefined || exercises.length === 0 ? (
              <div className="text-center py-12">
                <div className="text-5xl mb-3">✏️</div>
                <p className="font-body text-gray-500">Belum ada soal latihan untuk level ini.</p>
                <p className="font-body text-xs text-gray-400 mt-2">Soal latihan akan segera ditambahkan oleh admin.</p>
              </div>
            ) : showResult ? (
              <PracticeResult
                score={score}
                total={totalExercises}
                onRetry={() => { setExerciseIdx(0); setSelectedAnswer(null); setFeedback(null); setCorrectAnswer(null); setScore(0); setAnswered(0); setShowResult(false); startTime.current = Date.now(); }}
                onAssessment={() => setTab("assessment")}
              />
            ) : (
              <ExerciseCard
                exercise={currentExercise!}
                exerciseIdx={exerciseIdx}
                totalExercises={totalExercises}
                selectedAnswer={selectedAnswer}
                feedback={feedback}
                correctAnswer={correctAnswer}
                onSelect={handleAnswerSelect}
                onNext={handleNextExercise}
              />
            )}
          </div>
        )}

        {/* ─── ASSESSMENT TAB ────────────────────────────────────── */}
        {tab === "assessment" && (
          <div>
            {!isAuthenticated ? (
              <div className="text-center py-12">
                <div className="text-5xl mb-4">🔒</div>
                <h3 className="font-game text-xl text-gray-700 mb-2">Login untuk Mengikuti Ujian</h3>
                <p className="font-body text-sm text-gray-500 mb-6">Kamu perlu login terlebih dahulu untuk mengikuti ujian dan naik level.</p>
                <a href={getLoginUrl()}>
                  <Button className="font-body bg-purple-600 hover:bg-purple-700 text-white px-8 py-3 rounded-2xl">
                    <Lock className="h-4 w-4 mr-2" /> Login Sekarang
                  </Button>
                </a>
              </div>
            ) : assessmentSubmitted && assessmentResult ? (
              <AssessmentResult
                result={assessmentResult}
                onRetry={() => { setAssessmentSubmitted(false); setAssessmentAnswers({}); setAssessmentResult(null); }}
                onLearn={() => setTab("learn")}
              />
            ) : (
              <AssessmentForm
                questions={assessmentQuestions || []}
                answers={assessmentAnswers}
                onAnswer={(qId, ans) => setAssessmentAnswers(prev => ({ ...prev, [qId]: ans }))}
                onSubmit={handleAssessmentSubmit}
                isSubmitting={submitAssessment.isPending}
              />
            )}
          </div>
        )}
      </div>
    </div>
  );
}

// ─── LESSON CONTENT ──────────────────────────────────────────────────────────
function LessonContent({ lesson, levelCode }: { lesson: any; levelCode: string }) {
  const content = lesson.content as any;

  return (
    <div className="space-y-4">
      {/* Finger formation demo */}
      {lesson.lessonType === "finger_formation" && content?.numbers && (() => {
        // Detect if this is a left-hand (puluhan) lesson from the title
        const isLeftHand = /kiri|puluhan/i.test(lesson.title || "");
        return (
          <div>
            <h3 className="font-game text-lg text-gray-700 mb-4">Formasi Jari</h3>
            <div className="flex flex-wrap gap-6 justify-center">
              {(content.numbers as number[]).map((n: number) => (
                <div key={n} className="flex flex-col items-center gap-1">
                  <FingerHand number={n} hand={isLeftHand ? "left" : "right"} size="md" animated showLabel={false} />
                  <span className="font-game text-sm font-bold text-indigo-700">
                    {isLeftHand ? n * 10 : n}
                  </span>
                </div>
              ))}
            </div>
          </div>
        );
      })()}

      {/* Multiplication dual hand */}
      {lesson.lessonType === "multiplication" && content?.examples && (
        <div>
          <h3 className="font-game text-lg text-gray-700 mb-4">Metode Perkalian Jari</h3>
          <div className="space-y-6">
            {(content.examples as any[]).map((ex: any, i: number) => (
              <div key={i} className="bg-indigo-50 rounded-2xl p-4">
                <DualHand leftNumber={ex.a} rightNumber={ex.b} size="sm" showCalculation />
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Text explanation */}
      {content?.explanation && (
        <div className="bg-blue-50 rounded-2xl p-4">
          <h3 className="font-game text-base text-blue-700 mb-2">📝 Penjelasan</h3>
          <p className="font-body text-sm text-blue-800 leading-relaxed">{content.explanation}</p>
        </div>
      )}

      {/* Steps */}
      {content?.steps && Array.isArray(content.steps) && (
        <div>
          <h3 className="font-game text-base text-gray-700 mb-3">📋 Langkah-langkah</h3>
          <ol className="space-y-2">
            {(content.steps as string[]).map((step: string, i: number) => (
              <li key={i} className="flex gap-3 font-body text-sm text-gray-700">
                <span className="flex-shrink-0 w-6 h-6 bg-indigo-600 text-white rounded-full flex items-center justify-center text-xs font-bold">{i + 1}</span>
                <span>{step}</span>
              </li>
            ))}
          </ol>
        </div>
      )}

      {/* Examples */}
      {content?.examples && Array.isArray(content.examples) && lesson.lessonType !== "multiplication" && (
        <div>
          <h3 className="font-game text-base text-gray-700 mb-3">💡 Contoh</h3>
          <div className="grid grid-cols-2 gap-3">
            {(content.examples as any[]).map((ex: any, i: number) => (
              <div key={i} className="bg-yellow-50 rounded-xl p-3 text-center">
                {typeof ex === "string" ? (
                  <span className="font-game text-lg text-yellow-800">{ex}</span>
                ) : (
                  <>
                    <div className="font-game text-xl text-yellow-800">{ex.question || `${ex.a} ${ex.op || "+"} ${ex.b}`}</div>
                    <div className="font-body text-sm text-yellow-600">= {ex.answer ?? ex.result}</div>
                  </>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Story context */}
      {content?.story && (
        <div className="bg-green-50 rounded-2xl p-4">
          <h3 className="font-game text-base text-green-700 mb-2">📖 Cerita</h3>
          <p className="font-body text-sm text-green-800 leading-relaxed">{content.story}</p>
        </div>
      )}

      {/* Tip */}
      {content?.tip && (
        <div className="bg-purple-50 rounded-2xl p-4 flex gap-3">
          <span className="text-2xl">💡</span>
          <p className="font-body text-sm text-purple-800">{content.tip}</p>
        </div>
      )}

      {/* Points reward */}
      <div className="flex items-center justify-center gap-2 text-yellow-600 font-body text-sm">
        <Star className="h-4 w-4 fill-yellow-500" />
        Selesaikan pelajaran ini untuk mendapat {lesson.pointsReward} poin
      </div>
    </div>
  );
}

// ─── EXERCISE CARD ────────────────────────────────────────────────────────────
function ExerciseCard({ exercise, exerciseIdx, totalExercises, selectedAnswer, feedback, correctAnswer, onSelect, onNext }: {
  exercise: any;
  exerciseIdx: number;
  totalExercises: number;
  selectedAnswer: number | null;
  feedback: "correct" | "wrong" | null;
  correctAnswer: number | null;
  onSelect: (ans: number) => void;
  onNext: () => void;
}) {
  const displayOptions = (exercise.options as number[] | null) ?? [];

  return (
    <div className="bg-white rounded-3xl shadow-sm border border-indigo-100 overflow-hidden">
      {/* Progress */}
      <div className="bg-indigo-50 px-6 py-3">
        <div className="flex items-center justify-between mb-1">
          <span className="font-body text-sm text-indigo-600">Soal {exerciseIdx + 1} dari {totalExercises}</span>
          <span className="font-body text-xs text-gray-500">{exercise.difficulty === "easy" ? "🟢 Mudah" : exercise.difficulty === "medium" ? "🟡 Sedang" : "🔴 Sulit"}</span>
        </div>
        <div className="w-full bg-indigo-200 rounded-full h-2">
          <div className="bg-indigo-600 h-2 rounded-full transition-all" style={{ width: `${((exerciseIdx + 1) / totalExercises) * 100}%` }} />
        </div>
      </div>

      <div className="p-6">
        {/* Story context */}
        {exercise.storyContext && (
          <div className="bg-amber-50 rounded-2xl p-3 mb-4">
            <p className="font-body text-sm text-amber-800">{exercise.storyContext}</p>
          </div>
        )}

        {/* Question */}
        <div className="text-center mb-6">
          <div className="font-game text-4xl text-gray-800 mb-2">{exercise.question}</div>
          {exercise.hint && !feedback && (
            <p className="font-body text-xs text-gray-400">💡 {exercise.hint}</p>
          )}
        </div>

        {/* Finger visual removed - only show question and answer options */}

        {/* Options */}
        <div className="grid grid-cols-2 gap-3">
          {displayOptions.map((opt: number) => {
            let cls = "answer-btn";
            if (selectedAnswer !== null && correctAnswer !== null) {
              if (opt === correctAnswer) cls += " correct";
              else if (opt === selectedAnswer) cls += " wrong";
            }
            return (
              <button
                key={opt}
                onClick={() => onSelect(opt)}
                disabled={selectedAnswer !== null}
                className={`${cls} border-2 border-gray-200 rounded-2xl p-4 font-game text-2xl text-gray-700 bg-white hover:border-indigo-400 disabled:cursor-default`}
              >
                {opt}
              </button>
            );
          })}
        </div>

        {/* Waiting for the server verdict */}
        {selectedAnswer !== null && feedback === null && (
          <p className="mt-4 text-center font-body text-sm text-gray-500 flex items-center justify-center gap-2">
            <Loader2 className="h-4 w-4 animate-spin" /> Memeriksa jawaban...
          </p>
        )}

        {/* Feedback */}
        {feedback && correctAnswer !== null && (
          <div className={`mt-4 rounded-2xl p-3 flex items-center gap-3 ${feedback === "correct" ? "bg-green-50" : "bg-red-50"}`}>
            {feedback === "correct" ? (
              <><CheckCircle className="h-5 w-5 text-green-600" /><span className="font-body text-sm text-green-700">Benar! Jawaban: {correctAnswer}</span></>
            ) : (
              <><XCircle className="h-5 w-5 text-red-600" /><span className="font-body text-sm text-red-700">Kurang tepat. Jawaban benar: {correctAnswer}</span></>
            )}
          </div>
        )}

        {/* Next button */}
        {selectedAnswer !== null && feedback !== null && correctAnswer !== null && (
          <Button onClick={onNext} className="w-full mt-4 font-body bg-indigo-600 hover:bg-indigo-700">
            {exerciseIdx < totalExercises - 1 ? "Soal Berikutnya" : "Lihat Hasil"} <ArrowRight className="ml-2 h-4 w-4" />
          </Button>
        )}
      </div>
    </div>
  );
}

// ─── PRACTICE RESULT ─────────────────────────────────────────────────────────
function PracticeResult({ score, total, onRetry, onAssessment }: { score: number; total: number; onRetry: () => void; onAssessment: () => void }) {
  const percent = Math.round((score / total) * 100);
  return (
    <div className="bg-white rounded-3xl shadow-sm border border-indigo-100 p-8 text-center">
      <div className="text-6xl mb-4">{percent >= 80 ? "🎉" : percent >= 60 ? "👍" : "💪"}</div>
      <h2 className="font-game text-3xl text-gray-800 mb-2">Latihan Selesai!</h2>
      <div className="font-game text-5xl text-indigo-600 mb-2">{score}/{total}</div>
      <p className="font-body text-gray-600 mb-6">Kamu menjawab {score} soal dengan benar ({percent}%)</p>
      <div className="flex gap-3 justify-center">
        <Button variant="outline" onClick={onRetry} className="font-body">Ulangi Latihan</Button>
        <Button onClick={onAssessment} className="font-body bg-indigo-600 hover:bg-indigo-700">
          <Trophy className="mr-2 h-4 w-4" /> Coba Ujian Level
        </Button>
      </div>
    </div>
  );
}

// ─── ASSESSMENT FORM ─────────────────────────────────────────────────────────
function AssessmentForm({ questions, answers, onAnswer, onSubmit, isSubmitting }: {
  questions: any[];
  answers: Record<number, number>;
  onAnswer: (qId: number, ans: number) => void;
  onSubmit: () => void;
  isSubmitting: boolean;
}) {
  if (questions.length === 0) {
    return (
      <div className="text-center py-12">
        <div className="text-5xl mb-3">🏆</div>
        <p className="font-body text-gray-500">Belum ada soal ujian untuk level ini.</p>
        <p className="font-body text-xs text-gray-400 mt-2">Soal ujian akan segera ditambahkan oleh admin.</p>
      </div>
    );
  }

  const answeredCount = Object.keys(answers).length;

  return (
    <div>
      <div className="bg-amber-50 rounded-2xl p-4 mb-6 border border-amber-200">
        <h2 className="font-game text-lg text-amber-800 mb-1">🏆 Ujian Level</h2>
        <p className="font-body text-sm text-amber-700">Jawab semua soal dengan benar. Nilai minimal 70 untuk lulus dan naik level!</p>
        <div className="font-body text-xs text-amber-600 mt-1">{answeredCount}/{questions.length} soal terjawab</div>
      </div>

      <div className="space-y-6">
        {questions.map((q: any, idx: number) => {
          const opts = (q.options as number[] | null) ?? [];
          return (
            <div key={q.id} className="bg-white rounded-2xl border border-gray-200 p-5">
              <div className="font-body text-sm text-gray-500 mb-2">Soal {idx + 1}</div>
              <div className="font-game text-2xl text-gray-800 mb-4">{q.question}</div>
              <div className="grid grid-cols-2 gap-2">
                {opts.map((opt: number) => (
                  <button
                    key={opt}
                    onClick={() => onAnswer(q.id, opt)}
                    className={`border-2 rounded-xl p-3 font-game text-xl transition-all ${
                      answers[q.id] === opt
                        ? "border-indigo-500 bg-indigo-50 text-indigo-700"
                        : "border-gray-200 text-gray-700 hover:border-indigo-300"
                    }`}
                  >
                    {opt}
                  </button>
                ))}
              </div>
            </div>
          );
        })}
      </div>

      <Button
        onClick={onSubmit}
        disabled={answeredCount < questions.length || isSubmitting}
        className="w-full mt-6 font-body bg-indigo-600 hover:bg-indigo-700"
        size="lg"
      >
        {isSubmitting ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Trophy className="mr-2 h-4 w-4" />}
        {answeredCount < questions.length ? `Jawab ${questions.length - answeredCount} soal lagi` : "Kumpulkan Jawaban"}
      </Button>
    </div>
  );
}

// ─── ASSESSMENT RESULT ────────────────────────────────────────────────────────
function AssessmentResult({ result, onRetry, onLearn }: { result: any; onRetry: () => void; onLearn: () => void }) {
  const passedOverall = Boolean(result.passed || result.alreadyPassed);
  return (
    <div className="bg-white rounded-3xl shadow-sm border border-indigo-100 p-8 text-center">
      <div className="text-6xl mb-4">{passedOverall ? "🎉" : "💪"}</div>
      <h2 className="font-game text-3xl text-gray-800 mb-2">
        {result.passed ? "Selamat! Kamu Lulus!" : result.alreadyPassed ? "Level Ini Sudah Lulus" : "Belum Lulus"}
      </h2>
      <div className={`font-game text-6xl mb-3 ${passedOverall ? "text-green-600" : "text-orange-500"}`}>{result.score}%</div>
      <p className="font-body text-gray-600 mb-2">{result.correct} dari {result.total} soal benar</p>
      <p className="font-body text-sm text-gray-500 mb-6">{result.message}</p>
      {passedOverall ? (
        <div className="bg-green-50 rounded-2xl p-4 mb-6">
          <p className="font-body text-green-700 text-sm">
            {result.passed
              ? "🎊 Level berikutnya sudah terbuka! Teruskan semangat belajarmu!"
              : `🎊 Level ini tetap selesai dengan nilai terbaik ${result.bestScore}%. Progresmu tidak berkurang.`}
          </p>
        </div>
      ) : (
        <div className="bg-orange-50 rounded-2xl p-4 mb-6">
          <p className="font-body text-orange-700 text-sm">Nilai minimal 70 untuk lulus. Pelajari lagi materinya dan coba lagi!</p>
        </div>
      )}
      <div className="flex gap-3 justify-center">
        <Button variant="outline" onClick={onLearn} className="font-body">Pelajari Lagi</Button>
        <Button onClick={onRetry} className="font-body bg-indigo-600 hover:bg-indigo-700">Coba Ujian Lagi</Button>
      </div>
    </div>
  );
}
