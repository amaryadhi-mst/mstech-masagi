import { useAuth } from "@/_core/hooks/useAuth";
import { trpc } from "@/lib/trpc";
import { Link } from "wouter";
import { Button } from "@/components/ui/button";
import { getLoginUrl } from "@/const";
import { Loader2, Lock } from "lucide-react";

export default function Badges() {
  const { isAuthenticated, loading: authLoading } = useAuth();
  const { data: allBadges, isLoading: badgesLoading } = trpc.badges.list.useQuery();
  const { data: userBadges, isLoading: userBadgesLoading } = trpc.badges.getUserBadges.useQuery(undefined, { enabled: isAuthenticated });

  if (authLoading || badgesLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-indigo-50">
        <Loader2 className="h-10 w-10 animate-spin text-indigo-600" />
      </div>
    );
  }

  const earnedIds = new Set(userBadges?.map(ub => ub.badge.id) || []);

  return (
    <div className="min-h-screen bg-gradient-to-b from-indigo-50 to-white">
      <nav className="bg-white border-b border-indigo-100 shadow-sm sticky top-0 z-50">
        <div className="container flex items-center justify-between h-16">
          <Link href="/" className="flex items-center gap-2">
            <span className="text-2xl">🖐️</span>
            <span className="font-game text-xl text-indigo-700">Jari Aljabar</span>
          </Link>
          <div className="flex items-center gap-2">
            <Link href="/dashboard"><Button variant="ghost" size="sm" className="font-body">Dashboard</Button></Link>
            <Link href="/learn"><Button variant="ghost" size="sm" className="font-body">Belajar</Button></Link>
          </div>
        </div>
      </nav>

      <div className="container py-8">
        <div className="text-center mb-10">
          <h1 className="font-game text-4xl text-gray-800 mb-2">🏆 Koleksi Badge</h1>
          <p className="font-body text-gray-600">Kumpulkan semua badge dengan menyelesaikan tantangan!</p>
          {isAuthenticated && (
            <div className="inline-flex items-center gap-2 bg-yellow-100 text-yellow-800 px-4 py-1.5 rounded-full text-sm font-body font-semibold mt-3">
              🏅 {earnedIds.size} dari {allBadges?.length || 0} badge terkumpul
            </div>
          )}
        </div>

        {!isAuthenticated && (
          <div className="bg-indigo-50 rounded-2xl p-6 text-center mb-8">
            <p className="font-body text-gray-600 mb-3">Masuk untuk melacak badge yang kamu dapatkan!</p>
            <a href={getLoginUrl()}><Button className="font-body bg-indigo-600 hover:bg-indigo-700">Masuk Sekarang</Button></a>
          </div>
        )}

        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
          {allBadges?.map(badge => {
            const earned = earnedIds.has(badge.id);
            const earnedBadge = userBadges?.find(ub => ub.badge.id === badge.id);
            return (
              <div
                key={badge.id}
                className={`bg-white rounded-2xl p-5 text-center border-2 badge-card shadow-sm ${
                  earned ? "border-yellow-300 animate-pulse-ring" : "border-gray-100 opacity-60"
                }`}
              >
                <div className={`text-5xl mb-3 ${!earned ? "grayscale" : ""}`}>{badge.icon}</div>
                <h3 className="font-game text-sm text-gray-800 mb-1">{badge.name}</h3>
                <p className="font-body text-xs text-gray-500 mb-2">{badge.description}</p>
                <div className="font-body text-xs text-yellow-600">⭐ +{badge.pointsReward} poin</div>
                {earned ? (
                  <div className="mt-2 bg-green-100 text-green-700 text-xs font-body px-2 py-0.5 rounded-full inline-block">
                    ✓ Diperoleh {earnedBadge ? new Date(earnedBadge.earnedAt).toLocaleDateString("id-ID") : ""}
                  </div>
                ) : (
                  <div className="mt-2 flex items-center justify-center gap-1 text-gray-400 text-xs font-body">
                    <Lock className="h-3 w-3" /> Belum diperoleh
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
