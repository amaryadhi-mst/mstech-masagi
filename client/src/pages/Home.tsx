import { useAuth } from "@/_core/hooks/useAuth";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { getLoginUrl } from "@/const";
import { Link } from "wouter";
import { Star, BookOpen, Award, Video, Users, ChevronRight, Sparkles, Calculator, Brain } from "lucide-react";

export default function Home() {
  const { user, isAuthenticated } = useAuth();

  const features = [
    { icon: <BookOpen className="w-8 h-8" />, title: "8 Level Belajar", desc: "Dari TK1 hingga SD5, belajar bertahap sesuai kemampuan", color: "bg-amber-100 text-amber-600" },
    { icon: <Calculator className="w-8 h-8" />, title: "Metode Jari Ajaib", desc: "Belajar matematika dengan visualisasi jari yang interaktif", color: "bg-blue-100 text-blue-600" },
    { icon: <Award className="w-8 h-8" />, title: "Sistem Badge", desc: "Kumpulkan badge dan poin untuk setiap pencapaian", color: "bg-purple-100 text-purple-600" },
    { icon: <Video className="w-8 h-8" />, title: "Video Tutorial", desc: "Tonton video panduan dari guru berpengalaman", color: "bg-green-100 text-green-600" },
    { icon: <Brain className="w-8 h-8" />, title: "Ujian Level", desc: "Buktikan kemampuanmu dan naik ke level berikutnya", color: "bg-pink-100 text-pink-600" },
    { icon: <Users className="w-8 h-8" />, title: "Portal Guru", desc: "Guru dapat membuat materi dan latihan khusus", color: "bg-orange-100 text-orange-600" },
  ];

  const levels = [
    { code: "TK1", name: "Angka 1-5", color: "bg-amber-400", age: "4-5 tahun" },
    { code: "TK2", name: "Angka 6-10", color: "bg-green-400", age: "5-6 tahun" },
    { code: "TK3", name: "Penjumlahan", color: "bg-blue-400", age: "5-6 tahun" },
    { code: "SD1", name: "Bilangan 1-20", color: "bg-purple-400", age: "6-7 tahun" },
    { code: "SD2", name: "Bilangan 1-50", color: "bg-pink-400", age: "7-8 tahun" },
    { code: "SD3", name: "Perkalian 6-9", color: "bg-orange-400", age: "8-9 tahun" },
    { code: "SD4", name: "Perkalian & Bagi", color: "bg-cyan-400", age: "9-10 tahun" },
    { code: "SD5", name: "Operasi Campuran", color: "bg-red-400", age: "10-11 tahun" },
  ];

  return (
    <div className="min-h-screen bg-gradient-to-b from-indigo-50 via-white to-purple-50">
      {/* Navbar */}
      <nav className="bg-white/80 backdrop-blur-sm border-b border-indigo-100 sticky top-0 z-50">
        <div className="max-w-6xl mx-auto px-4 py-3 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="text-3xl">🖐️</span>
            <div>
              <span className="font-bold text-xl text-indigo-700">Jari Aljabar</span>
              <span className="text-xs text-gray-500 block -mt-1">MSTech Masagi</span>
            </div>
          </div>
          <div className="flex items-center gap-3">
            {isAuthenticated ? (
              <>
                <span className="text-sm text-gray-600 hidden sm:block">Halo, {user?.name?.split(' ')[0]}! 👋</span>
                <Link href="/dashboard">
                  <Button size="sm" className="bg-indigo-600 hover:bg-indigo-700">Dashboard</Button>
                </Link>
              </>
            ) : (
              <>
                <a href={getLoginUrl()}>
                  <Button variant="outline" size="sm">Masuk</Button>
                </a>
                <a href={getLoginUrl()}>
                  <Button size="sm" className="bg-indigo-600 hover:bg-indigo-700">Daftar Gratis</Button>
                </a>
              </>
            )}
          </div>
        </div>
      </nav>

      {/* Hero */}
      <section className="max-w-6xl mx-auto px-4 py-16 text-center">
        <div className="inline-flex items-center gap-2 bg-indigo-100 text-indigo-700 px-4 py-2 rounded-full text-sm font-medium mb-6">
          <Sparkles className="w-4 h-4" />
          Platform Belajar Matematika #1 untuk Anak
        </div>
        <h1 className="text-4xl sm:text-6xl font-extrabold text-gray-900 mb-6 leading-tight">
          Belajar Matematika<br />
          <span className="text-indigo-600">Semudah Menghitung Jari!</span>
        </h1>
        <p className="text-lg text-gray-600 max-w-2xl mx-auto mb-8">
          Metode Jari Aljabar membantu anak-anak TK hingga SD belajar matematika dengan cara yang menyenangkan, 
          interaktif, dan mudah dipahami menggunakan visualisasi jari tangan.
        </p>
        <div className="flex flex-col sm:flex-row gap-4 justify-center">
          {isAuthenticated ? (
            <Link href="/learn">
              <Button size="lg" className="bg-indigo-600 hover:bg-indigo-700 text-lg px-8 py-6">
                Mulai Belajar Sekarang <ChevronRight className="ml-2" />
              </Button>
            </Link>
          ) : (
            <a href={getLoginUrl()}>
              <Button size="lg" className="bg-indigo-600 hover:bg-indigo-700 text-lg px-8 py-6">
                Mulai Belajar Gratis <ChevronRight className="ml-2" />
              </Button>
            </a>
          )}
          <Link href="/videos">
            <Button variant="outline" size="lg" className="text-lg px-8 py-6">
              Lihat Video Tutorial
            </Button>
          </Link>
        </div>

        {/* Stats */}
        <div className="grid grid-cols-3 gap-6 max-w-lg mx-auto mt-12">
          {[["8", "Level Belajar"], ["156+", "Soal Latihan"], ["14", "Badge Prestasi"]].map(([n, l]) => (
            <div key={l} className="text-center">
              <div className="text-3xl font-bold text-indigo-600">{n}</div>
              <div className="text-sm text-gray-500">{l}</div>
            </div>
          ))}
        </div>
      </section>

      {/* Finger Method Visual */}
      <section className="bg-indigo-600 text-white py-16">
        <div className="max-w-6xl mx-auto px-4">
          <div className="text-center mb-10">
            <h2 className="text-3xl font-bold mb-3">Cara Kerja Metode Jari</h2>
            <p className="text-indigo-200">Visualisasi interaktif formasi jari untuk setiap angka</p>
          </div>
          <div className="grid grid-cols-5 sm:grid-cols-10 gap-3 max-w-2xl mx-auto">
            {[1,2,3,4,5,6,7,8,9,10].map(n => (
              <div key={n} className="bg-white/20 rounded-xl p-3 text-center hover:bg-white/30 transition-colors cursor-pointer">
                <div className="text-2xl mb-1">
                  {n <= 5 ? '🖐️'.slice(0, n) : '🖐️'}
                </div>
                <div className="text-lg font-bold">{n}</div>
              </div>
            ))}
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-6 mt-10 max-w-3xl mx-auto">
            {[
              { step: "1", title: "Tunjukkan Angka", desc: "Acungkan jari sesuai angka yang ingin ditunjukkan", icon: "☝️" },
              { step: "2", title: "Hitung Jari", desc: "Hitung jari yang teracung untuk mendapat jawabannya", icon: "🤔" },
              { step: "3", title: "Dapat Jawaban!", desc: "Jawaban langsung terlihat dari jumlah jari yang teracung", icon: "🎉" },
            ].map(s => (
              <div key={s.step} className="bg-white/10 rounded-xl p-5 text-center">
                <div className="text-3xl mb-2">{s.icon}</div>
                <div className="text-sm text-indigo-200 mb-1">Langkah {s.step}</div>
                <div className="font-bold mb-2">{s.title}</div>
                <div className="text-sm text-indigo-200">{s.desc}</div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Levels */}
      <section className="max-w-6xl mx-auto px-4 py-16">
        <div className="text-center mb-10">
          <h2 className="text-3xl font-bold text-gray-900 mb-3">8 Level Pembelajaran</h2>
          <p className="text-gray-600">Dari TK hingga SD, belajar bertahap sesuai usia dan kemampuan</p>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
          {levels.map((l, i) => (
            <div key={l.code} className={`${l.color} rounded-2xl p-5 text-white hover:scale-105 transition-transform cursor-pointer`}>
              <div className="text-2xl font-black mb-1">{l.code}</div>
              <div className="font-semibold">{l.name}</div>
              <div className="text-sm opacity-80 mt-1">{l.age}</div>
              <div className="text-xs opacity-60 mt-2">Level {i + 1}</div>
            </div>
          ))}
        </div>
      </section>

      {/* Features */}
      <section className="bg-gray-50 py-16">
        <div className="max-w-6xl mx-auto px-4">
          <div className="text-center mb-10">
            <h2 className="text-3xl font-bold text-gray-900 mb-3">Fitur Lengkap untuk Belajar</h2>
            <p className="text-gray-600">Semua yang dibutuhkan untuk belajar matematika dengan efektif</p>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {features.map(f => (
              <Card key={f.title} className="border-0 shadow-sm hover:shadow-md transition-shadow">
                <CardContent className="p-6">
                  <div className={`w-14 h-14 rounded-xl ${f.color} flex items-center justify-center mb-4`}>
                    {f.icon}
                  </div>
                  <h3 className="font-bold text-lg mb-2">{f.title}</h3>
                  <p className="text-gray-600 text-sm">{f.desc}</p>
                </CardContent>
              </Card>
            ))}
          </div>
        </div>
      </section>

      {/* CTA */}
      <section className="max-w-6xl mx-auto px-4 py-16 text-center">
        <div className="bg-gradient-to-r from-indigo-600 to-purple-600 rounded-3xl p-10 text-white">
          <h2 className="text-3xl font-bold mb-4">Siap Mulai Belajar?</h2>
          <p className="text-indigo-200 mb-8 text-lg">Bergabung dengan ribuan anak yang sudah belajar matematika dengan metode jari</p>
          {isAuthenticated ? (
            <Link href="/learn">
              <Button size="lg" className="bg-white text-indigo-600 hover:bg-indigo-50 text-lg px-8">
                Lanjutkan Belajar <ChevronRight className="ml-2" />
              </Button>
            </Link>
          ) : (
            <a href={getLoginUrl()}>
              <Button size="lg" className="bg-white text-indigo-600 hover:bg-indigo-50 text-lg px-8">
                Daftar Gratis Sekarang <ChevronRight className="ml-2" />
              </Button>
            </a>
          )}
        </div>
      </section>

      {/* Footer */}
      <footer className="bg-gray-900 text-gray-400 py-8">
        <div className="max-w-6xl mx-auto px-4 text-center">
          <div className="flex items-center justify-center gap-2 mb-3">
            <span className="text-2xl">🖐️</span>
            <span className="text-white font-bold">Jari Aljabar</span>
          </div>
          <p className="text-sm">© 2024 MSTech Masagi. Platform Belajar Matematika untuk Anak Indonesia.</p>
        </div>
      </footer>
    </div>
  );
}
