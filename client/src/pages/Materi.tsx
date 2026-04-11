import { useState, useEffect, useRef } from "react";
import { Link } from "wouter";
import { trpc } from "@/lib/trpc";
import { useAuth } from "@/_core/hooks/useAuth";
import { getLoginUrl } from "@/const";
import NavLogo from "@/components/NavLogo";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { BookOpen, FileText, Search, X, Eye, Lock } from "lucide-react";

// ─── Types ───────────────────────────────────────────────────────────────────
interface Material {
  id: number;
  title: string;
  description?: string | null;
  subject: string;
  gradeLevel?: string | null;
  fileType: string;
  fileSize?: number | null;
  createdAt: Date;
}

// ─── Helpers ─────────────────────────────────────────────────────────────────
function formatFileSize(bytes?: number | null): string {
  if (!bytes) return "";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function fileTypeColor(type: string): string {
  const map: Record<string, string> = {
    pdf: "bg-red-100 text-red-700",
    ppt: "bg-orange-100 text-orange-700",
    pptx: "bg-orange-100 text-orange-700",
    doc: "bg-blue-100 text-blue-700",
    docx: "bg-blue-100 text-blue-700",
  };
  return map[type.toLowerCase()] ?? "bg-gray-100 text-gray-700";
}

function fileTypeIcon(type: string): string {
  const map: Record<string, string> = {
    pdf: "📄",
    ppt: "📊",
    pptx: "📊",
    doc: "📝",
    docx: "📝",
  };
  return map[type.toLowerCase()] ?? "📁";
}

// ─── MaterialViewer ───────────────────────────────────────────────────────────
// Fetches the file as a blob (with session cookie) and creates an objectURL.
// The real S3 URL is never exposed to the browser; objectURL is revoked on close.
function MaterialViewer({ material, onClose }: { material: Material; onClose: () => void }) {
  const { data: tokenData, isLoading: tokenLoading, error: tokenError } =
    trpc.materials.getViewToken.useQuery({ id: material.id });

  const [blobUrl, setBlobUrl] = useState<string | null>(null);
  const [blobLoading, setBlobLoading] = useState(false);
  const [blobError, setBlobError] = useState<string | null>(null);
  const blobRef = useRef<string | null>(null);

  useEffect(() => {
    if (!tokenData?.token) return;
    // Only fetch blob for PDF (other types use Google Docs Viewer)
    if (material.fileType !== "pdf") return;

    setBlobLoading(true);
    setBlobError(null);

    fetch(`/api/material/token-view?token=${tokenData.token}`, {
      credentials: "include",
    })
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.blob();
      })
      .then((blob) => {
        const url = URL.createObjectURL(blob);
        blobRef.current = url;
        setBlobUrl(url);
      })
      .catch((err) => {
        setBlobError(err.message ?? "Gagal memuat file");
      })
      .finally(() => setBlobLoading(false));

    return () => {
      // Revoke objectURL when component unmounts to free memory
      if (blobRef.current) {
        URL.revokeObjectURL(blobRef.current);
        blobRef.current = null;
      }
    };
  }, [tokenData?.token, material.fileType]);

  const isLoading = tokenLoading || blobLoading;

  if (isLoading) {
    return (
      <div className="flex flex-col h-full items-center justify-center gap-3">
        <div className="w-8 h-8 border-4 border-indigo-600 border-t-transparent rounded-full animate-spin" />
        <p className="text-gray-500 text-sm">Memuat materi...</p>
      </div>
    );
  }

  if (tokenError || blobError) {
    return (
      <div className="flex flex-col h-full items-center justify-center gap-3 p-8 text-center">
        <span className="text-4xl">⚠️</span>
        <p className="text-red-600 font-medium">Gagal memuat materi</p>
        <p className="text-gray-500 text-sm">Silakan coba lagi atau hubungi guru Anda.</p>
        <Button variant="outline" onClick={onClose}>Tutup</Button>
      </div>
    );
  }

  const tokenUrl = tokenData ? `/api/material/token-view?token=${tokenData.token}` : null;

  return (
    <div className="flex flex-col h-full">
      {/* Header */}
      <div className="flex items-center justify-between p-4 border-b bg-white">
        <div className="flex items-center gap-3 min-w-0">
          <span className="text-2xl">{fileTypeIcon(material.fileType)}</span>
          <div className="min-w-0">
            <h3 className="font-semibold text-gray-900 truncate">{material.title}</h3>
            <p className="text-sm text-gray-500">{material.subject} {material.gradeLevel ? `· ${material.gradeLevel}` : ""}</p>
          </div>
        </div>
        <div className="flex items-center gap-2 ml-4 shrink-0">
          <div className="flex items-center gap-1 text-xs text-amber-600 bg-amber-50 px-2 py-1 rounded-full border border-amber-200">
            <Lock className="w-3 h-3" />
            <span>Hanya baca</span>
          </div>
          <Button variant="ghost" size="icon" onClick={onClose}>
            <X className="w-5 h-5" />
          </Button>
        </div>
      </div>

      {/* Viewer */}
      <div
        className="flex-1 relative bg-gray-100 overflow-hidden"
        onContextMenu={(e) => e.preventDefault()}
      >
        {material.fileType === "pdf" && blobUrl ? (
          // PDF: display via blob objectURL — real URL never exposed
          <iframe
            src={`${blobUrl}#toolbar=0&navpanes=0&scrollbar=1&view=FitH`}
            className="w-full h-full border-0"
            title={material.title}
          />
        ) : material.fileType === "ppt" || material.fileType === "pptx" ? (
          <div className="flex flex-col items-center justify-center h-full gap-4 p-8 text-center">
            <span className="text-6xl">📊</span>
            <h4 className="text-lg font-semibold text-gray-700">{material.title}</h4>
            <p className="text-gray-500 text-sm max-w-sm">
              File presentasi ini dapat ditampilkan langsung di browser.
            </p>
            <Button
              onClick={() => {
                if (!tokenUrl) return;
                const fullUrl = `${window.location.origin}${tokenUrl}`;
                const viewerUrl = `https://docs.google.com/gview?url=${encodeURIComponent(fullUrl)}&embedded=true`;
                window.open(viewerUrl, "_blank", "noopener,noreferrer,width=900,height=700");
              }}
              className="bg-indigo-600 hover:bg-indigo-700 text-white"
            >
              <Eye className="w-4 h-4 mr-2" />
              Buka Tampilan Materi
            </Button>
          </div>
        ) : material.fileType === "doc" || material.fileType === "docx" ? (
          <div className="flex flex-col items-center justify-center h-full gap-4 p-8 text-center">
            <span className="text-6xl">📝</span>
            <h4 className="text-lg font-semibold text-gray-700">{material.title}</h4>
            <p className="text-gray-500 text-sm max-w-sm">
              Dokumen ini dapat ditampilkan langsung di browser.
            </p>
            <Button
              onClick={() => {
                if (!tokenUrl) return;
                const fullUrl = `${window.location.origin}${tokenUrl}`;
                const viewerUrl = `https://docs.google.com/gview?url=${encodeURIComponent(fullUrl)}&embedded=true`;
                window.open(viewerUrl, "_blank", "noopener,noreferrer,width=900,height=700");
              }}
              className="bg-indigo-600 hover:bg-indigo-700 text-white"
            >
              <Eye className="w-4 h-4 mr-2" />
              Buka Tampilan Materi
            </Button>
          </div>
        ) : (
          <div className="flex items-center justify-center h-full text-gray-400">
            Format file tidak didukung untuk tampilan langsung.
          </div>
        )}
      </div>
    </div>
  );
}

