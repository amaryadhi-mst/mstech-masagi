import { useAuth } from "@/_core/hooks/useAuth";
import { trpc } from "@/lib/trpc";
import { Link } from "wouter";
import { Button } from "@/components/ui/button";
import { getLoginUrl } from "@/const";
import { Star, Trophy, BookOpen, ArrowRight, Lock, CheckCircle, Play, Loader2 } from "lucide-react";
import NavLogo from "@/components/NavLogo";

export default function Dashboard() {
  const { user, isAuthenticated, loading: authLoading } = useAuth();
  const { data: stats } = trpc.userStats.get.useQuery(undefined, { enabled: isAuthenticated });
  const { data: progressList, isLoading: progressLoading } = trpc.progress.getAll.useQuery(undefined, { enabled: isAuthenticated });
  const { data: userBadges } = trpc.badges.getUserBadges.useQuery(undefined, { enabled: isAuthenticated });

  if (authLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-indigo-50">
        <Loader2 className="h-8 w-8 animate-spin text-indigo-600" />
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

  const completedLevels = progressList?.filter(p => p.progress.status === "completed").length || 0;
  const totalLevels = progressList?.length || 0;
  const totalPoints = stats?.totalPoints || 0;
  const badgeCount = userBadges?.length || 0;
  // users.currentLevelId still holds the legacy numeric seed ID, so derive
  // the current level from fresh progress data instead of showing "Level 1".
  const currentLevel =
    progressList?.find(p => p.progress.status === "in_progress") ??
    [...(progressList ?? [])].reverse().find(p => p.progress.status === "completed") ??
    progressList?.[0];

  return (
    <div className="min-h-screen bg-gradient-to-b from-indigo-50 to-white">
      {/* Navbar */}
      <nav className="bg-white border-b border-indigo-100 shadow-sm sticky top-0 z-50">
        <div className="container flex items-center justify-between h-16">
          <Link href="/">
            <NavLogo size="md" />
          </Link>
          <div className="flex items-center gap-2">
            <Link href="/learn"><Button variant="ghost" size="sm" className="font-body">Belajar</Button></Link>
            <Link href="/materi"><Button variant="ghost" size="sm" className="font-body">Materi</Button></Link>
            <Link href="/videos"><Button variant="ghost" size="sm" className="font-body">Video</Button></Link>
            <Link href="/badges"><Button variant="ghost" size="sm" className="font-body">Badge</Button></Link>
            {stats?.role === 'admin' && <Link href="/admin"><Button variant="ghost" size="sm" className="font-body text-red-600">Admin</Button></Link>}
            {(stats?.role === 'teacher' || stats?.role === 'school_manager') && <Link href="/teacher"><Button variant="ghost" size="sm" className="font-body text-green-600">Guru</Button></Link>}
          </div>
        </div>
      </nav>

      <div className="container py-8">
        {/* Welcome */}
        <div className="bg-gradient-to-r from-indigo-600 to-purple-600 rounded-3xl p-6 text-white mb-8">
          <div className="flex items-center gap-4">
            <div className="text-5xl">👋</div>
            <div>
              <h1 className="font-game text-2xl">Halo, {user?.name?.split(" ")[0] || "Teman"}!</h1>
              <p className="font-body text-indigo-100 text-sm">Selamat datang di MSTech Masagi. Yuk lanjutkan belajar!</p>
            </div>
          </div>
        </div>

        {/* Stats */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-8">
          {[
            { icon: "⭐", label: "Total Poin", value: totalPoints.toLocaleString(), color: "bg-yellow-50 border-yellow-200" },
            { icon: "🏆", label: "Badge", value: badgeCount, color: "bg-amber-50 border-amber-200" },
            { icon: "📚", label: "Level Selesai", value: `${completedLevels}/${totalLevels}`, color: "bg-green-50 border-green-200" },
            { icon: "🎯", label: "Level Saat Ini", value: currentLevel?.level.code || "-", color: "bg-indigo-50 border-indigo-200" },
          ].map((s, i) => (
            <div key={i} className={`${s.color} border rounded-2xl p-4 text-center`}>
              <div className="text-3xl mb-1">{s.icon}</div>
              <div className="font-game text-xl text-gray-800">{s.value}</div>
              <div className="font-body text-xs text-gray-500">{s.label}</div>
            </div>
          ))}
        </div>

        {/* Progress */}
        <div className="mb-8">
          <div className="flex items-center justify-between mb-4">
            <h2 className="font-game text-xl text-gray-800">Progress Belajar</h2>
            <Link href="/learn"><Button size="sm" variant="outline" className="font-body text-indigo-600 border-indigo-300">Lihat Semua</Button></Link>
          </div>

          {progressLoading ? (
            <div className="flex justify-center py-8"><Loader2 className="h-6 w-6 animate-spin text-indigo-500" /></div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {progressList?.slice(0, 4).map(({ level, progress }) => {
                const isLocked = progress.status === "locked";
                const isCompleted = progress.status === "completed";
                const percent = progress.totalLessons > 0 ? Math.round((progress.lessonsCompleted / progress.totalLessons) * 100) : 0;

                return (
                  <div key={level.id} className={`bg-white rounded-2xl p-4 border ${isLocked ? "border-gray-200 opacity-70" : "border-indigo-100"} shadow-sm`}>
                    <div className="flex items-center gap-3 mb-3">
                      <div className="text-3xl">{level.icon}</div>
                      <div className="flex-1">
                        <div className="flex items-center gap-2">
                          <span className="font-game text-base text-gray-800">{level.name}</span>
                          {isCompleted && <CheckCircle className="h-4 w-4 text-green-500" />}
                          {isLocked && <Lock className="h-4 w-4 text-gray-400" />}
                        </div>
                        <span className="font-body text-xs text-gray-500">{level.description}</span>
                      </div>
                    </div>
                    {!isLocked && (
                      <>
                        <div className="w-full bg-gray-100 rounded-full h-2 mb-2">
                          <div className="bg-indigo-500 h-2 rounded-full transition-all" style={{ width: `${percent}%` }} />
                        </div>
                        <div className="flex items-center justify-between">
                          <span className="font-body text-xs text-gray-500">{progress.pointsEarned} poin</span>
                          <Link href={`/learn/${level.id}`}>
                            <Button size="sm" className="font-body bg-indigo-600 hover:bg-indigo-700 text-xs h-7">
                              {isCompleted ? "Ulang" : "Lanjut"} <ArrowRight className="ml-1 h-3 w-3" />
                            </Button>
                          </Link>
                        </div>
                      </>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Recent Badges */}
        {userBadges && userBadges.length > 0 && (
          <div>
            <div className="flex items-center justify-between mb-4">
              <h2 className="font-game text-xl text-gray-800">Badge Terbaru</h2>
              <Link href="/badges"><Button size="sm" variant="outline" className="font-body text-indigo-600 border-indigo-300">Lihat Semua</Button></Link>
            </div>
            <div className="flex gap-3 flex-wrap">
              {userBadges.slice(0, 6).map(({ badge, earnedAt }) => (
                <div key={badge.id} className="bg-white rounded-2xl p-3 border border-yellow-200 text-center badge-card shadow-sm">
                  <div className="text-3xl mb-1">{badge.icon}</div>
                  <div className="font-game text-xs text-gray-700">{badge.name}</div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
