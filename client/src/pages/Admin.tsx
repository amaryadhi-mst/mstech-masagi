import { useState } from "react";
import { useAuth } from "@/_core/hooks/useAuth";
import { trpc } from "@/lib/trpc";
import { Link } from "wouter";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Loader2, Users, School, Video, Plus, Trash2, CheckCircle, XCircle, Shield } from "lucide-react";
import { toast } from "sonner";

type AdminTab = "users" | "schools" | "videos";

export default function Admin() {
  const { user, isAuthenticated, loading } = useAuth();
  const { data: stats } = trpc.userStats.get.useQuery(undefined, { enabled: isAuthenticated });
  const [tab, setTab] = useState<AdminTab>("users");

  if (loading) return <div className="min-h-screen flex items-center justify-center"><Loader2 className="h-8 w-8 animate-spin text-indigo-600" /></div>;
  if (!isAuthenticated || stats?.role !== "admin") {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center gap-4">
        <div className="text-5xl">🚫</div>
        <h2 className="font-game text-2xl text-gray-700">Akses Ditolak</h2>
        <p className="font-body text-gray-500">Halaman ini hanya untuk admin.</p>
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
            <Shield className="h-4 w-4 text-red-500" />
            <span className="font-body text-sm text-red-600 font-semibold">Admin Panel</span>
            <Link href="/dashboard"><Button variant="ghost" size="sm" className="font-body">Dashboard</Button></Link>
          </div>
        </div>
      </nav>

      <div className="container py-6">
        <h1 className="font-game text-3xl text-gray-800 mb-6">Panel Admin</h1>

        {/* Tabs */}
        <div className="flex gap-2 mb-6">
          {([
            { key: "users", label: "👥 Pengguna", icon: Users },
            { key: "schools", label: "🏫 Sekolah", icon: School },
            { key: "videos", label: "🎥 Video", icon: Video },
          ] as const).map(t => (
            <button
              key={t.key}
              onClick={() => setTab(t.key)}
              className={`px-4 py-2 rounded-xl font-body text-sm font-semibold transition-all ${
                tab === t.key ? "bg-indigo-600 text-white" : "bg-white border border-gray-200 text-gray-600 hover:bg-indigo-50"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {tab === "users" && <UsersTab />}
        {tab === "schools" && <SchoolsTab />}
        {tab === "videos" && <VideosTab />}
      </div>
    </div>
  );
}

function UsersTab() {
  const { data: users, isLoading, refetch } = trpc.admin.getUsers.useQuery();
  const updateRole = trpc.admin.updateUserRole.useMutation({ onSuccess: () => { refetch(); toast.success("Role berhasil diubah"); } });
  const verifyUser = trpc.admin.verifyUser.useMutation({ onSuccess: () => { refetch(); toast.success("Status verifikasi diperbarui"); } });

  if (isLoading) return <div className="flex justify-center py-8"><Loader2 className="h-6 w-6 animate-spin text-indigo-500" /></div>;

  return (
    <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
      <div className="p-4 border-b border-gray-100">
        <h2 className="font-game text-lg text-gray-800">Daftar Pengguna ({users?.length || 0})</h2>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full">
          <thead className="bg-gray-50">
            <tr>
              <th className="text-left p-3 font-body text-xs text-gray-500 uppercase">Nama</th>
              <th className="text-left p-3 font-body text-xs text-gray-500 uppercase">Email</th>
              <th className="text-left p-3 font-body text-xs text-gray-500 uppercase">Role</th>
              <th className="text-left p-3 font-body text-xs text-gray-500 uppercase">Poin</th>
              <th className="text-left p-3 font-body text-xs text-gray-500 uppercase">Verifikasi</th>
              <th className="text-left p-3 font-body text-xs text-gray-500 uppercase">Aksi</th>
            </tr>
          </thead>
          <tbody>
            {users?.map(u => (
              <tr key={u.id} className="border-t border-gray-50 hover:bg-gray-50">
                <td className="p-3 font-body text-sm text-gray-800">{u.name || "-"}</td>
                <td className="p-3 font-body text-xs text-gray-500">{u.email || "-"}</td>
                <td className="p-3">
                  <select
                    value={u.role}
                    onChange={e => updateRole.mutate({ userId: u.id, role: e.target.value as any })}
                    className="font-body text-xs border border-gray-200 rounded-lg px-2 py-1"
                  >
                    <option value="user">User</option>
                    <option value="admin">Admin</option>
                    <option value="teacher">Guru</option>
                    <option value="school_manager">Manajer Sekolah</option>
                  </select>
                </td>
                <td className="p-3 font-body text-sm text-yellow-600">⭐ {u.totalPoints || 0}</td>
                <td className="p-3">
                  <span className={`font-body text-xs px-2 py-0.5 rounded-full ${
                    u.verificationStatus === "verified" ? "bg-green-100 text-green-700" :
                    u.verificationStatus === "rejected" ? "bg-red-100 text-red-700" :
                    "bg-yellow-100 text-yellow-700"
                  }`}>
                    {u.verificationStatus === "verified" ? "✓ Terverifikasi" : u.verificationStatus === "rejected" ? "✗ Ditolak" : "⏳ Pending"}
                  </span>
                </td>
                <td className="p-3 flex gap-1">
                  {u.verificationStatus !== "verified" && (
                    <button onClick={() => verifyUser.mutate({ userId: u.id, status: "verified" })} className="text-green-600 hover:text-green-800" title="Verifikasi">
                      <CheckCircle className="h-4 w-4" />
                    </button>
                  )}
                  {u.verificationStatus !== "rejected" && (
                    <button onClick={() => verifyUser.mutate({ userId: u.id, status: "rejected" })} className="text-red-500 hover:text-red-700" title="Tolak">
                      <XCircle className="h-4 w-4" />
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function SchoolsTab() {
  const { data: schools, isLoading, refetch } = trpc.admin.getSchools.useQuery();
  const addSchool = trpc.admin.addSchool.useMutation({ onSuccess: () => { refetch(); setForm({ name: "", city: "", province: "" }); toast.success("Sekolah berhasil ditambahkan"); } });
  const deleteSchool = trpc.admin.deleteSchool.useMutation({ onSuccess: () => { refetch(); toast.success("Sekolah dihapus"); } });
  const [form, setForm] = useState({ name: "", city: "", province: "" });

  return (
    <div className="space-y-4">
      {/* Add form */}
      <div className="bg-white rounded-2xl border border-gray-100 p-4">
        <h3 className="font-game text-base text-gray-800 mb-3">Tambah Sekolah</h3>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <Input placeholder="Nama Sekolah *" value={form.name} onChange={e => setForm(f => ({ ...f, name: e.target.value }))} className="font-body" />
          <Input placeholder="Kota" value={form.city} onChange={e => setForm(f => ({ ...f, city: e.target.value }))} className="font-body" />
          <Input placeholder="Provinsi" value={form.province} onChange={e => setForm(f => ({ ...f, province: e.target.value }))} className="font-body" />
        </div>
        <Button onClick={() => form.name && addSchool.mutate(form)} disabled={!form.name || addSchool.isPending} className="mt-3 font-body bg-indigo-600 hover:bg-indigo-700">
          <Plus className="mr-2 h-4 w-4" /> Tambah Sekolah
        </Button>
      </div>

      {/* List */}
      <div className="bg-white rounded-2xl border border-gray-100 overflow-hidden">
        <div className="p-4 border-b border-gray-100">
          <h2 className="font-game text-lg text-gray-800">Daftar Sekolah ({schools?.length || 0})</h2>
        </div>
        {isLoading ? <div className="flex justify-center py-8"><Loader2 className="h-6 w-6 animate-spin text-indigo-500" /></div> : (
          <div className="divide-y divide-gray-50">
            {schools?.map(s => (
              <div key={s.id} className="p-4 flex items-center justify-between">
                <div>
                  <div className="font-body text-sm font-semibold text-gray-800">{s.name}</div>
                  <div className="font-body text-xs text-gray-500">{[s.city, s.province].filter(Boolean).join(", ")}</div>
                </div>
                <button onClick={() => deleteSchool.mutate({ id: s.id })} className="text-red-400 hover:text-red-600">
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function VideosTab() {
  const { data: videos, isLoading, refetch } = trpc.videos.list.useQuery({});
  const addVideo = trpc.videos.add.useMutation({ onSuccess: () => { refetch(); setForm({ title: "", youtubeUrl: "", category: "Metode Jari", description: "" }); toast.success("Video berhasil ditambahkan"); } });
  const deleteVideo = trpc.videos.delete.useMutation({ onSuccess: () => { refetch(); toast.success("Video dihapus"); } });
  const [form, setForm] = useState({ title: "", youtubeUrl: "", category: "Metode Jari", description: "" });

  return (
    <div className="space-y-4">
      <div className="bg-white rounded-2xl border border-gray-100 p-4">
        <h3 className="font-game text-base text-gray-800 mb-3">Tambah Video</h3>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <Input placeholder="Judul Video *" value={form.title} onChange={e => setForm(f => ({ ...f, title: e.target.value }))} className="font-body" />
          <Input placeholder="URL YouTube *" value={form.youtubeUrl} onChange={e => setForm(f => ({ ...f, youtubeUrl: e.target.value }))} className="font-body" />
          <Input placeholder="Deskripsi" value={form.description} onChange={e => setForm(f => ({ ...f, description: e.target.value }))} className="font-body" />
          <select value={form.category} onChange={e => setForm(f => ({ ...f, category: e.target.value }))} className="font-body border border-gray-200 rounded-lg px-3 py-2 text-sm">
            {["Metode Jari", "Penjumlahan", "Pengurangan", "Perkalian", "Pembagian", "Soal Cerita"].map(c => <option key={c}>{c}</option>)}
          </select>
        </div>
        <Button onClick={() => form.title && form.youtubeUrl && addVideo.mutate(form)} disabled={!form.title || !form.youtubeUrl || addVideo.isPending} className="mt-3 font-body bg-indigo-600 hover:bg-indigo-700">
          <Plus className="mr-2 h-4 w-4" /> Tambah Video
        </Button>
      </div>

      <div className="bg-white rounded-2xl border border-gray-100 overflow-hidden">
        <div className="p-4 border-b border-gray-100">
          <h2 className="font-game text-lg text-gray-800">Daftar Video ({videos?.length || 0})</h2>
        </div>
        {isLoading ? <div className="flex justify-center py-8"><Loader2 className="h-6 w-6 animate-spin text-indigo-500" /></div> : (
          <div className="divide-y divide-gray-50">
            {videos?.map(v => (
              <div key={v.id} className="p-4 flex items-center justify-between">
                <div>
                  <div className="font-body text-sm font-semibold text-gray-800">{v.title}</div>
                  <div className="font-body text-xs text-gray-500">{v.category} • {v.youtubeUrl.substring(0, 40)}...</div>
                </div>
                <button onClick={() => deleteVideo.mutate({ id: v.id })} className="text-red-400 hover:text-red-600">
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
