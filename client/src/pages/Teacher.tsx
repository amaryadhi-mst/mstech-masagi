import { useState, useRef, useCallback } from "react";
import { useAuth } from "@/_core/hooks/useAuth";
import { trpc } from "@/lib/trpc";
import { Link } from "wouter";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Loader2, BookOpen, Pencil, Plus, Trash2, Upload, Video, FileText, ChevronDown, ChevronUp, Edit2, Check, X, FileSpreadsheet, AlertCircle, CheckCircle2, Download } from "lucide-react";
import NavLogo from "@/components/NavLogo";
import { toast } from "sonner";

type TeacherTab = "exercises" | "materials" | "videos";

export default function Teacher() {
  const { isAuthenticated, loading } = useAuth();
  const { data: stats } = trpc.userStats.get.useQuery(undefined, { enabled: isAuthenticated });
  const [tab, setTab] = useState<TeacherTab>("exercises");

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
          <Link href="/">
            <NavLogo size="md" />
          </Link>
          <div className="flex items-center gap-2">
            <span className="font-body text-sm text-green-600 font-semibold bg-green-50 px-3 py-1 rounded-full">Portal Guru</span>
            <Link href="/dashboard"><Button variant="ghost" size="sm" className="font-body">Dashboard</Button></Link>
            {stats?.role === "admin" && (
              <Link href="/admin"><Button variant="ghost" size="sm" className="font-body">Admin Panel</Button></Link>
            )}
          </div>
        </div>
      </nav>

      <div className="container py-6 max-w-5xl">
        <div className="mb-6">
          <h1 className="font-game text-3xl text-gray-800">Portal Guru</h1>
          <p className="font-body text-sm text-gray-500 mt-1">Kelola soal latihan, materi, dan video pembelajaran</p>
        </div>

        {/* Tab Navigation */}
        <div className="flex gap-2 mb-6 bg-white rounded-2xl p-1.5 border border-gray-100 w-fit shadow-sm">
          {([
            { key: "exercises", label: "✏️ Kelola Soal", icon: Pencil },
            { key: "materials", label: "📄 Upload Materi", icon: FileText },
            { key: "videos", label: "🎬 Kelola Video", icon: Video },
          ] as const).map(t => (
            <button
              key={t.key}
              onClick={() => setTab(t.key)}
              className={`px-4 py-2 rounded-xl font-body text-sm font-semibold transition-all ${
                tab === t.key
                  ? "bg-green-600 text-white shadow-sm"
                  : "text-gray-600 hover:bg-green-50"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {tab === "exercises" && <ExercisesTab />}
        {tab === "materials" && <MaterialsTab />}
        {tab === "videos" && <VideosTab />}
      </div>
    </div>
  );
}

// ─── CSV TYPES ───────────────────────────────────────────────────────────────
type CsvRow = {
  row: number;
  question: string;
  correctAnswer: number;
  option1: number;
  option2: number;
  option3: number;
  option4: number;
  hint?: string;
  difficulty?: 'easy' | 'medium' | 'hard';
  exerciseType?: 'addition' | 'subtraction' | 'multiplication' | 'division' | 'mixed' | 'story_problem' | 'finger_recognition' | 'comparison';
  parseError?: string;
};

type ImportResult = { row: number; success: boolean; error?: string };

// ─── CSV TEMPLATE DOWNLOAD ───────────────────────────────────────────────────
function downloadCsvTemplate() {
  const header = "question,correctAnswer,option1,option2,option3,option4,hint,difficulty,exerciseType";
  const rows = [
    "3 + 4 = ?,7,7,5,6,8,Tunjukkan 3 jari lalu tambah 4 jari,easy,addition",
    "10 - 3 = ?,7,7,4,9,2,Mulai dari 10 kurangi 3,easy,subtraction",
    "5 × 2 = ?,10,10,8,12,6,Lima dua kali,medium,multiplication",
  ];
  const csv = [header, ...rows].join("\n");
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = "template_soal_jari_aljabar.csv";
  a.click();
  URL.revokeObjectURL(url);
}

// ─── CSV PARSER ──────────────────────────────────────────────────────────────
/** Parse a single CSV line respecting double-quoted fields (RFC 4180 subset). */
function parseCsvLine(line: string): string[] {
  const result: string[] = [];
  let cur = "";
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') { cur += '"'; i++; } // escaped quote
      else { inQuotes = !inQuotes; }
    } else if (ch === ',' && !inQuotes) {
      result.push(cur.trim());
      cur = "";
    } else {
      cur += ch;
    }
  }
  result.push(cur.trim());
  return result;
}

function parseCsv(text: string): CsvRow[] {
  const lines = text.replace(/^\uFEFF/, "").trim().split(/\r?\n/).filter(line => line.trim() !== "");
  if (lines.length < 2) return [];
  // Skip header row
  const dataLines = lines[0].toLowerCase().includes("question") ? lines.slice(1) : lines;
  return dataLines.map((line, idx) => {
    const cols = parseCsvLine(line);
    const [question, correctAnswerRaw, opt1, opt2, opt3, opt4, hint, difficulty, exerciseType] = cols;
    const correctAnswer = parseFloat(correctAnswerRaw);
    const option1 = parseFloat(opt1);
    const option2 = parseFloat(opt2);
    const option3 = parseFloat(opt3);
    const option4 = parseFloat(opt4);
    const errors: string[] = [];
    if (!question) errors.push("kolom 'question' kosong");
    if (isNaN(correctAnswer)) errors.push("'correctAnswer' bukan angka");
    if (isNaN(option1) || isNaN(option2) || isNaN(option3) || isNaN(option4)) errors.push("pilihan jawaban (option1-4) harus angka");
    if (!isNaN(correctAnswer) && ![option1, option2, option3, option4].some(n => isNaN(n)) && ![option1, option2, option3, option4].includes(correctAnswer)) {
      errors.push("'correctAnswer' harus sama dengan salah satu option1-option4");
    }
    const validDifficulties = ['easy', 'medium', 'hard'];
    const validTypes = ['addition', 'subtraction', 'multiplication', 'division', 'mixed', 'story_problem', 'finger_recognition', 'comparison'];
    return {
      row: idx + 1,
      question: question || "",
      correctAnswer,
      option1,
      option2,
      option3,
      option4,
      hint: hint || undefined,
      difficulty: (validDifficulties.includes(difficulty) ? difficulty : 'easy') as CsvRow['difficulty'],
      exerciseType: (validTypes.includes(exerciseType) ? exerciseType : 'mixed') as CsvRow['exerciseType'],
      parseError: errors.length > 0 ? errors.join("; ") : undefined,
    };
  }).filter(r => r.question || !isNaN(r.correctAnswer));
}

// ─── EXERCISES TAB ────────────────────────────────────────────────────────────
function ExercisesTab() {
  const { data: levels, isLoading: levelsLoading } = trpc.levels.list.useQuery();
  const [selectedLevelId, setSelectedLevelId] = useState<number | null>(null);
  const [isAssessment, setIsAssessment] = useState(false);
  const [showAddForm, setShowAddForm] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);

  // CSV Upload state
  const [showCsvPanel, setShowCsvPanel] = useState(false);
  const [csvRows, setCsvRows] = useState<CsvRow[]>([]);
  const [csvFileName, setCsvFileName] = useState("");
  const [importResults, setImportResults] = useState<ImportResult[] | null>(null);
  const [importSummary, setImportSummary] = useState<{ successCount: number; totalRows: number } | null>(null);
  const csvFileRef = useRef<HTMLInputElement>(null);

  const bulkImport = trpc.adminExercises.bulkImportCSV.useMutation({
    onSuccess: (data) => {
      setImportResults(data.results);
      setImportSummary({ successCount: data.successCount, totalRows: data.totalRows });
      refetch();
      if (data.successCount === data.totalRows) {
        toast.success(`✅ ${data.successCount} soal berhasil diimport!`);
      } else {
        toast.warning(`⚠️ ${data.successCount}/${data.totalRows} soal berhasil. ${data.totalRows - data.successCount} gagal.`);
      }
    },
    onError: (err) => toast.error(err.message),
  });

  const handleCsvFile = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setCsvFileName(file.name);
    setImportResults(null);
    setImportSummary(null);
    const reader = new FileReader();
    reader.onload = (ev) => {
      const text = ev.target?.result as string;
      const parsed = parseCsv(text);
      setCsvRows(parsed);
    };
    reader.readAsText(file);
    // Reset input so same file can be re-selected
    e.target.value = "";
  }, []);

  const handleImport = () => {
    if (!selectedLevelId || csvRows.length === 0) return;
    const validRows = csvRows.filter(r => !r.parseError);
    if (validRows.length === 0) { toast.error("Tidak ada baris valid untuk diimport."); return; }
    bulkImport.mutate({
      levelId: selectedLevelId,
      isAssessment,
      rows: validRows.map(r => ({
        question: r.question,
        correctAnswer: r.correctAnswer,
        option1: r.option1,
        option2: r.option2,
        option3: r.option3,
        option4: r.option4,
        hint: r.hint,
        difficulty: r.difficulty,
        exerciseType: r.exerciseType,
      })),
    });
  };

  const { data: exercises, isLoading: exLoading, refetch } = trpc.adminExercises.listByLevel.useQuery(
    { levelId: selectedLevelId!, isAssessment },
    { enabled: selectedLevelId !== null }
  );

  const addEx = trpc.adminExercises.add.useMutation({ onSuccess: () => { refetch(); setShowAddForm(false); toast.success("Soal berhasil ditambahkan!"); } });
  const deleteEx = trpc.adminExercises.delete.useMutation({ onSuccess: () => { refetch(); toast.success("Soal dihapus"); } });
  const updateEx = trpc.adminExercises.update.useMutation({ onSuccess: () => { refetch(); setEditingId(null); toast.success("Soal diperbarui!"); } });

  const emptyForm = { question: "", operand1: "", operand2: "", operator: "+", correctAnswer: "", options: ["", "", "", ""], hint: "", difficulty: "easy" as const, exerciseType: "addition" as const };
  const [form, setForm] = useState(emptyForm);
  const [editForm, setEditForm] = useState<any>(null);

  const handleAdd = () => {
    if (!selectedLevelId || !form.question || form.correctAnswer === "") return;
    const correctAnswer = Number(form.correctAnswer);
    const rawOpts = form.options.map(v => String(v).trim()).filter(v => v !== "").map(Number);
    if (!Number.isFinite(correctAnswer) || rawOpts.some(n => !Number.isFinite(n))) {
      toast.error("Jawaban dan pilihan harus berupa angka yang valid.");
      return;
    }
    const opts = Array.from(new Set(rawOpts));
    if (opts.length > 0 && opts.length < 2) {
      toast.error("Isi minimal dua pilihan jawaban yang berbeda, atau kosongkan semua pilihan.");
      return;
    }
    if (opts.length >= 2 && !opts.includes(correctAnswer)) {
      toast.error("Jawaban benar harus ada di salah satu pilihan jawaban.");
      return;
    }
    addEx.mutate({
      levelId: selectedLevelId,
      exerciseType: form.exerciseType,
      question: form.question,
      operand1: form.operand1 ? Number(form.operand1) : undefined,
      operand2: form.operand2 ? Number(form.operand2) : undefined,
      operator: form.operator || undefined,
      correctAnswer,
      options: opts.length >= 2 ? opts : undefined,
      hint: form.hint || undefined,
      difficulty: form.difficulty,
      isAssessment,
    });
    setForm(emptyForm);
  };

  const handleUpdate = (id: number) => {
    if (!editForm || editForm.correctAnswer === "") return;
    const correctAnswer = Number(editForm.correctAnswer);
    const rawOpts: number[] = (editForm.options || []).map((v: any) => String(v).trim()).filter((v: string) => v !== "").map((v: string) => Number(v));
    if (!Number.isFinite(correctAnswer) || rawOpts.some((n: number) => !Number.isFinite(n))) {
      toast.error("Jawaban dan pilihan harus berupa angka yang valid.");
      return;
    }
    const opts: number[] = Array.from(new Set<number>(rawOpts));
    if (opts.length > 0 && opts.length < 2) {
      toast.error("Isi minimal dua pilihan jawaban yang berbeda, atau kosongkan semua pilihan.");
      return;
    }
    if (opts.length >= 2 && !opts.includes(correctAnswer)) {
      toast.error("Jawaban benar harus ada di salah satu pilihan jawaban.");
      return;
    }
    updateEx.mutate({
      id,
      question: editForm.question,
      operand1: editForm.operand1 ? Number(editForm.operand1) : undefined,
      operand2: editForm.operand2 ? Number(editForm.operand2) : undefined,
      operator: editForm.operator || undefined,
      correctAnswer,
      options: opts,
      hint: editForm.hint || undefined,
      difficulty: editForm.difficulty,
    });
  };

  return (
    <div className="space-y-4">
      {/* Level & Type Selector */}
      <div className="bg-white rounded-2xl border border-gray-100 p-4 shadow-sm">
        <h3 className="font-game text-base text-gray-800 mb-3">Pilih Level & Jenis Soal</h3>
        <div className="flex flex-wrap gap-3 items-center">
          <select
            value={selectedLevelId ?? ""}
            onChange={e => setSelectedLevelId(e.target.value ? Number(e.target.value) : null)}
            className="font-body border border-gray-200 rounded-xl px-3 py-2 text-sm bg-white min-w-[180px]"
          >
            <option value="">-- Pilih Level --</option>
            {levels?.map(l => <option key={l.id} value={l.id}>{l.icon} {l.name}</option>)}
          </select>
          <div className="flex gap-2">
            <button
              onClick={() => setIsAssessment(false)}
              className={`px-4 py-2 rounded-xl font-body text-sm font-semibold transition-all ${!isAssessment ? "bg-indigo-600 text-white" : "bg-gray-100 text-gray-600 hover:bg-indigo-50"}`}
            >
              ✏️ Latihan
            </button>
            <button
              onClick={() => setIsAssessment(true)}
              className={`px-4 py-2 rounded-xl font-body text-sm font-semibold transition-all ${isAssessment ? "bg-purple-600 text-white" : "bg-gray-100 text-gray-600 hover:bg-purple-50"}`}
            >
              🏆 Ujian
            </button>
          </div>
          {selectedLevelId && (
            <div className="flex gap-2 ml-auto">
              <Button
                onClick={() => setShowAddForm(v => !v)}
                className="font-body bg-green-600 hover:bg-green-700"
                size="sm"
              >
                <Plus className="mr-1 h-4 w-4" /> Tambah Soal
              </Button>
              <Button
                onClick={() => { setShowCsvPanel(v => !v); setCsvRows([]); setImportResults(null); setImportSummary(null); }}
                variant="outline"
                className="font-body border-indigo-300 text-indigo-700 hover:bg-indigo-50"
                size="sm"
              >
                <FileSpreadsheet className="mr-1 h-4 w-4" /> Upload CSV
              </Button>
            </div>
          )}
        </div>
      </div>

      {/* CSV Upload Panel */}
      {showCsvPanel && selectedLevelId && (
        <div className="bg-indigo-50 rounded-2xl border border-indigo-200 p-5 shadow-sm space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="font-game text-base text-indigo-800">Upload Soal dari CSV</h3>
              <p className="font-body text-xs text-indigo-600 mt-0.5">Import banyak soal sekaligus menggunakan file CSV.</p>
            </div>
            <Button variant="outline" size="sm" onClick={downloadCsvTemplate} className="font-body text-xs border-indigo-300 text-indigo-700 hover:bg-indigo-100">
              <Download className="mr-1 h-3 w-3" /> Download Template
            </Button>
          </div>

          {/* Format guide */}
          <div className="bg-white rounded-xl border border-indigo-100 p-3">
            <p className="font-body text-xs font-semibold text-gray-700 mb-1">Format kolom CSV:</p>
            <code className="font-mono text-xs text-indigo-700 bg-indigo-50 px-2 py-1 rounded block overflow-x-auto">
              question, correctAnswer, option1, option2, option3, option4, hint (opsional), difficulty (easy/medium/hard), exerciseType (addition/subtraction/...)
            </code>
            <p className="font-body text-xs text-gray-500 mt-1.5">⚠️ Jawaban benar (<code>correctAnswer</code>) harus sama persis dengan salah satu dari option1–option4.</p>
          </div>

          {/* File picker */}
          <div className="flex items-center gap-3">
            <input ref={csvFileRef} type="file" accept=".csv,text/csv" className="hidden" onChange={handleCsvFile} />
            <Button
              variant="outline"
              size="sm"
              onClick={() => csvFileRef.current?.click()}
              className="font-body border-indigo-300 text-indigo-700 hover:bg-indigo-100"
            >
              <Upload className="mr-1 h-4 w-4" /> Pilih File CSV
            </Button>
            {csvFileName && (
              <span className="font-body text-sm text-gray-600">
                <FileSpreadsheet className="inline h-4 w-4 mr-1 text-indigo-500" />{csvFileName}
                {csvRows.length > 0 && <span className="ml-1 text-indigo-600 font-semibold">({csvRows.length} baris terdeteksi)</span>}
              </span>
            )}
          </div>

          {/* Preview table */}
          {csvRows.length > 0 && !importResults && (
            <div>
              <p className="font-body text-xs font-semibold text-gray-700 mb-2">Preview Data ({csvRows.filter(r => !r.parseError).length} valid, {csvRows.filter(r => r.parseError).length} error):</p>
              <div className="overflow-x-auto rounded-xl border border-indigo-100">
                <table className="w-full text-xs font-body">
                  <thead className="bg-indigo-100 text-indigo-800">
                    <tr>
                      <th className="px-3 py-2 text-left">#</th>
                      <th className="px-3 py-2 text-left">Soal</th>
                      <th className="px-3 py-2 text-center">Jawaban</th>
                      <th className="px-3 py-2 text-center">Pilihan</th>
                      <th className="px-3 py-2 text-center">Kesulitan</th>
                      <th className="px-3 py-2 text-left">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-indigo-50">
                    {csvRows.map(r => (
                      <tr key={r.row} className={r.parseError ? "bg-red-50" : "bg-white"}>
                        <td className="px-3 py-2 text-gray-400">{r.row}</td>
                        <td className="px-3 py-2 text-gray-800 max-w-[200px] truncate">{r.question}</td>
                        <td className="px-3 py-2 text-center font-semibold text-indigo-700">{isNaN(r.correctAnswer) ? "—" : r.correctAnswer}</td>
                        <td className="px-3 py-2 text-center text-gray-500">{[r.option1, r.option2, r.option3, r.option4].filter(n => !isNaN(n)).join(", ")}</td>
                        <td className="px-3 py-2 text-center">
                          <span className={`px-1.5 py-0.5 rounded-full text-xs ${
                            r.difficulty === 'hard' ? 'bg-red-100 text-red-700' :
                            r.difficulty === 'medium' ? 'bg-yellow-100 text-yellow-700' :
                            'bg-green-100 text-green-700'
                          }`}>{r.difficulty ?? 'easy'}</span>
                        </td>
                        <td className="px-3 py-2">
                          {r.parseError
                            ? <span className="flex items-center gap-1 text-red-600"><AlertCircle className="h-3 w-3" />{r.parseError}</span>
                            : <span className="flex items-center gap-1 text-green-600"><CheckCircle2 className="h-3 w-3" />Valid</span>
                          }
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="flex gap-2 mt-3">
                <Button
                  onClick={handleImport}
                  disabled={bulkImport.isPending || csvRows.filter(r => !r.parseError).length === 0}
                  className="font-body bg-indigo-600 hover:bg-indigo-700"
                  size="sm"
                >
                  {bulkImport.isPending
                    ? <><Loader2 className="h-4 w-4 animate-spin mr-2" />Mengimport...</>
                    : <><Upload className="h-4 w-4 mr-2" />Import {csvRows.filter(r => !r.parseError).length} Soal Valid</>
                  }
                </Button>
                <Button variant="outline" size="sm" onClick={() => { setCsvRows([]); setCsvFileName(""); }} className="font-body">Reset</Button>
              </div>
            </div>
          )}

          {/* Import results */}
          {importResults && importSummary && (
            <div className="space-y-2">
              <div className={`rounded-xl p-3 flex items-center gap-3 ${
                importSummary.successCount === importSummary.totalRows ? "bg-green-50 border border-green-200" : "bg-yellow-50 border border-yellow-200"
              }`}>
                {importSummary.successCount === importSummary.totalRows
                  ? <CheckCircle2 className="h-5 w-5 text-green-600 shrink-0" />
                  : <AlertCircle className="h-5 w-5 text-yellow-600 shrink-0" />
                }
                <div>
                  <p className="font-body text-sm font-semibold text-gray-800">
                    {importSummary.successCount} dari {importSummary.totalRows} soal berhasil diimport
                  </p>
                  {importSummary.successCount < importSummary.totalRows && (
                    <p className="font-body text-xs text-gray-500 mt-0.5">{importSummary.totalRows - importSummary.successCount} baris gagal — lihat detail di bawah.</p>
                  )}
                </div>
              </div>
              {importResults.some(r => !r.success) && (
                <div className="rounded-xl border border-red-100 overflow-hidden">
                  <div className="bg-red-50 px-3 py-2">
                    <p className="font-body text-xs font-semibold text-red-700">Baris yang gagal:</p>
                  </div>
                  <div className="divide-y divide-red-50">
                    {importResults.filter(r => !r.success).map(r => (
                      <div key={r.row} className="flex items-center gap-2 px-3 py-1.5 bg-white">
                        <AlertCircle className="h-3 w-3 text-red-500 shrink-0" />
                        <span className="font-body text-xs text-gray-600">Baris {r.row}: {r.error}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
              <Button variant="outline" size="sm" onClick={() => { setShowCsvPanel(false); setCsvRows([]); setCsvFileName(""); setImportResults(null); setImportSummary(null); }} className="font-body">
                Tutup
              </Button>
            </div>
          )}
        </div>
      )}

      {/* Add Form */}
      {showAddForm && selectedLevelId && (
        <div className="bg-green-50 rounded-2xl border border-green-200 p-4 shadow-sm">
          <h3 className="font-game text-base text-green-800 mb-3">
            Tambah Soal {isAssessment ? "Ujian" : "Latihan"} Baru
          </h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div className="md:col-span-2">
              <label className="font-body text-xs text-gray-600 mb-1 block">Teks Soal *</label>
              <Input placeholder="Contoh: 3 + 4 = ?" value={form.question} onChange={e => setForm(f => ({ ...f, question: e.target.value }))} className="font-body" />
            </div>
            <div>
              <label className="font-body text-xs text-gray-600 mb-1 block">Operand 1</label>
              <Input type="number" placeholder="Angka pertama" value={form.operand1} onChange={e => setForm(f => ({ ...f, operand1: e.target.value }))} className="font-body" />
            </div>
            <div>
              <label className="font-body text-xs text-gray-600 mb-1 block">Operator</label>
              <select value={form.operator} onChange={e => setForm(f => ({ ...f, operator: e.target.value }))} className="font-body border border-gray-200 rounded-lg px-3 py-2 text-sm w-full">
                {["+", "-", "×", "÷"].map(op => <option key={op} value={op}>{op}</option>)}
              </select>
            </div>
            <div>
              <label className="font-body text-xs text-gray-600 mb-1 block">Operand 2</label>
              <Input type="number" placeholder="Angka kedua" value={form.operand2} onChange={e => setForm(f => ({ ...f, operand2: e.target.value }))} className="font-body" />
            </div>
            <div>
              <label className="font-body text-xs text-gray-600 mb-1 block">Jawaban Benar *</label>
              <Input type="number" placeholder="Jawaban yang benar" value={form.correctAnswer} onChange={e => setForm(f => ({ ...f, correctAnswer: e.target.value }))} className="font-body" />
            </div>
            <div>
              <label className="font-body text-xs text-gray-600 mb-1 block">Jenis Soal</label>
              <select value={form.exerciseType} onChange={e => setForm(f => ({ ...f, exerciseType: e.target.value as any }))} className="font-body border border-gray-200 rounded-lg px-3 py-2 text-sm w-full">
                {["addition", "subtraction", "multiplication", "division", "mixed", "story_problem"].map(t => (
                  <option key={t} value={t}>{t === "addition" ? "Penjumlahan" : t === "subtraction" ? "Pengurangan" : t === "multiplication" ? "Perkalian" : t === "division" ? "Pembagian" : t === "mixed" ? "Campuran" : "Cerita"}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="font-body text-xs text-gray-600 mb-1 block">Tingkat Kesulitan</label>
              <select value={form.difficulty} onChange={e => setForm(f => ({ ...f, difficulty: e.target.value as any }))} className="font-body border border-gray-200 rounded-lg px-3 py-2 text-sm w-full">
                <option value="easy">🟢 Mudah</option>
                <option value="medium">🟡 Sedang</option>
                <option value="hard">🔴 Sulit</option>
              </select>
            </div>
            <div className="md:col-span-2">
              <label className="font-body text-xs text-gray-600 mb-1 block">Pilihan Jawaban (opsional, pisahkan per kotak)</label>
              <div className="grid grid-cols-4 gap-2">
                {form.options.map((opt, i) => (
                  <Input key={i} type="number" placeholder={`Pilihan ${i + 1}`} value={opt} onChange={e => { const opts = [...form.options]; opts[i] = e.target.value; setForm(f => ({ ...f, options: opts })); }} className="font-body text-sm" />
                ))}
              </div>
            </div>
            <div className="md:col-span-2">
              <label className="font-body text-xs text-gray-600 mb-1 block">Petunjuk (opsional)</label>
              <Input placeholder="Petunjuk untuk siswa" value={form.hint} onChange={e => setForm(f => ({ ...f, hint: e.target.value }))} className="font-body" />
            </div>
          </div>
          <div className="flex gap-2 mt-4">
            <Button onClick={handleAdd} disabled={!form.question || form.correctAnswer === "" || addEx.isPending} className="font-body bg-green-600 hover:bg-green-700">
              {addEx.isPending ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : <Plus className="mr-2 h-4 w-4" />}
              Simpan Soal
            </Button>
            <Button variant="outline" onClick={() => { setShowAddForm(false); setForm(emptyForm); }} className="font-body">Batal</Button>
          </div>
        </div>
      )}

      {/* Exercise List */}
      {selectedLevelId && (
        <div className="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden">
          <div className="p-4 border-b border-gray-100 flex items-center justify-between">
            <h2 className="font-game text-lg text-gray-800">
              Daftar Soal {isAssessment ? "Ujian" : "Latihan"} ({exercises?.length || 0} soal)
            </h2>
          </div>
          {exLoading ? (
            <div className="flex justify-center py-8"><Loader2 className="h-6 w-6 animate-spin text-indigo-500" /></div>
          ) : exercises?.length === 0 ? (
            <div className="text-center py-10">
              <Pencil className="h-10 w-10 text-gray-300 mx-auto mb-2" />
              <p className="font-body text-gray-500 text-sm">Belum ada soal untuk level ini.</p>
              <p className="font-body text-gray-400 text-xs mt-1">Klik "Tambah Soal" untuk mulai menambahkan.</p>
            </div>
          ) : (
            <div className="divide-y divide-gray-50">
              {exercises?.map((ex, idx) => (
                <div key={ex.id} className="p-4">
                  {editingId === ex.id ? (
                    // Edit Mode
                    <div className="space-y-3">
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                        <div className="md:col-span-2">
                          <label className="font-body text-xs text-gray-600 mb-1 block">Teks Soal</label>
                          <Input value={editForm?.question || ""} onChange={e => setEditForm((f: any) => ({ ...f, question: e.target.value }))} className="font-body" />
                        </div>
                        <div>
                          <label className="font-body text-xs text-gray-600 mb-1 block">Jawaban Benar</label>
                          <Input type="number" value={editForm?.correctAnswer ?? ""} onChange={e => setEditForm((f: any) => ({ ...f, correctAnswer: e.target.value }))} className="font-body" />
                        </div>
                        <div>
                          <label className="font-body text-xs text-gray-600 mb-1 block">Tingkat Kesulitan</label>
                          <select value={editForm?.difficulty || "easy"} onChange={e => setEditForm((f: any) => ({ ...f, difficulty: e.target.value }))} className="font-body border border-gray-200 rounded-lg px-3 py-2 text-sm w-full">
                            <option value="easy">🟢 Mudah</option>
                            <option value="medium">🟡 Sedang</option>
                            <option value="hard">🔴 Sulit</option>
                          </select>
                        </div>
                        <div className="md:col-span-2">
                          <label className="font-body text-xs text-gray-600 mb-1 block">Pilihan Jawaban</label>
                          <div className="grid grid-cols-4 gap-2">
                            {[0, 1, 2, 3].map(i => (
                              <Input key={i} type="number" placeholder={`Pilihan ${i + 1}`} value={(editForm?.options || [])[i] ?? ""} onChange={e => { const opts = [...(editForm?.options || [])]; opts[i] = e.target.value; setEditForm((f: any) => ({ ...f, options: opts })); }} className="font-body text-sm" />
                            ))}
                          </div>
                        </div>
                        <div className="md:col-span-2">
                          <label className="font-body text-xs text-gray-600 mb-1 block">Petunjuk</label>
                          <Input value={editForm?.hint || ""} onChange={e => setEditForm((f: any) => ({ ...f, hint: e.target.value }))} className="font-body" placeholder="Petunjuk (opsional)" />
                        </div>
                      </div>
                      <div className="flex gap-2">
                        <Button size="sm" onClick={() => handleUpdate(ex.id)} disabled={updateEx.isPending} className="font-body bg-indigo-600 hover:bg-indigo-700">
                          {updateEx.isPending ? <Loader2 className="h-3 w-3 animate-spin mr-1" /> : <Check className="h-3 w-3 mr-1" />} Simpan
                        </Button>
                        <Button size="sm" variant="outline" onClick={() => setEditingId(null)} className="font-body">
                          <X className="h-3 w-3 mr-1" /> Batal
                        </Button>
                      </div>
                    </div>
                  ) : (
                    // View Mode
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 mb-1">
                          <span className="font-body text-xs text-gray-400">#{idx + 1}</span>
                          <span className={`font-body text-xs px-2 py-0.5 rounded-full ${ex.difficulty === "easy" ? "bg-green-100 text-green-700" : ex.difficulty === "medium" ? "bg-yellow-100 text-yellow-700" : "bg-red-100 text-red-700"}`}>
                            {ex.difficulty === "easy" ? "🟢 Mudah" : ex.difficulty === "medium" ? "🟡 Sedang" : "🔴 Sulit"}
                          </span>
                        </div>
                        <p className="font-body text-sm font-semibold text-gray-800">{ex.question}</p>
                        <p className="font-body text-xs text-indigo-600 mt-0.5">Jawaban: <strong>{ex.correctAnswer}</strong></p>
                        {Array.isArray(ex.options as unknown) && ((ex.options as any[]).length > 0) && (
                          <p className="font-body text-xs text-gray-500 mt-0.5">Pilihan: {(ex.options as any[]).map(String).join(", ")}</p>
                        )}
                        {ex.hint && <p className="font-body text-xs text-amber-600 mt-0.5">💡 {String(ex.hint)}</p>}
                      </div>
                      <div className="flex gap-1 shrink-0">
                        <button
                          onClick={() => { setEditingId(ex.id); setEditForm({ question: ex.question, correctAnswer: ex.correctAnswer, options: Array.isArray(ex.options) ? (ex.options as any[]).map(String) : [], hint: ex.hint || "", difficulty: ex.difficulty || "easy" }); }}
                          className="p-1.5 text-indigo-400 hover:text-indigo-600 hover:bg-indigo-50 rounded-lg transition-colors"
                          title="Edit soal"
                        >
                          <Edit2 className="h-4 w-4" />
                        </button>
                        <button
                          onClick={() => { if (confirm("Hapus soal ini?")) deleteEx.mutate({ id: ex.id }); }}
                          className="p-1.5 text-red-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors"
                          title="Hapus soal"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {!selectedLevelId && (
        <div className="bg-white rounded-2xl border border-dashed border-gray-200 p-10 text-center">
          <div className="text-4xl mb-3">📚</div>
          <p className="font-body text-gray-500">Pilih level di atas untuk melihat dan mengelola soal latihan.</p>
        </div>
      )}
    </div>
  );
}

// ─── MATERIALS TAB ────────────────────────────────────────────────────────────
function MaterialsTab() {
  const { data: materials, isLoading, refetch } = trpc.teacher.getMaterials.useQuery();
  const addMaterial = trpc.teacher.addMaterial.useMutation({
    onSuccess: () => { refetch(); setForm(emptyForm); setUploadedFile(null); toast.success("Materi berhasil ditambahkan!"); }
  });
  const emptyForm = { title: "", subject: "", gradeLevel: "", fileUrl: "", fileType: "pdf" as const, description: "" };
  const [form, setForm] = useState(emptyForm);
  const [uploading, setUploading] = useState(false);
  const [uploadedFile, setUploadedFile] = useState<{ name: string; url: string } | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const formData = new FormData();
      formData.append("file", file);
      const res = await fetch("/api/upload/material", { method: "POST", body: formData });
      if (!res.ok) throw new Error((await res.json()).error || "Upload gagal");
      const data = await res.json();
      setUploadedFile({ name: file.name, url: data.url });
      const ext = file.name.split(".").pop()?.toLowerCase() as any;
      setForm(f => ({ ...f, fileUrl: data.url, fileType: ["pdf", "ppt", "pptx", "doc", "docx"].includes(ext) ? ext : "pdf" }));
      toast.success("File berhasil diupload!");
    } catch (err: any) {
      toast.error(err.message || "Upload gagal");
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Upload Form */}
      <div className="bg-white rounded-2xl border border-gray-100 p-5 shadow-sm">
        <h3 className="font-game text-base text-gray-800 mb-4">Upload Materi Baru</h3>

        {/* File Upload Area */}
        <div
          onClick={() => fileRef.current?.click()}
          className={`border-2 border-dashed rounded-xl p-6 text-center cursor-pointer transition-all mb-4 ${uploadedFile ? "border-green-400 bg-green-50" : "border-gray-200 hover:border-indigo-400 hover:bg-indigo-50"}`}
        >
          <input ref={fileRef} type="file" accept=".pdf,.ppt,.pptx,.doc,.docx" onChange={handleFileUpload} className="hidden" />
          {uploading ? (
            <div className="flex flex-col items-center gap-2">
              <Loader2 className="h-8 w-8 animate-spin text-indigo-500" />
              <p className="font-body text-sm text-gray-500">Mengupload file...</p>
            </div>
          ) : uploadedFile ? (
            <div className="flex flex-col items-center gap-2">
              <div className="text-3xl">✅</div>
              <p className="font-body text-sm font-semibold text-green-700">{uploadedFile.name}</p>
              <p className="font-body text-xs text-gray-500">Klik untuk ganti file</p>
            </div>
          ) : (
            <div className="flex flex-col items-center gap-2">
              <Upload className="h-8 w-8 text-gray-400" />
              <p className="font-body text-sm font-semibold text-gray-700">Klik untuk upload file</p>
              <p className="font-body text-xs text-gray-400">PDF, PPT, PPTX, DOC, DOCX (maks. 20MB)</p>
            </div>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <div>
            <label className="font-body text-xs text-gray-600 mb-1 block">Judul Materi *</label>
            <Input placeholder="Contoh: Modul Penjumlahan Kelas 1" value={form.title} onChange={e => setForm(f => ({ ...f, title: e.target.value }))} className="font-body" />
          </div>
          <div>
            <label className="font-body text-xs text-gray-600 mb-1 block">Mata Pelajaran *</label>
            <Input placeholder="Contoh: Matematika" value={form.subject} onChange={e => setForm(f => ({ ...f, subject: e.target.value }))} className="font-body" />
          </div>
          <div>
            <label className="font-body text-xs text-gray-600 mb-1 block">Kelas / Level</label>
            <Input placeholder="Contoh: Kelas 1 SD" value={form.gradeLevel} onChange={e => setForm(f => ({ ...f, gradeLevel: e.target.value }))} className="font-body" />
          </div>
          <div>
            <label className="font-body text-xs text-gray-600 mb-1 block">Tipe File</label>
            <select value={form.fileType} onChange={e => setForm(f => ({ ...f, fileType: e.target.value as any }))} className="font-body border border-gray-200 rounded-lg px-3 py-2 text-sm w-full">
              {["pdf", "ppt", "pptx", "doc", "docx"].map(t => <option key={t} value={t}>{t.toUpperCase()}</option>)}
            </select>
          </div>
          <div className="md:col-span-2">
            <label className="font-body text-xs text-gray-600 mb-1 block">Deskripsi</label>
            <Input placeholder="Deskripsi singkat materi" value={form.description} onChange={e => setForm(f => ({ ...f, description: e.target.value }))} className="font-body" />
          </div>
          {!uploadedFile && (
            <div className="md:col-span-2">
              <label className="font-body text-xs text-gray-600 mb-1 block">Atau masukkan URL file langsung</label>
              <Input placeholder="https://..." value={form.fileUrl} onChange={e => setForm(f => ({ ...f, fileUrl: e.target.value }))} className="font-body" />
            </div>
          )}
        </div>
        <Button
          onClick={() => form.title && form.subject && form.fileUrl && addMaterial.mutate(form)}
          disabled={!form.title || !form.subject || !form.fileUrl || addMaterial.isPending}
          className="mt-4 font-body bg-green-600 hover:bg-green-700"
        >
          {addMaterial.isPending ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : <Plus className="mr-2 h-4 w-4" />}
          Simpan Materi
        </Button>
      </div>

      {/* Materials List */}
      <div className="bg-white rounded-2xl border border-gray-100 overflow-hidden shadow-sm">
        <div className="p-4 border-b border-gray-100">
          <h2 className="font-game text-lg text-gray-800">Materi Saya ({materials?.length || 0})</h2>
        </div>
        {isLoading ? (
          <div className="flex justify-center py-8"><Loader2 className="h-6 w-6 animate-spin text-green-500" /></div>
        ) : materials?.length === 0 ? (
          <div className="text-center py-10">
            <BookOpen className="h-10 w-10 text-gray-300 mx-auto mb-2" />
            <p className="font-body text-gray-500 text-sm">Belum ada materi yang diupload.</p>
          </div>
        ) : (
          <div className="divide-y divide-gray-50">
            {materials?.map(m => (
              <div key={m.id} className="p-4 flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${m.fileType === "pdf" ? "bg-red-100" : m.fileType?.includes("ppt") ? "bg-orange-100" : "bg-blue-100"}`}>
                    <FileText className={`h-5 w-5 ${m.fileType === "pdf" ? "text-red-600" : m.fileType?.includes("ppt") ? "text-orange-600" : "text-blue-600"}`} />
                  </div>
                  <div className="min-w-0">
                    <div className="font-body text-sm font-semibold text-gray-800 truncate">{m.title}</div>
                    <div className="font-body text-xs text-gray-500">{m.subject} • {m.gradeLevel || "Semua Kelas"} • {m.fileType?.toUpperCase()}</div>
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <span className={`font-body text-xs px-2 py-0.5 rounded-full ${m.status === "approved" ? "bg-green-100 text-green-700" : m.status === "rejected" ? "bg-red-100 text-red-700" : "bg-yellow-100 text-yellow-700"}`}>
                    {m.status === "approved" ? "✓ Disetujui" : m.status === "rejected" ? "✗ Ditolak" : "⏳ Menunggu"}
                  </span>
                  {m.fileUrl && (
                    <a href={m.fileUrl} target="_blank" rel="noopener noreferrer" className="font-body text-xs text-indigo-600 hover:underline">Lihat</a>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

// ─── VIDEOS TAB ────────────────────────────────────────────────────────────────
function VideosTab() {
  const { data: videos, isLoading, refetch } = trpc.videos.list.useQuery({});
  const addVideo = trpc.videos.add.useMutation({ onSuccess: () => { refetch(); setForm(emptyForm); toast.success("Video berhasil ditambahkan!"); } });
  const deleteVideo = trpc.videos.delete.useMutation({ onSuccess: () => { refetch(); toast.success("Video dihapus"); } });
  const emptyForm = { title: "", youtubeUrl: "", category: "Tutorial", description: "", level: "" };
  const [form, setForm] = useState(emptyForm);
  const [showForm, setShowForm] = useState(false);

  const getYoutubeId = (url: string) => {
    const match = url.match(/(?:youtube\.com\/(?:[^\/]+\/.+\/|(?:v|e(?:mbed)?)\/|.*[?&]v=)|youtu\.be\/)([^"&?\/\s]{11})/);
    return match?.[1] || null;
  };

  return (
    <div className="space-y-4">
      <div className="bg-white rounded-2xl border border-gray-100 p-4 shadow-sm flex items-center justify-between">
        <div>
          <h3 className="font-game text-base text-gray-800">Kelola Video Pembelajaran</h3>
          <p className="font-body text-xs text-gray-500 mt-0.5">Tambah video YouTube untuk siswa</p>
        </div>
        <Button onClick={() => setShowForm(v => !v)} className="font-body bg-green-600 hover:bg-green-700" size="sm">
          <Plus className="mr-1 h-4 w-4" /> Tambah Video
        </Button>
      </div>

      {showForm && (
        <div className="bg-green-50 rounded-2xl border border-green-200 p-4 shadow-sm">
          <h3 className="font-game text-base text-green-800 mb-3">Tambah Video Baru</h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div className="md:col-span-2">
              <label className="font-body text-xs text-gray-600 mb-1 block">Judul Video *</label>
              <Input placeholder="Contoh: Tutorial Penjumlahan Jari" value={form.title} onChange={e => setForm(f => ({ ...f, title: e.target.value }))} className="font-body" />
            </div>
            <div className="md:col-span-2">
              <label className="font-body text-xs text-gray-600 mb-1 block">URL YouTube *</label>
              <Input placeholder="https://www.youtube.com/watch?v=..." value={form.youtubeUrl} onChange={e => setForm(f => ({ ...f, youtubeUrl: e.target.value }))} className="font-body" />
              {form.youtubeUrl && getYoutubeId(form.youtubeUrl) && (
                <div className="mt-2 rounded-xl overflow-hidden w-full max-w-xs">
                  <img src={`https://img.youtube.com/vi/${getYoutubeId(form.youtubeUrl)}/mqdefault.jpg`} alt="thumbnail" className="w-full rounded-xl" />
                </div>
              )}
            </div>
            <div>
              <label className="font-body text-xs text-gray-600 mb-1 block">Kategori</label>
              <select value={form.category} onChange={e => setForm(f => ({ ...f, category: e.target.value }))} className="font-body border border-gray-200 rounded-lg px-3 py-2 text-sm w-full">
                {["Tutorial", "Latihan", "Cerita", "Lagu", "Lainnya"].map(c => <option key={c}>{c}</option>)}
              </select>
            </div>
            <div>
              <label className="font-body text-xs text-gray-600 mb-1 block">Level (opsional)</label>
              <Input placeholder="Contoh: TK1, SD2" value={form.level} onChange={e => setForm(f => ({ ...f, level: e.target.value }))} className="font-body" />
            </div>
            <div className="md:col-span-2">
              <label className="font-body text-xs text-gray-600 mb-1 block">Deskripsi</label>
              <Input placeholder="Deskripsi singkat video" value={form.description} onChange={e => setForm(f => ({ ...f, description: e.target.value }))} className="font-body" />
            </div>
          </div>
          <div className="flex gap-2 mt-4">
            <Button onClick={() => form.title && form.youtubeUrl && addVideo.mutate(form)} disabled={!form.title || !form.youtubeUrl || addVideo.isPending} className="font-body bg-green-600 hover:bg-green-700">
              {addVideo.isPending ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : <Plus className="mr-2 h-4 w-4" />}
              Simpan Video
            </Button>
            <Button variant="outline" onClick={() => { setShowForm(false); setForm(emptyForm); }} className="font-body">Batal</Button>
          </div>
        </div>
      )}

      <div className="bg-white rounded-2xl border border-gray-100 overflow-hidden shadow-sm">
        <div className="p-4 border-b border-gray-100">
          <h2 className="font-game text-lg text-gray-800">Daftar Video ({videos?.length || 0})</h2>
        </div>
        {isLoading ? (
          <div className="flex justify-center py-8"><Loader2 className="h-6 w-6 animate-spin text-green-500" /></div>
        ) : videos?.length === 0 ? (
          <div className="text-center py-10">
            <Video className="h-10 w-10 text-gray-300 mx-auto mb-2" />
            <p className="font-body text-gray-500 text-sm">Belum ada video yang ditambahkan.</p>
          </div>
        ) : (
          <div className="divide-y divide-gray-50">
            {videos?.map(v => {
              const ytId = getYoutubeId(v.youtubeUrl);
              return (
                <div key={v.id} className="p-4 flex items-center gap-3">
                  {ytId && (
                    <img src={`https://img.youtube.com/vi/${ytId}/mqdefault.jpg`} alt={v.title} className="w-20 h-14 object-cover rounded-lg shrink-0" />
                  )}
                  <div className="flex-1 min-w-0">
                    <div className="font-body text-sm font-semibold text-gray-800 truncate">{v.title}</div>
                    <div className="font-body text-xs text-gray-500">{v.category}{v.level ? ` • ${v.level}` : ""}</div>
                    {v.description && <div className="font-body text-xs text-gray-400 truncate mt-0.5">{String(v.description)}</div>}
                  </div>
                  <div className="flex gap-1 shrink-0">
                    <a href={v.youtubeUrl} target="_blank" rel="noopener noreferrer" className="p-1.5 text-indigo-400 hover:text-indigo-600 hover:bg-indigo-50 rounded-lg transition-colors" title="Buka YouTube">
                      <Video className="h-4 w-4" />
                    </a>
                    <button onClick={() => { if (confirm("Hapus video ini?")) deleteVideo.mutate({ id: v.id }); }} className="p-1.5 text-red-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors" title="Hapus video">
                      <Trash2 className="h-4 w-4" />
                    </button>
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
