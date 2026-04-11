import { useAuth } from "@/_core/hooks/useAuth";
import { trpc } from "@/lib/trpc";
import { Link } from "wouter";
import { Button } from "@/components/ui/button";
import { getLoginUrl } from "@/const";
import { Lock, CheckCircle, ArrowRight, Loader2, Star } from "lucide-react";
import NavLogo from "@/components/NavLogo";

const LEVEL_COLORS: Record<string, string> = {
  TK1: "from-pink-400 to-rose-500",
  TK2: "from-orange-400 to-amber-500",
  TK3: "from-yellow-400 to-lime-500",
  SD1: "from-green-400 to-teal-500",
  SD2: "from-cyan-400 to-blue-500",
  SD3: "from-indigo-400 to-violet-500",
  SD4: "from-purple-400 to-fuchsia-500",
  SD5: "from-fuchsia-400 to-pink-500",
};

export default function Learn() {
  const { isAuthenticated, loading: authLoading } = useAuth();
  const { data: progressList, isLoading } = trpc.progress.getAll.useQuery(undefined, { enabled: isAuthenticated });
  const { data: stats } = trpc.userStats.get.useQuery(undefined, { enabled: isAuthenticated });

  if (authLoading || isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-indigo-50">
        <div className="text-center">
          <Loader2 className="h-10 w-10 animate-spin text-indigo-600 mx-auto mb-3" />
          <p className="font-body text-gray-500">Memuat data...</p>
        </div>
      </div>
    );
  }

  if (!isAuthenticated) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-indigo-50 gap-4">
        <div className="text-5xl">🔒</div>
        <h2 className="font-game text-2xl text-gray-700">Silakan masuk terlebih dahulu</h2>
        <a href={getLoginUrl()}><Button className="bg-indigo-600 hover:bg-indigo-700 font-body">Masuk Sekarang</Button></a>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-b from-indigo-50 to-white">
      {/* Navbar */}
      <nav className="bg-white border-b border-indigo-100 shadow-sm sticky top-0 z-50">
        <div className="container flex items-center justify-between h-16">
          <Link href="/">
            <NavLogo size="md" />
          </Link>
          <div className="flex items-center gap-2">
            <Link href="/dashboard"><Button variant="ghost" size="sm" className="font-body">Dashboard</Button></Link>
            <Link href="/materi"><Button variant="ghost" size="sm" className="font-body">Materi</Button></Link>
            <Link href="/videos"><Button variant="ghost" size="sm" className="font-body">Video</Button></Link>
            <Link href="/badges"><Button variant="ghost" size="sm" className="font-body">Badge</Button></Link>
          </div>
        </div>
      </nav>

      <div className="container py-8">
        <div className="text-center mb-10">
          <h1 className="font-game text-4xl text-gray-800 mb-2">Pilih Level Belajar</h1>
          <p className="font-body text-gray-600">Selesaikan setiap level untuk membuka level berikutnya!</p>
          {stats && (
            <div className="inline-flex items-center gap-2 bg-yellow-100 text-yellow-800 px-4 py-1.5 rounded-full text-sm font-body font-semibold mt-3">
              <Star className="h-4 w-4 fill-yellow-500 text-yellow-500" />
              Total Poin: {stats.totalPoints.toLocaleString()}
            </div>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
          {progressList?.map(({ level, progress }: { level: any; progress: any }, idx: number) => {
            const isLocked = progress.status === "locked";
            const isCompleted = progress.status === "completed";
            const isInProgress = progress.status === "in_progress";
            const gradient = LEVEL_COLORS[level.code] || "from-indigo-400 to-violet-500";
            const percent = progress.totalLessons > 0 ? Math.round((progress.lessonsCompleted / progress.totalLessons) * 100) : 0;

            return (
              <div
                key={level.id}
                className={`relative rounded-3xl overflow-hidden shadow-md level-card ${isLocked ? "opacity-60" : ""}`}
              >
                {/* Header gradient */}
                <div className={`bg-gradient-to-br ${gradient} p-6 text-white text-center`}>
                  <div className="text-5xl mb-2">{level.icon}</div>
                  <h3 className="font-game text-xl">{level.name}</h3>
                  <p className="font-body text-xs opacity-90 mt-1">{level.description ?? ''}</p>
                </div>

                {/* Body */}
                <div className="bg-white p-4">
                  {/* Status badge */}
                  <div className="flex items-center gap-2 mb-3" role="status">
                    {isCompleted && (
                      <span className="flex items-center gap-1 bg-green-100 text-green-700 text-xs font-body px-2 py-0.5 rounded-full">
                        <CheckCircle className="h-3 w-3" /> Selesai
                      </span>
                    )}
                    {isInProgress && (
                      <span className="flex items-center gap-1 bg-indigo-100 text-indigo-700 text-xs font-body px-2 py-0.5 rounded-full">
                        <ArrowRight className="h-3 w-3" /> Sedang Belajar
                      </span>
                    )}
                    {isLocked && (
                      <span className="flex items-center gap-1 bg-gray-100 text-gray-500 text-xs font-body px-2 py-0.5 rounded-full">
                        <Lock className="h-3 w-3" /> Terkunci
                      </span>
                    )}
                  </div>

                  {/* Topics */}
                  {level.topics && Array.isArray(level.topics) && (
                    <div className="flex flex-wrap gap-1 mb-3">
                      {(level.topics as string[]).slice(0, 3).map((t: string, i: number) => (
                        <span key={i} className="bg-gray-100 text-gray-600 text-xs font-body px-2 py-0.5 rounded-full">{t}</span>
                      ))}
                    </div>
                  )}

                  {/* Progress bar */}
                  {!isLocked && (
                    <div className="mb-3">
                      <div className="flex justify-between text-xs font-body text-gray-500 mb-1">
                        <span>Progress</span>
                        <span>{progress.lessonsCompleted}/{progress.totalLessons} pelajaran</span>
                      </div>
                      <div className="w-full bg-gray-100 rounded-full h-2">
                        <div className="bg-indigo-500 h-2 rounded-full transition-all" style={{ width: `${percent}%` }} />
                      </div>
                    </div>
                  )}

                  {/* Points */}
                  {!isLocked && (
                    <div className="flex items-center justify-between text-xs font-body text-gray-500 mb-3">
                      <span>⭐ {progress.pointsEarned} poin</span>
                      {progress.assessmentScore !== null && progress.assessmentScore !== undefined && (
                        <span>📊 Nilai ujian: {progress.assessmentScore}%</span>
                      )}
                    </div>
                  )}

                  {/* Action button */}
                  {isLocked ? (
                    <Button disabled className="w-full font-body text-sm" variant="outline">
                      <Lock className="mr-2 h-4 w-4" /> Terkunci
                    </Button>
                  ) : (
                    <Link href={`/learn/${level.id}`}>
                      <Button className="w-full font-body text-sm bg-indigo-600 hover:bg-indigo-700">
                        {isCompleted ? "Ulangi Level" : "Mulai Belajar"} <ArrowRight className="ml-2 h-4 w-4" />
                      </Button>
                    </Link>
                  )}
                </div>

                {/* Completed overlay */}
                {isCompleted && (
                  <div className="absolute top-3 right-3 bg-green-500 rounded-full p-1">
                    <CheckCircle className="h-5 w-5 text-white" />
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
