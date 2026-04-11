import { useState } from "react";
import { useAuth } from "@/_core/hooks/useAuth";
import { trpc } from "@/lib/trpc";
import { Link } from "wouter";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Loader2, Search, Play, ExternalLink } from "lucide-react";
import NavLogo from "@/components/NavLogo";

const CATEGORIES = ["Semua", "Metode Jari", "Penjumlahan", "Pengurangan", "Perkalian", "Pembagian", "Soal Cerita"];

function getYoutubeId(url: string): string | null {
  const match = url.match(/(?:youtube\.com\/watch\?v=|youtu\.be\/)([^&\n?#]+)/);
  return match ? match[1] : null;
}

export default function Videos() {
  const { isAuthenticated } = useAuth();
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("Semua");
  const [selectedVideo, setSelectedVideo] = useState<any>(null);

  const { data: videos, isLoading } = trpc.videos.list.useQuery({ search, category });

  return (
    <div className="min-h-screen bg-gradient-to-b from-indigo-50 to-white">
      <nav className="bg-white border-b border-indigo-100 shadow-sm sticky top-0 z-50">
        <div className="container flex items-center justify-between h-16">
          <Link href="/">
            <NavLogo size="md" />
          </Link>
          <div className="flex items-center gap-2">
            <Link href="/dashboard"><Button variant="ghost" size="sm" className="font-body">Dashboard</Button></Link>
            <Link href="/learn"><Button variant="ghost" size="sm" className="font-body">Belajar</Button></Link>
            <Link href="/materi"><Button variant="ghost" size="sm" className="font-body">Materi</Button></Link>
          </div>
        </div>
      </nav>

      <div className="container py-8">
        <div className="text-center mb-8">
          <h1 className="font-game text-4xl text-gray-800 mb-2">🎥 Video Tutorial</h1>
          <p className="font-body text-gray-600">Tonton video panduan metode jari yang interaktif</p>
        </div>

        {/* Search & Filter */}
        <div className="flex flex-col md:flex-row gap-3 mb-6">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
            <Input
              placeholder="Cari video..."
              value={search}
              onChange={e => setSearch(e.target.value)}
              className="pl-9 font-body"
            />
          </div>
          <div className="flex gap-2 flex-wrap">
            {CATEGORIES.map(cat => (
              <button
                key={cat}
                onClick={() => setCategory(cat)}
                className={`px-3 py-1.5 rounded-full font-body text-sm transition-all ${
                  category === cat ? "bg-indigo-600 text-white" : "bg-white border border-indigo-200 text-indigo-600 hover:bg-indigo-50"
                }`}
              >
                {cat}
              </button>
            ))}
          </div>
        </div>

        {/* Video Modal */}
        {selectedVideo && (
          <div className="fixed inset-0 bg-black/70 z-50 flex items-center justify-center p-4" onClick={() => setSelectedVideo(null)}>
            <div className="bg-white rounded-2xl overflow-hidden max-w-2xl w-full" onClick={e => e.stopPropagation()}>
              <div className="aspect-video">
                <iframe
                  src={`https://www.youtube.com/embed/${getYoutubeId(selectedVideo.youtubeUrl)}?autoplay=1`}
                  className="w-full h-full"
                  allow="autoplay; encrypted-media"
                  allowFullScreen
                />
              </div>
              <div className="p-4">
                <h3 className="font-game text-lg text-gray-800">{selectedVideo.title}</h3>
                {selectedVideo.description && <p className="font-body text-sm text-gray-600 mt-1">{selectedVideo.description}</p>}
                <Button variant="outline" onClick={() => setSelectedVideo(null)} className="mt-3 font-body text-sm">Tutup</Button>
              </div>
            </div>
          </div>
        )}

        {/* Videos Grid */}
        {isLoading ? (
          <div className="flex justify-center py-12"><Loader2 className="h-8 w-8 animate-spin text-indigo-500" /></div>
        ) : videos?.length === 0 ? (
          <div className="text-center py-12">
            <div className="text-5xl mb-3">🎬</div>
            <p className="font-body text-gray-500">Belum ada video tersedia.</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {videos?.map(video => {
              const ytId = getYoutubeId(video.youtubeUrl);
              return (
                <div key={video.id} className="bg-white rounded-2xl overflow-hidden shadow-sm border border-gray-100 hover:shadow-md transition-shadow">
                  {/* Thumbnail */}
                  <div
                    className="relative aspect-video bg-gray-100 cursor-pointer group"
                    onClick={() => setSelectedVideo(video)}
                  >
                    {ytId ? (
                      <img
                        src={`https://img.youtube.com/vi/${ytId}/mqdefault.jpg`}
                        alt={video.title}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center bg-indigo-100">
                        <Play className="h-12 w-12 text-indigo-400" />
                      </div>
                    )}
                    <div className="absolute inset-0 bg-black/30 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                      <div className="bg-white rounded-full p-3">
                        <Play className="h-6 w-6 text-indigo-600 fill-indigo-600" />
                      </div>
                    </div>
                  </div>

                  <div className="p-4">
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="font-game text-base text-gray-800 flex-1">{video.title}</h3>
                      <a href={video.youtubeUrl} target="_blank" rel="noopener noreferrer" className="text-gray-400 hover:text-indigo-600">
                        <ExternalLink className="h-4 w-4" />
                      </a>
                    </div>
                    {video.description && (
                      <p className="font-body text-xs text-gray-500 mt-1 line-clamp-2">{video.description}</p>
                    )}
                    <div className="flex items-center gap-2 mt-2">
                      <span className="bg-indigo-100 text-indigo-700 text-xs font-body px-2 py-0.5 rounded-full">{video.category}</span>
                      {video.level && video.level !== "Semua" && (
                        <span className="bg-gray-100 text-gray-600 text-xs font-body px-2 py-0.5 rounded-full">{video.level}</span>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