// ─── Main Page ────────────────────────────────────────────────────────────────
export default function Materi() {
  const { user, loading: authLoading } = useAuth();
  const [search, setSearch] = useState("");
  const [subjectFilter, setSubjectFilter] = useState("all");
  const [gradeLevelFilter, setGradeLevelFilter] = useState("all");
  const [selectedMaterial, setSelectedMaterial] = useState<Material | null>(null);

  const { data: materials = [], isLoading } = trpc.materials.getAll.useQuery(
    {},
    { enabled: !!user }
  );

  // Derive unique subjects and grade levels for filters
  const subjects = Array.from(new Set(materials.map((m) => m.subject).filter(Boolean)));
  const gradeLevels = Array.from(new Set(materials.map((m) => m.gradeLevel).filter(Boolean))) as string[];

  // Filter materials
  const filtered = materials.filter((m) => {
    const matchSearch =
      !search ||
      m.title.toLowerCase().includes(search.toLowerCase()) ||
      (m.description ?? "").toLowerCase().includes(search.toLowerCase()) ||
      m.subject.toLowerCase().includes(search.toLowerCase());
    const matchSubject = subjectFilter === "all" || m.subject === subjectFilter;
    const matchGrade = gradeLevelFilter === "all" || m.gradeLevel === gradeLevelFilter;
    return matchSearch && matchSubject && matchGrade;
  });

  // ─── Not logged in ──────────────────────────────────────────────────────────
  if (!authLoading && !user) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-indigo-50 via-white to-purple-50 flex flex-col">
        <nav className="sticky top-0 z-50 bg-white/80 backdrop-blur border-b border-gray-100 px-4 py-3">
          <div className="max-w-6xl mx-auto flex items-center justify-between">
            <Link href="/">
              <NavLogo size="sm" showText />
            </Link>
          </div>
        </nav>
        <div className="flex-1 flex items-center justify-center p-8">
          <div className="text-center max-w-md">
            <div className="text-6xl mb-4">📚</div>
            <h2 className="text-2xl font-bold text-gray-800 mb-2">Materi Pembelajaran</h2>
            <p className="text-gray-500 mb-6">
              Silakan login terlebih dahulu untuk mengakses materi pembelajaran yang telah disiapkan oleh guru.
            </p>
            <a href={getLoginUrl()}>
              <Button className="bg-indigo-600 hover:bg-indigo-700 text-white px-8">
                Login untuk Akses Materi
              </Button>
            </a>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-indigo-50 via-white to-purple-50 flex flex-col">
      {/* Navbar */}
      <nav className="sticky top-0 z-50 bg-white/90 backdrop-blur border-b border-gray-100 px-4 py-3">
        <div className="max-w-6xl mx-auto flex items-center justify-between gap-4">
          <Link href="/">
            <NavLogo size="sm" showText />
          </Link>
          <div className="flex items-center gap-2 text-sm font-medium">
            <Link href="/dashboard">
              <Button variant="ghost" size="sm" className="text-gray-600 hover:text-indigo-600">Dashboard</Button>
            </Link>
            <Link href="/learn">
              <Button variant="ghost" size="sm" className="text-gray-600 hover:text-indigo-600">Belajar</Button>
            </Link>
            <Link href="/videos">
              <Button variant="ghost" size="sm" className="text-gray-600 hover:text-indigo-600">Video</Button>
            </Link>
            <Link href="/materi">
              <Button variant="ghost" size="sm" className="text-indigo-600 font-semibold border-b-2 border-indigo-600 rounded-none">Materi</Button>
            </Link>
          </div>
        </div>
      </nav>

      {/* Page header */}
      <div className="bg-gradient-to-r from-indigo-600 to-purple-600 text-white py-10 px-4">
        <div className="max-w-6xl mx-auto">
          <div className="flex items-center gap-3 mb-2">
            <BookOpen className="w-8 h-8" />
            <h1 className="text-3xl font-bold">Materi Pembelajaran</h1>
          </div>
          <p className="text-indigo-100 text-sm">
            Materi yang telah disiapkan oleh guru dan manajer sekolah untuk mendukung proses belajarmu.
          </p>
        </div>
      </div>

      {/* Filters */}
      <div className="max-w-6xl mx-auto w-full px-4 py-6">
        <div className="flex flex-wrap gap-3 mb-6">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
            <Input
              placeholder="Cari materi..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="pl-9"
            />
          </div>
          {subjects.length > 0 && (
            <Select value={subjectFilter} onValueChange={setSubjectFilter}>
              <SelectTrigger className="w-[160px]">
                <SelectValue placeholder="Semua Mata Pelajaran" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Semua Mata Pelajaran</SelectItem>
                {subjects.map((s) => (
                  <SelectItem key={s} value={s}>{s}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
          {gradeLevels.length > 0 && (
            <Select value={gradeLevelFilter} onValueChange={setGradeLevelFilter}>
              <SelectTrigger className="w-[140px]">
                <SelectValue placeholder="Semua Kelas" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Semua Kelas</SelectItem>
                {gradeLevels.map((g) => (
                  <SelectItem key={g} value={g}>{g}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
        </div>

        {/* Content */}
        {isLoading || authLoading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {[1, 2, 3, 4, 5, 6].map((i) => (
              <div key={i} className="bg-white rounded-xl p-5 shadow-sm animate-pulse">
                <div className="h-4 bg-gray-200 rounded w-3/4 mb-3" />
                <div className="h-3 bg-gray-100 rounded w-1/2 mb-2" />
                <div className="h-3 bg-gray-100 rounded w-full" />
              </div>
            ))}
          </div>
        ) : filtered.length === 0 ? (
          <div className="text-center py-20">
            <div className="text-5xl mb-4">📭</div>
            <h3 className="text-lg font-semibold text-gray-700 mb-2">
              {materials.length === 0 ? "Belum ada materi tersedia" : "Tidak ada materi yang cocok"}
            </h3>
            <p className="text-gray-400 text-sm">
              {materials.length === 0
                ? "Guru belum mengunggah materi pembelajaran. Silakan cek kembali nanti."
                : "Coba ubah filter atau kata kunci pencarian."}
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {filtered.map((m) => (
              <button
                key={m.id}
                onClick={() => setSelectedMaterial(m as Material)}
                className="bg-white rounded-xl p-5 shadow-sm hover:shadow-md border border-gray-100 hover:border-indigo-200 transition-all text-left group"
              >
                <div className="flex items-start gap-3 mb-3">
                  <span className="text-3xl">{fileTypeIcon(m.fileType)}</span>
                  <div className="flex-1 min-w-0">
                    <h3 className="font-semibold text-gray-900 group-hover:text-indigo-700 transition-colors line-clamp-2 leading-snug">
                      {m.title}
                    </h3>
                  </div>
                </div>
                {m.description && (
                  <p className="text-sm text-gray-500 line-clamp-2 mb-3">{m.description}</p>
                )}
                <div className="flex flex-wrap gap-2 items-center">
                  <Badge variant="secondary" className="text-xs">{m.subject}</Badge>
                  {m.gradeLevel && (
                    <Badge variant="outline" className="text-xs">{m.gradeLevel}</Badge>
                  )}
                  <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${fileTypeColor(m.fileType)}`}>
                    {m.fileType.toUpperCase()}
                  </span>
                  {m.fileSize && (
                    <span className="text-xs text-gray-400 ml-auto">{formatFileSize(m.fileSize)}</span>
                  )}
                </div>
                <div className="mt-3 flex items-center gap-1 text-xs text-indigo-500 font-medium">
                  <Eye className="w-3 h-3" />
                  <span>Buka & Baca</span>
                </div>
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Material Viewer Dialog */}
      <Dialog open={!!selectedMaterial} onOpenChange={(open) => !open && setSelectedMaterial(null)}>
        <DialogContent
          className="max-w-5xl w-full h-[90vh] p-0 flex flex-col overflow-hidden"
          // Prevent default close on outside click to avoid accidental close while reading
          onPointerDownOutside={(e) => e.preventDefault()}
        >
          <DialogHeader className="sr-only">
            <DialogTitle>{selectedMaterial?.title ?? "Materi"}</DialogTitle>
          </DialogHeader>
          {selectedMaterial && (
            <MaterialViewer
              material={selectedMaterial}
              onClose={() => setSelectedMaterial(null)}
            />
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
