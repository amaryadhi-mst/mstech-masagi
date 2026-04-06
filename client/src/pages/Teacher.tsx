import { useState } from "react";
import { useAuth } from "@/_core/hooks/useAuth";
import { trpc } from "@/lib/trpc";
import { Link } from "wouter";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Loader2, BookOpen, Pencil, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";

type TeacherTab = "materials" | "exercises";

export default function Teacher() {
  const { isAuthenticated, loading } = useAuth();
  const { data: stats } = trpc.userStats.get.useQuery(undefined, { enabled: isAuthenticated });
  const [tab, setTab] = useState<TeacherTab>("materials");

  if (loading) return <div className="min-h-screen flex items-center justify-center"><Loader2 className="h-8 w-8 animate-spin text-indigo-600" /></div>;

  const allowedRoles = ["teacher", "school_manager", "admin"];
  if (!isAuthenticated || !allowedRoles.includes(stats?.role || "")) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center gap-4">
        <div className="text-5xl">🚫</div>
        <h2 className="font-game text-2xl text-gray-700">Akses Ditolak</h2>
        <p className="font-body text-gray-500">Halaman ini hanya untuk guru dan manajer sekolah.</p>
        <Link href="/"><Button className="font-body">Kembali ke Beranda</Button></Link>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50">
      <nav className="bg-white border-b shadow-sm sticky top-0 z-50">
        <div className="container flex items-center justify-between h-16">
          <Link href="/" className="flex items-center gap-2">
            <span className="text-2xl">🖐️</span>
            <span className="font-game text-xl text-indigo-700">Jari Aljabar</span>
          </Link>
          <div className="flex items-center gap-2">
            <span className="font-body text-sm text-green-600 font-semibold">Portal Guru</span>
            <Link href="/dashboard"><Button variant="ghost" size="sm" className="font-body">Dashboard</Button></Link>
          </div>
        </div>
      </nav>

      <div className="container py-6">
        <h1 className="font-game text-3xl text-gray-800 mb-6">Portal Guru</h1>

        <div className="flex gap-2 mb-6">
          {([
            { key: "materials", label: "📄 Materi" },
            { key: "exercises", label: "✏️ Soal Latihan" },
          ] as const).map(t => (
            <button
              key={t.key}
              onClick={() => setTab(t.key)}
              className={`px-4 py-2 rounded-xl font-body text-sm font-semibold transition-all ${
                tab === t.key ? "bg-green-600 text-white" : "bg-white border border-gray-200 text-gray-600 hover:bg-green-50"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {tab === "materials" && <MaterialsTab />}
        {tab === "exercises" && <ExercisesTab />}
      </div>
    </div>
  );
}

function MaterialsTab() {
  const { data: materials, isLoading, refetch } = trpc.teacher.getMaterials.useQuery();
  const addMaterial = trpc.teacher.addMaterial.useMutation({
    onSuccess: () => { refetch(); setForm({ title: "", subject: "", gradeLevel: "", fileUrl: "", fileType: "pdf", description: "" }); toast.success("Materi berhasil ditambahkan"); }
  });
  const [form, setForm] = useState({ title: "", subject: "", gradeLevel: "", fileUrl: "", fileType: "pdf" as const, description: "" });

  return (
    <div className="space-y-4">
      <div className="bg-white rounded-2xl border border-gray-100 p-4">
        <h3 className="font-game text-base text-gray-800 mb-3">Upload Materi Baru</h3>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <Input placeholder="Judul Materi *" value={form.title} onChange={e => setForm(f => ({ ...f, title: e.target.value }))} className="font-body" />
          <Input placeholder="Mata Pelajaran *" value={form.subject} onChange={e => setForm(f => ({ ...f, subject: e.target.value }))} className="font-body" />
          <Input placeholder="Kelas (misal: Kelas 3)" value={form.gradeLevel} onChange={e => setForm(f => ({ ...f, gradeLevel: e.target.value }))} className="font-body" />
          <Input placeholder="URL File (CDN) *" value={form.fileUrl} onChange={e => setForm(f => ({ ...f, fileUrl: e.target.value }))} className="font-body" />
          <Input placeholder="Deskripsi" value={form.description} onChange={e => setForm(f => ({ ...f, description: e.target.value }))} className="font-body" />
          <select value={form.fileType} onChange={e => setForm(f => ({ ...f, fileType: e.target.value as any }))} className="font-body border border-gray-200 rounded-lg px-3 py-2 text-sm">
            {["pdf", "ppt", "pptx", "doc", "docx"].map(t => <option key={t}>{t}</option>)}
          </select>
        </div>
        <Button
          onClick={() => form.title && form.subject && form.fileUrl && addMaterial.mutate(form)}
          disabled={!form.title || !form.subject || !form.fileUrl || addMaterial.isPending}
          className="mt-3 font-body bg-green-600 hover:bg-green-700"
        >
          <Plus className="mr-2 h-4 w-4" /> Upload Materi
        </Button>
      </div>

      <div className="bg-white rounded-2xl border border-gray-100 overflow-hidden">
        <div className="p-4 border-b border-gray-100">
          <h2 className="font-game text-lg text-gray-800">Materi Saya ({materials?.length || 0})</h2>
        </div>
        {isLoading ? <div className="flex justify-center py-8"><Loader2 className="h-6 w-6 animate-spin text-green-500" /></div> : (
          materials?.length === 0 ? (
            <div className="text-center py-8">
              <BookOpen className="h-10 w-10 text-gray-300 mx-auto mb-2" />
              <p className="font-body text-gray-500 text-sm">Belum ada materi yang diupload.</p>
            </div>
          ) : (
            <div className="divide-y divide-gray-50">
              {materials?.map(m => (
                <div key={m.id} className="p-4">
                  <div className="flex items-start justify-between">
                    <div>
                      <div className="font-body text-sm font-semibold text-gray-800">{m.title}</div>
                      <div className="font-body text-xs text-gray-500">{m.subject} • {m.gradeLevel || "Semua Kelas"} • {m.fileType.toUpperCase()}</div>
                    </div>
                    <span className={`font-body text-xs px-2 py-0.5 rounded-full ${
                      m.status === "approved" ? "bg-green-100 text-green-700" :
                      m.status === "rejected" ? "bg-red-100 text-red-700" :
                      "bg-yellow-100 text-yellow-700"
                    }`}>
                      {m.status === "approved" ? "✓ Disetujui" : m.status === "rejected" ? "✗ Ditolak" : "⏳ Menunggu"}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )
        )}
      </div>
    </div>
  );
}

function ExercisesTab() {
  const { data: exercises, isLoading, refetch } = trpc.teacher.getExercises.useQuery();
  const addExercise = trpc.teacher.addExercise.useMutation({
    onSuccess: () => { refetch(); setForm({ title: "", subject: "", gradeLevel: "" }); setQuestions([]); toast.success("Soal berhasil ditambahkan"); }
  });
  const [form, setForm] = useState({ title: "", subject: "", gradeLevel: "" });
  const [questions, setQuestions] = useState<any[]>([]);
  const [newQ, setNewQ] = useState({ question: "", correctAnswer: "", options: ["", "", "", ""], explanation: "" });

  const addQuestion = () => {
    if (!newQ.question || !newQ.correctAnswer) return;
    setQuestions(qs => [...qs, { ...newQ, type: "multiple_choice", options: newQ.options.filter(Boolean) }]);
    setNewQ({ question: "", correctAnswer: "", options: ["", "", "", ""], explanation: "" });
  };

  return (
    <div className="space-y-4">
      <div className="bg-white rounded-2xl border border-gray-100 p-4">
        <h3 className="font-game text-base text-gray-800 mb-3">Buat Soal Latihan Baru</h3>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 mb-4">
          <Input placeholder="Judul Soal *" value={form.title} onChange={e => setForm(f => ({ ...f, title: e.target.value }))} className="font-body" />
          <Input placeholder="Mata Pelajaran *" value={form.subject} onChange={e => setForm(f => ({ ...f, subject: e.target.value }))} className="font-body" />
          <Input placeholder="Kelas" value={form.gradeLevel} onChange={e => setForm(f => ({ ...f, gradeLevel: e.target.value }))} className="font-body" />
        </div>

        {/* Add questions */}
        <div className="bg-gray-50 rounded-xl p-4 mb-3">
          <h4 className="font-body text-sm font-semibold text-gray-700 mb-3">Tambah Pertanyaan</h4>
          <Input placeholder="Pertanyaan" value={newQ.question} onChange={e => setNewQ(q => ({ ...q, question: e.target.value }))} className="font-body mb-2" />
          <Input placeholder="Jawaban Benar" value={newQ.correctAnswer} onChange={e => setNewQ(q => ({ ...q, correctAnswer: e.target.value }))} className="font-body mb-2" />
          <div className="grid grid-cols-2 gap-2 mb-2">
            {newQ.options.map((opt, i) => (
              <Input key={i} placeholder={`Pilihan ${i + 1}`} value={opt} onChange={e => { const opts = [...newQ.options]; opts[i] = e.target.value; setNewQ(q => ({ ...q, options: opts })); }} className="font-body text-sm" />
            ))}
          </div>
          <Button onClick={addQuestion} size="sm" variant="outline" className="font-body text-sm">
            <Plus className="mr-1 h-3 w-3" /> Tambah Pertanyaan
          </Button>
        </div>

        {questions.length > 0 && (
          <div className="mb-3">
            <p className="font-body text-sm text-gray-600 mb-2">{questions.length} pertanyaan ditambahkan:</p>
            {questions.map((q, i) => (
              <div key={i} className="flex items-center justify-between bg-white rounded-lg p-2 mb-1 border border-gray-100">
                <span className="font-body text-sm text-gray-700">{i + 1}. {q.question}</span>
                <button onClick={() => setQuestions(qs => qs.filter((_, j) => j !== i))} className="text-red-400 hover:text-red-600">
                  <Trash2 className="h-3 w-3" />
                </button>
              </div>
            ))}
          </div>
        )}

        <Button
          onClick={() => form.title && form.subject && questions.length > 0 && addExercise.mutate({ ...form, questions })}
          disabled={!form.title || !form.subject || questions.length === 0 || addExercise.isPending}
          className="font-body bg-green-600 hover:bg-green-700"
        >
          <Plus className="mr-2 h-4 w-4" /> Simpan Soal ({questions.length} pertanyaan)
        </Button>
      </div>

      <div className="bg-white rounded-2xl border border-gray-100 overflow-hidden">
        <div className="p-4 border-b border-gray-100">
          <h2 className="font-game text-lg text-gray-800">Soal Saya ({exercises?.length || 0})</h2>
        </div>
        {isLoading ? <div className="flex justify-center py-8"><Loader2 className="h-6 w-6 animate-spin text-green-500" /></div> : (
          exercises?.length === 0 ? (
            <div className="text-center py-8">
              <Pencil className="h-10 w-10 text-gray-300 mx-auto mb-2" />
              <p className="font-body text-gray-500 text-sm">Belum ada soal yang dibuat.</p>
            </div>
          ) : (
            <div className="divide-y divide-gray-50">
              {exercises?.map(e => (
                <div key={e.id} className="p-4">
                  <div className="flex items-start justify-between">
                    <div>
                      <div className="font-body text-sm font-semibold text-gray-800">{e.title}</div>
                      <div className="font-body text-xs text-gray-500">{e.subject} • {e.gradeLevel || "Semua"} • {e.totalQuestions} soal</div>
                    </div>
                    <span className={`font-body text-xs px-2 py-0.5 rounded-full ${
                      e.status === "approved" ? "bg-green-100 text-green-700" :
                      e.status === "rejected" ? "bg-red-100 text-red-700" :
                      "bg-yellow-100 text-yellow-700"
                    }`}>
                      {e.status === "approved" ? "✓ Disetujui" : e.status === "rejected" ? "✗ Ditolak" : "⏳ Menunggu"}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )
        )}
      </div>
    </div>
  );
}
