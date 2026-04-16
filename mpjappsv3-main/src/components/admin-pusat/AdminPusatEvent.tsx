import { useState } from "react";
import AdminPusatMasterEvent from "@/components/admin-pusat/AdminPusatMasterEvent";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Calendar, Plus, MapPin, FileText, XCircle, Users } from "lucide-react";
import { format } from "date-fns";
import { id as idLocale } from "date-fns/locale";

import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useAuth } from "@/contexts/AuthContext";
import { useToast } from "@/hooks/use-toast";
import { apiRequest } from "@/lib/api-client";

// Types
interface Narasumber {
  nama: string;
  kelas: string; // kelas yang diampu (Sistem Kelas) ATAU bidang keahlian (Non-Kelas)
}

// ── Stored format inside narasumber column (Sistem Kelas)
// { kelasList: string[], speakers: Narasumber[] }
// ── Stored format (Non-Kelas)
// Narasumber[] as flat array

interface EventDetail {
  id: string;
  name: string;
  description?: string;
  category: string;
  date: string;
  location?: string;
  locationLink?: string;
  narasumber?: string;
  status: string;
  isOpenForPublic: boolean;
  isPaid: boolean;
  priceNiam: number;
  pricePublic: number;
  rekeningUtama?: string;
  paymentMethod?: string;   // "manual" | "gateway"
  gatewayProvider?: string; // "midtrans"
  gatewayConfig?: Record<string, unknown>; // { serverKey, clientKey, isSandbox }
  posterUrl?: string;
  gdriveLpj?: string;
  committees?: Record<string, unknown>[];
  vouchers?: Record<string, unknown>[];
  participants?: Record<string, unknown>[];
}

// ── Helpers: parse & serialize
const parseSistemKelasData = (raw?: string): { kelasList: string[]; speakers: Narasumber[] } => {
  if (!raw) return { kelasList: [], speakers: [{ nama: "", kelas: "" }] };
  try {
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed) && parsed.kelasList) {
      return {
        kelasList: parsed.kelasList || [],
        speakers: parsed.speakers?.length ? parsed.speakers : [{ nama: "", kelas: "" }],
      };
    }
    // Flat array → migrasi dari format lama
    if (Array.isArray(parsed) && parsed.length > 0) {
      return { kelasList: [], speakers: parsed.map((p: Record<string, unknown>) => ({ nama: String(p.nama || ""), kelas: String(p.bidang || p.kelas || "") })) };
    }
  } catch {
    // plain text comma
    const items = raw.split(",").map(n => ({ nama: n.trim(), kelas: "" })).filter(n => n.nama);
    if (items.length) return { kelasList: [], speakers: items };
  }
  return { kelasList: [], speakers: [{ nama: "", kelas: "" }] };
};

const serializeNarasumber = (category: string, kelasList: string[], speakers: Narasumber[]): string => {
  const cleanSpeakers = speakers.filter(n => n.nama.trim());
  if (category === "Sistem Kelas") {
    return JSON.stringify({ kelasList, speakers: cleanSpeakers });
  }
  // Non-Kelas: flat array dengan key 'bidang'
  return cleanSpeakers.length > 0
    ? JSON.stringify(cleanSpeakers.map(s => ({ nama: s.nama, bidang: s.kelas })))
    : "";
};

const BIDANG_OPTIONS = [
  "Agama & Dakwah", "Teknologi & IT", "Pendidikan", "Kesehatan", "Ekonomi & Bisnis",
  "Hukum & Politik", "Seni & Budaya", "Lingkungan Hidup", "Kepemudaan", "Media & Jurnalistik",
  "Psikologi", "Sosial & Kemasyarakatan", "Lainnya",
];

const AdminPusatEvent = () => {
  const { toast } = useToast();
  const { profile } = useAuth();
  const isPusat = profile?.role === "admin_pusat";
  const queryClient = useQueryClient();

  const [selectedEventId, setSelectedEventId] = useState<string | null>(null);
  const [isManageOpen, setIsManageOpen] = useState(false);
  const [activeTab, setActiveTab] = useState("info");

  // Narasumber list
  const [narasumberList, setNarasumberList] = useState<Narasumber[]>([{ nama: "", kelas: "" }]);

  // Daftar kelas (hanya aktif saat category = "Sistem Kelas")
  const [kelasList, setKelasList] = useState<string[]>([]);
  const [newKelasInput, setNewKelasInput] = useState("");

  // Form state
  const [formData, setFormData] = useState({
    name: "", description: "", date: "", location: "",
    category: "Non-Kelas", isOpenForPublic: true, isPaid: false,
    priceNiam: 0, pricePublic: 0, rekeningUtama: "", status: "DRAFT", locationLink: "",
    // Payment method
    paymentMethod: "manual" as "manual" | "gateway",
    gatewayProvider: "midtrans",
    gatewayServerKey: "",
    gatewayClientKey: "",
    gatewaySandbox: true,
  });

  // ── Queries ──
  const { data: events, isLoading } = useQuery({
    queryKey: ["events"],
    queryFn: () => apiRequest<EventDetail[]>("/api/events"),
  });

  const { data: activeEvent, refetch: refetchActiveEvent } = useQuery({
    queryKey: ["events", selectedEventId],
    queryFn: () => selectedEventId ? apiRequest<EventDetail>(`/api/events/${selectedEventId}`) : null,
    enabled: !!selectedEventId,
  });

  // ── Mutations ──
  const buildPayload = (extra?: Record<string, unknown>) => ({
    ...formData,
    narasumber: serializeNarasumber(formData.category, kelasList, narasumberList),
    // strip gateway keys from flat form, serialize into gatewayConfig JSON
    gatewayServerKey: undefined,
    gatewayClientKey: undefined,
    gatewaySandbox: undefined,
    gatewayConfig: formData.paymentMethod === "gateway"
      ? { serverKey: formData.gatewayServerKey, clientKey: formData.gatewayClientKey, isSandbox: formData.gatewaySandbox }
      : null,
    gatewayProvider: formData.paymentMethod === "gateway" ? formData.gatewayProvider : null,
    ...extra,
  });

  const saveEventMutation = useMutation({
    mutationFn: (payload: Record<string, unknown>) =>
      selectedEventId
        ? apiRequest(`/api/events/${selectedEventId}`, { method: "PUT", body: JSON.stringify(payload) })
        : apiRequest("/api/events", { method: "POST", body: JSON.stringify(payload) }),
    onSuccess: (data: Record<string, unknown>) => {
      queryClient.invalidateQueries({ queryKey: ["events"] });
      toast({ title: "Berhasil", description: "Data Event berhasil disimpan!" });
      if (!selectedEventId && data?.id) {
        setSelectedEventId(data.id as string);
        setActiveTab("sdm");
      }
    },
    onError: () => toast({ title: "Gagal", description: "Terjadi kesalahan", variant: "destructive" }),
  });

  const assignCommitteeMutation = useMutation({
    mutationFn: (userId: string) =>
      apiRequest(`/api/events/${selectedEventId}/committee`, { method: "POST", body: JSON.stringify({ userId }) }),
    onSuccess: () => {
      refetchActiveEvent();
      toast({ title: "Berhasil", description: "Panitia di-assign" });
    },
  });

  const approveEventMutation = useMutation({
    mutationFn: (action: "approve" | "reject" | "ajukan") =>
      apiRequest(`/api/events/${selectedEventId}/${action}`, { method: "POST" }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["events"] });
      refetchActiveEvent();
      toast({ title: "Status Diperbarui", description: "Status event berhasil diubah." });
    },
    onError: (err: Error) =>
      toast({ title: "Akses Ditolak", description: err.message, variant: "destructive" }),
  });

  const approvePaymentMutation = useMutation({
    mutationFn: (participantId: string) =>
      apiRequest(`/api/events/participant/${participantId}/approve`, { method: "POST" }),
    onSuccess: () => {
      refetchActiveEvent();
      toast({ title: "Pembayaran Disetujui", description: "Transaksi berhasil divalidasi." });
    },
  });

  // ── Handlers ──
  const handleOpenManager = (event?: EventDetail) => {
    if (event) {
      setSelectedEventId(event.id);
      const cat = event.category || "Non-Kelas";
      setFormData({
        name: event.name, description: event.description || "",
        date: event.date.slice(0, 16), location: event.location || "",
        category: cat,
        isOpenForPublic: event.isOpenForPublic, isPaid: event.isPaid,
        priceNiam: event.priceNiam || 0, pricePublic: event.pricePublic || 0,
        rekeningUtama: event.rekeningUtama || "", status: event.status,
        locationLink: event.locationLink || "",
        // Payment method
        paymentMethod: (event.paymentMethod as "manual" | "gateway") || "manual",
        gatewayProvider: event.gatewayProvider || "midtrans",
        gatewayServerKey: (event.gatewayConfig?.serverKey as string) || "",
        gatewayClientKey: (event.gatewayConfig?.clientKey as string) || "",
        gatewaySandbox: (event.gatewayConfig?.isSandbox as boolean) ?? true,
      });
      if (cat === "Sistem Kelas") {
        const parsed = parseSistemKelasData(event.narasumber);
        setKelasList(parsed.kelasList);
        setNarasumberList(parsed.speakers);
      } else {
        const parsed = parseSistemKelasData(event.narasumber);
        setKelasList([]);
        setNarasumberList(parsed.speakers.length ? parsed.speakers : [{ nama: "", kelas: "" }]);
      }
    } else {
      setSelectedEventId(null);
      setFormData({
        name: "", description: "", date: "", location: "",
        category: "Non-Kelas", isOpenForPublic: true, isPaid: false,
        priceNiam: 0, pricePublic: 0, rekeningUtama: "", status: "DRAFT", locationLink: "",
        paymentMethod: "manual",
        gatewayProvider: "midtrans",
        gatewayServerKey: "",
        gatewayClientKey: "",
        gatewaySandbox: true,
      });
      setNarasumberList([{ nama: "", kelas: "" }]);
      setKelasList([]);
    }
    setNewKelasInput("");
    setActiveTab("info");
    setIsManageOpen(true);
  };

  const handleSaveInfo = (e: React.FormEvent) => {
    e.preventDefault();
    saveEventMutation.mutate(buildPayload());
  };

  const handleNarasumberChange = (index: number, field: keyof Narasumber, value: string) =>
    setNarasumberList(prev => prev.map((item, i) => (i === index ? { ...item, [field]: value } : item)));

  const handleAddNarasumber = () =>
    setNarasumberList(prev => [...prev, { nama: "", kelas: "" }]);

  const handleAddKelas = () => {
    const trimmed = newKelasInput.trim();
    if (trimmed && !kelasList.includes(trimmed)) {
      setKelasList(prev => [...prev, trimmed]);
      setNewKelasInput("");
    }
  };

  const handleRemoveKelas = (index: number) => {
    const removed = kelasList[index];
    setKelasList(prev => prev.filter((_, i) => i !== index));
    // Reset narasumber yang pakai kelas ini
    setNarasumberList(prev =>
      prev.map(n => (n.kelas === removed ? { ...n, kelas: "" } : n))
    );
  };

  const isSistemKelas = formData.category === "Sistem Kelas";

  // ── Page-level view: master (listing) | kelola (form management) ──
  const [mainView, setMainView] = useState<"master" | "kelola">("master");

  const handleRemoveNarasumber = (index: number) =>
    setNarasumberList(prev =>
      prev.length > 1 ? prev.filter((_, i) => i !== index) : [{ nama: "", kelas: "" }]
    );

  // ── Render ──
  return (
    <div className="space-y-0">

      {/* ── Page-Level Tab Switcher ── */}
      <div className="flex gap-0 border-b mb-6">
        {([
          { key: "master", label: "📋 Master Event",  desc: "Daftar & status semua event" },
          { key: "kelola", label: "⚙️ Kelola Event",  desc: "Buat & edit detail event" },
        ] as const).map(tab => (
          <button
            key={tab.key}
            onClick={() => setMainView(tab.key)}
            className={`px-5 py-3 text-sm font-medium border-b-2 transition-all -mb-px ${
              mainView === tab.key
                ? "border-emerald-600 text-emerald-700 bg-emerald-50/50"
                : "border-transparent text-slate-500 hover:text-slate-700 hover:border-slate-300"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* ── Tab: Master Event ── */}
      {mainView === "master" && <AdminPusatMasterEvent />}

      {/* ── Tab: Kelola Event ── */}
      {mainView === "kelola" && (
      <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Manajemen Full-Scale Event</h1>
          <p className="text-slate-500 mt-1">Mengelola Master Acara, Tiketing (Harga Anggota/Publik), &amp; Keuangan</p>
        </div>
        <Button className="bg-[#166534] hover:bg-[#14532d]" onClick={() => handleOpenManager()}>
          <Plus className="h-4 w-4 mr-2" /> Setelan Event Baru
        </Button>
      </div>

      {/* Event Manager Dialog */}
      <Dialog open={isManageOpen} onOpenChange={setIsManageOpen}>
        <DialogContent className="max-w-5xl h-[90vh] flex flex-col p-0">
          <DialogHeader className="p-6 pb-2 border-b">
            <DialogTitle className="text-2xl">
              {selectedEventId ? "Manajemen Event & Tiketing" : "Buat Event Baru"}
            </DialogTitle>
            <DialogDescription>
              {selectedEventId
                ? "Silakan atur Detail Acara, Tiket, dan Validasi Keuangan."
                : "Atur konfigurasi pendaftaran terlebih dahulu."}
            </DialogDescription>
            {selectedEventId && (
              <div className="mt-3 p-3 bg-blue-50 border border-blue-200 rounded flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <span className="text-sm font-medium text-blue-800">Link Publik Pendaftaran:</span>
                <div className="flex gap-2 w-full sm:w-auto">
                  <Input
                    readOnly
                    value={`${window.location.origin}/pendaftaran?event=${selectedEventId}`}
                    className="bg-white max-w-full sm:w-[350px] text-xs h-8"
                  />
                  <Button
                    size="sm"
                    onClick={() => {
                      navigator.clipboard.writeText(`${window.location.origin}/pendaftaran?event=${selectedEventId}`);
                      toast({ description: "Link disalin!" });
                    }}
                  >
                    Copy
                  </Button>
                </div>
              </div>
            )}
          </DialogHeader>

          <div className="flex-1 overflow-y-auto p-6 pt-2">
            <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
              <TabsList className="grid grid-cols-6 mb-6 h-auto p-1 bg-slate-100 rounded-lg">
                <TabsTrigger value="info">1. Info &amp; Acara</TabsTrigger>
                <TabsTrigger value="sdm" disabled={!selectedEventId}>2. SDM</TabsTrigger>
                <TabsTrigger value="peserta" disabled={!selectedEventId}>3. Peserta</TabsTrigger>
                <TabsTrigger value="pembayaran" disabled={!selectedEventId}>4. Keuangan</TabsTrigger>
                <TabsTrigger value="absensi" disabled={!selectedEventId}>5. Absensi</TabsTrigger>
                <TabsTrigger value="status" disabled={!selectedEventId}>6. Status</TabsTrigger>
              </TabsList>

              {/* ══════════════════════════════════════════════
                  TAB 1 — Info & Acara (GABUNGAN)
              ══════════════════════════════════════════════ */}
              <TabsContent value="info" className="space-y-0">
                <form onSubmit={handleSaveInfo} className="space-y-5">

                  {/* A: Informasi Dasar */}
                  <div className="rounded-lg border p-4 space-y-4">
                    <h3 className="font-semibold text-slate-700 border-b pb-2">📋 Informasi Dasar Event</h3>
                    <div className="grid grid-cols-12 gap-4">
                      <div className="col-span-12 space-y-2">
                        <Label>Nama Event</Label>
                        <Input
                          value={formData.name}
                          onChange={e => setFormData({ ...formData, name: e.target.value })}
                          required
                          placeholder="Contoh: Rapat Akbar Nasional"
                        />
                      </div>
                      <div className="col-span-12 md:col-span-6 space-y-2">
                        <Label>Kategori Sistem</Label>
                        <select
                          className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                          value={formData.category}
                          onChange={e => {
                            const newCat = e.target.value;
                            setFormData({ ...formData, category: newCat });
                            // Saat ganti ke Non-Kelas, bersihkan kelasList & reset kelas narasumber
                            if (newCat !== "Sistem Kelas") {
                              setKelasList([]);
                              setNarasumberList(prev => prev.map(n => ({ ...n, kelas: "" })));
                            }
                          }}
                        >
                          <option value="Non-Kelas">Umum (Non-Kelas)</option>
                          <option value="Sistem Kelas">Sistem Kelas</option>
                        </select>
                      </div>
                      <div className="col-span-12 md:col-span-6 space-y-2">
                        <Label>Tanggal &amp; Waktu</Label>
                        <Input
                          type="datetime-local"
                          value={formData.date}
                          onChange={e => setFormData({ ...formData, date: e.target.value })}
                          required
                        />
                      </div>
                      <div className="col-span-12 space-y-2">
                        <Label>Deskripsi Singkat</Label>
                        <Textarea
                          value={formData.description}
                          onChange={e => setFormData({ ...formData, description: e.target.value })}
                          placeholder="Jelaskan tujuan dan agenda acara secara singkat..."
                        />
                      </div>
                    </div>
                  </div>

                  {/* B.5: Daftar Kelas — hanya tampil saat Sistem Kelas */}
                  {isSistemKelas && (
                    <div className="rounded-lg border border-indigo-200 bg-indigo-50 p-4 space-y-4">
                      <div className="flex items-center justify-between border-b border-indigo-200 pb-2">
                        <h3 className="font-semibold text-indigo-800">🏫 Daftar Kelas</h3>
                        <span className="text-xs text-indigo-500">Tambahkan kelas yang tersedia di event ini</span>
                      </div>
                      {/* Input tambah kelas */}
                      <div className="flex gap-2">
                        <Input
                          value={newKelasInput}
                          onChange={e => setNewKelasInput(e.target.value)}
                          onKeyDown={e => { if (e.key === "Enter") { e.preventDefault(); handleAddKelas(); } }}
                          placeholder="Nama kelas, cth: Kelas Dasar / Kelas A / Kelas Lanjutan..."
                          className="bg-white"
                        />
                        <Button type="button" onClick={handleAddKelas} disabled={!newKelasInput.trim()}>
                          <Plus className="h-4 w-4 mr-1" /> Tambah
                        </Button>
                      </div>
                      {/* List kelas */}
                      {kelasList.length > 0 ? (
                        <div className="flex flex-wrap gap-2">
                          {kelasList.map((kelas, i) => (
                            <div
                              key={i}
                              className="flex items-center gap-1 bg-white border border-indigo-300 text-indigo-700 rounded-full px-3 py-1 text-sm font-medium"
                            >
                              {kelas}
                              <button
                                type="button"
                                onClick={() => handleRemoveKelas(i)}
                                className="ml-1 text-indigo-400 hover:text-red-500 transition-colors"
                              >
                                <XCircle className="h-4 w-4" />
                              </button>
                            </div>
                          ))}
                        </div>
                      ) : (
                        <p className="text-xs text-indigo-400 italic">Belum ada kelas. Tambahkan kelas terlebih dahulu.</p>
                      )}
                    </div>
                  )}

                  {/* C: Lokasi & Venue */}
                  <div className="rounded-lg border p-4 space-y-4">
                    <h3 className="font-semibold text-slate-700 border-b pb-2">📍 Lokasi &amp; Venue</h3>
                    <div className="grid grid-cols-2 gap-4">
                      <div className="space-y-2 col-span-2 md:col-span-1">
                        <Label>Lokasi Pelaksanaan (Teks)</Label>
                        <Input
                          value={formData.location}
                          onChange={e => setFormData({ ...formData, location: e.target.value })}
                          placeholder="Jakarta / Online / Nama Gedung"
                        />
                      </div>
                      <div className="space-y-2 col-span-2 md:col-span-1">
                        <Label>Tautan Platform (G-Maps / Zoom / Meet)</Label>
                        <Input
                          value={formData.locationLink}
                          onChange={e => setFormData({ ...formData, locationLink: e.target.value })}
                          placeholder="https://maps.app.goo.gl/..."
                        />
                      </div>
                    </div>
                  </div>

                  {/* D: Narasumber */}
                  <div className="rounded-lg border p-4 space-y-4">
                    <div className="flex items-center justify-between border-b pb-2">
                      <h3 className="font-semibold text-slate-700">🎤 Narasumber / Pembicara</h3>
                      <Button type="button" size="sm" variant="outline" onClick={handleAddNarasumber}>
                        <Plus className="h-3 w-3 mr-1" /> Tambah Narasumber
                      </Button>
                    </div>
                    {isSistemKelas && kelasList.length === 0 && (
                      <p className="text-xs text-amber-600 bg-amber-50 border border-amber-200 rounded p-2">
                        ⚠️ Tambahkan daftar kelas terlebih dahulu agar narasumber bisa di-assign ke kelas.
                      </p>
                    )}
                    <div className="space-y-3">
                      {narasumberList.map((ns, index) => (
                        <div
                          key={index}
                          className="grid grid-cols-12 gap-3 items-end p-3 bg-slate-50 rounded-lg border"
                        >
                          {/* Nama */}
                          <div className="col-span-12 md:col-span-4 space-y-1">
                            <Label className="text-xs text-slate-500">Nama Narasumber {index + 1}</Label>
                            <Input
                              value={ns.nama}
                              onChange={e => handleNarasumberChange(index, "nama", e.target.value)}
                              placeholder="cth. Dr. Ahmad Fauzi, M.Pd"
                            />
                          </div>

                          {/* Kolom kedua: Kelas (Sistem Kelas) ATAU Bidang (Non-Kelas) */}
                          <div className="col-span-12 md:col-span-7 space-y-1">
                            {isSistemKelas ? (
                              <>
                                <Label className="text-xs text-indigo-600 font-semibold">Kelas yang Diampu</Label>
                                <select
                                  className="flex h-10 w-full rounded-md border border-indigo-300 bg-white px-3 py-2 text-sm"
                                  value={ns.kelas}
                                  onChange={e => handleNarasumberChange(index, "kelas", e.target.value)}
                                >
                                  <option value="">-- Pilih Kelas --</option>
                                  {kelasList.map(k => (
                                    <option key={k} value={k}>{k}</option>
                                  ))}
                                </select>
                              </>
                            ) : (
                              <>
                                <Label className="text-xs text-slate-500">Bidang Keahlian</Label>
                                <div className="flex gap-2">
                                  <select
                                    className="flex h-10 w-48 shrink-0 rounded-md border border-input bg-background px-3 py-2 text-sm"
                                    value={BIDANG_OPTIONS.includes(ns.kelas) ? ns.kelas : (ns.kelas ? "Lainnya" : "")}
                                    onChange={e => {
                                      if (e.target.value === "Lainnya") {
                                        handleNarasumberChange(index, "kelas", "");
                                      } else {
                                        handleNarasumberChange(index, "kelas", e.target.value);
                                      }
                                    }}
                                  >
                                    <option value="">-- Pilih Bidang --</option>
                                    {BIDANG_OPTIONS.map(b => (
                                      <option key={b} value={b}>{b}</option>
                                    ))}
                                  </select>
                                  {(!BIDANG_OPTIONS.includes(ns.kelas) || ns.kelas === "") && (
                                    <Input
                                      value={ns.kelas}
                                      onChange={e => handleNarasumberChange(index, "kelas", e.target.value)}
                                      placeholder="Tulis bidang lainnya..."
                                      className="flex-1"
                                    />
                                  )}
                                </div>
                              </>
                            )}
                          </div>

                          {/* Remove */}
                          <div className="col-span-12 md:col-span-1 flex justify-end md:justify-center">
                            <Button
                              type="button"
                              size="icon"
                              variant="ghost"
                              className="text-red-400 hover:text-red-600 hover:bg-red-50"
                              onClick={() => handleRemoveNarasumber(index)}
                            >
                              <XCircle className="h-5 w-5" />
                            </Button>
                          </div>
                        </div>
                      ))}
                      {narasumberList.length === 0 && (
                        <p className="text-sm text-slate-400 italic text-center py-2">
                          Belum ada narasumber. Klik "Tambah Narasumber" untuk menambahkan.
                        </p>
                      )}
                    </div>
                  </div>

                  {/* D: Tiket & Harga */}
                  <div className="rounded-lg border p-4 space-y-4">
                    <h3 className="font-semibold text-slate-700 border-b pb-2">🎟️ Manajemen Tiket &amp; Harga</h3>
                    <div className="flex flex-col sm:flex-row gap-6">
                      <div className="flex items-center gap-2">
                        <input
                          type="checkbox"
                          id="publicAccess"
                          className="h-4 w-4 rounded"
                          checked={formData.isOpenForPublic}
                          onChange={e => setFormData({ ...formData, isOpenForPublic: e.target.checked })}
                        />
                        <Label htmlFor="publicAccess" className="cursor-pointer">
                          Terbuka Untuk Umum (Guest Registration)
                        </Label>
                      </div>
                      <div className="flex items-center gap-2">
                        <input
                          type="checkbox"
                          id="isPaid"
                          className="h-4 w-4 rounded"
                          checked={formData.isPaid}
                          onChange={e => setFormData({ ...formData, isPaid: e.target.checked })}
                        />
                        <Label htmlFor="isPaid" className="cursor-pointer">
                          Aktifkan Pembayaran Tiket (Berbayar)
                        </Label>
                      </div>
                    </div>

                    {formData.isPaid && (
                      <div className="space-y-4 pt-4 border-t">
                        {/* Harga */}
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                          <div className="space-y-1">
                            <Label className="text-xs text-slate-500">Harga Jalur NIAM (Anggota)</Label>
                            <Input
                              type="number"
                              value={formData.priceNiam}
                              onChange={e => setFormData({ ...formData, priceNiam: parseInt(e.target.value) || 0 })}
                            />
                          </div>
                          {formData.isOpenForPublic && (
                            <div className="space-y-1">
                              <Label className="text-xs text-slate-500">Harga Jalur Umum (Guest)</Label>
                              <Input
                                type="number"
                                value={formData.pricePublic}
                                onChange={e => setFormData({ ...formData, pricePublic: parseInt(e.target.value) || 0 })}
                              />
                            </div>
                          )}
                        </div>

                        {/* Pilihan Metode Pembayaran */}
                        <div className="space-y-3">
                          <Label className="text-xs text-slate-500 font-semibold uppercase tracking-wide">Metode Pembayaran</Label>
                          <div className="grid grid-cols-2 gap-3">
                            <button
                              type="button"
                              onClick={() => setFormData({ ...formData, paymentMethod: "manual" })}
                              className={`p-3 rounded-lg border-2 text-left transition-all ${
                                formData.paymentMethod === "manual"
                                  ? "border-emerald-600 bg-emerald-50"
                                  : "border-slate-200 hover:border-slate-300"
                              }`}
                            >
                              <div className="font-semibold text-sm">
                                {formData.paymentMethod === "manual" ? "✅" : "⬜"} Transfer Manual
                              </div>
                              <div className="text-xs text-slate-500 mt-1">Generate kode unik 3 digit per peserta</div>
                            </button>
                            <button
                              type="button"
                              onClick={() => setFormData({ ...formData, paymentMethod: "gateway" })}
                              className={`p-3 rounded-lg border-2 text-left transition-all ${
                                formData.paymentMethod === "gateway"
                                  ? "border-blue-600 bg-blue-50"
                                  : "border-slate-200 hover:border-slate-300"
                              }`}
                            >
                              <div className="font-semibold text-sm">
                                {formData.paymentMethod === "gateway" ? "✅" : "⬜"} Payment Gateway
                              </div>
                              <div className="text-xs text-slate-500 mt-1">QRIS, VA, dll via Midtrans Snap</div>
                            </button>
                          </div>
                        </div>

                        {/* MANUAL TF CONFIG */}
                        {formData.paymentMethod === "manual" && (
                          <div className="space-y-3 p-4 bg-emerald-50 border border-emerald-200 rounded-lg">
                            <div className="flex items-center gap-2">
                              <span className="text-emerald-700 font-semibold text-sm">🏦 Rekening Tujuan Transfer</span>
                            </div>
                            <div className="space-y-1">
                              <Label className="text-xs text-slate-500">Nomor Rekening (Bank + No. + Nama)</Label>
                              <Input
                                placeholder="contoh: BSI 1234567890 a.n MPJ Pusat"
                                value={formData.rekeningUtama}
                                onChange={e => setFormData({ ...formData, rekeningUtama: e.target.value })}
                              />
                            </div>
                            <div className="p-3 bg-amber-50 border border-amber-200 rounded text-xs text-amber-800">
                              💡 <strong>Kode Unik Otomatis:</strong> Setiap peserta akan mendapat nominal bayar yang unik (misal: Rp 150.<strong>123</strong>) agar mudah diverifikasi oleh Admin Finance.
                            </div>
                          </div>
                        )}

                        {/* GATEWAY CONFIG (Midtrans) */}
                        {formData.paymentMethod === "gateway" && (
                          <div className="space-y-3 p-4 bg-blue-50 border border-blue-200 rounded-lg">
                            <div className="flex items-center justify-between">
                              <span className="text-blue-700 font-semibold text-sm">⚡ Konfigurasi Midtrans</span>
                              <div className="flex items-center gap-2">
                                <span className="text-xs text-slate-500">Mode:</span>
                                <button
                                  type="button"
                                  onClick={() => setFormData({ ...formData, gatewaySandbox: !formData.gatewaySandbox })}
                                  className={`px-2 py-0.5 rounded text-xs font-semibold transition-colors ${
                                    formData.gatewaySandbox
                                      ? "bg-amber-100 text-amber-700 border border-amber-300"
                                      : "bg-green-100 text-green-700 border border-green-300"
                                  }`}
                                >
                                  {formData.gatewaySandbox ? "🧪 Sandbox" : "🟢 Production"}
                                </button>
                              </div>
                            </div>
                            <div className="space-y-1">
                              <Label className="text-xs text-slate-500">Server Key (Rahasia — jangan dibagikan)</Label>
                              <Input
                                type="password"
                                placeholder="SB-Mid-server-XXXX atau Mid-server-XXXX"
                                value={formData.gatewayServerKey}
                                onChange={e => setFormData({ ...formData, gatewayServerKey: e.target.value })}
                              />
                            </div>
                            <div className="space-y-1">
                              <Label className="text-xs text-slate-500">Client Key (untuk Snap popup di frontend)</Label>
                              <Input
                                placeholder="SB-Mid-client-XXXX atau Mid-client-XXXX"
                                value={formData.gatewayClientKey}
                                onChange={e => setFormData({ ...formData, gatewayClientKey: e.target.value })}
                              />
                            </div>
                            <div className="p-3 bg-blue-100 border border-blue-200 rounded text-xs text-blue-800">
                              💡 Dapatkan key di <strong>dashboard.midtrans.com</strong> → Settings → Access Keys. Gunakan Sandbox untuk testing.
                            </div>
                          </div>
                        )}
                      </div>
                    )}
                  </div>

                  <div className="flex justify-end pt-1">
                    <Button
                      type="submit"
                      disabled={saveEventMutation.isPending}
                      className="bg-emerald-700 hover:bg-emerald-800"
                    >
                      {saveEventMutation.isPending
                        ? "Menyimpan..."
                        : selectedEventId
                          ? "💾 Simpan Semua Perubahan"
                          : "✅ Buat Event & Lanjutkan"}
                    </Button>
                  </div>
                </form>
              </TabsContent>

              {/* ══════════════════════════════════════════════
                  TAB 2 — SDM
              ══════════════════════════════════════════════ */}
              <TabsContent value="sdm" className="space-y-4">
                <Card>
                  <CardHeader><CardTitle>Assign Panitia</CardTitle></CardHeader>
                  <CardContent>
                    <div className="flex gap-2 mb-4">
                      <Input id="crew-id" placeholder="Masukkan ID / NIAM user..." />
                      <Button
                        onClick={() => {
                          const val = (document.getElementById("crew-id") as HTMLInputElement).value;
                          if (val) assignCommitteeMutation.mutate(val);
                        }}
                      >
                        Tambah
                      </Button>
                    </div>
                    <div className="rounded border divide-y">
                      {activeEvent?.committees?.length
                        ? activeEvent.committees.map(c => (
                          <div key={c.id as string} className="p-3 flex justify-between">
                            <div>
                              <p className="font-semibold">
                                {(c.user as Record<string, unknown>)?.name as string || "Profil User"}
                              </p>
                              <p className="text-xs text-gray-500">{c.userId as string}</p>
                            </div>
                            <Badge>Panitia</Badge>
                          </div>
                        ))
                        : <div className="p-4 text-center text-gray-500">Belum ada panitia di event ini.</div>}
                    </div>
                  </CardContent>
                </Card>
              </TabsContent>

              {/* ══════════════════════════════════════════════
                  TAB 3 — Peserta
              ══════════════════════════════════════════════ */}
              <TabsContent value="peserta">
                <Card>
                  <CardHeader>
                    <CardTitle>Kehadiran &amp; Registran</CardTitle>
                    <CardDescription>Rincian pendaftar dari Jalur NIAM maupun Publik.</CardDescription>
                  </CardHeader>
                  <CardContent>
                    <div className="rounded border bg-slate-50 p-4 border-dashed mb-4">
                      Total Pendaftar: <strong className="text-lg">{activeEvent?.participants?.length || 0}</strong>
                    </div>
                    <div className="divide-y border rounded">
                      {activeEvent?.participants?.length
                        ? activeEvent.participants.map(p => (
                          <div key={p.id as string} className="p-3 flex justify-between items-center">
                            <div>
                              <p className="font-semibold">
                                {(p.guest as Record<string, unknown>)?.fullName as string ||
                                  ((p.crew as Record<string, unknown>)?.profile as Record<string, unknown>)?.name as string ||
                                  "Unknown"}
                              </p>
                              <div className="text-xs text-gray-500 mt-1 flex gap-2 items-center">
                                <Badge variant="outline">
                                  {p.registrationPath === "niam" ? "Jalur NIAM" : "Jalur Publik"}
                                </Badge>
                                <span className="text-emerald-600 capitalize">Status: {p.paymentStatus as string}</span>
                              </div>
                            </div>
                          </div>
                        ))
                        : <p className="p-4 text-slate-500 text-center">Belum ada peserta terdaftar.</p>}
                    </div>
                  </CardContent>
                </Card>
              </TabsContent>

              {/* ══════════════════════════════════════════════
                  TAB 4 — Verifikasi Keuangan
              ══════════════════════════════════════════════ */}
              <TabsContent value="pembayaran">
                <Card>
                  <CardHeader>
                    <CardTitle>Approval Verifikasi Pembayaran</CardTitle>
                    <CardDescription>
                      Admin Finance mencocokkan Nominal Transfer Unik dengan nominal sistem.
                    </CardDescription>
                  </CardHeader>
                  <CardContent>
                    <div className="divide-y border rounded">
                      {activeEvent?.participants
                        ?.filter(p => p.paymentStatus === "pending_approval" || p.paymentStatus === "paid")
                        .length ? (
                        activeEvent.participants
                          .filter(p => p.paymentStatus === "pending_approval" || p.paymentStatus === "paid")
                          .map(p => (
                            <div key={p.id as string} className="p-3 flex justify-between items-center">
                              <div>
                                <p className="font-semibold">
                                  Tagihan: Rp {(p.uniqueAmount as number)?.toLocaleString()}
                                </p>
                                <div className="text-xs text-gray-500 mt-1 flex gap-2 items-center">
                                  <span>
                                    Peserta:{" "}
                                    {(p.guest as Record<string, unknown>)?.fullName as string ||
                                      ((p.crew as Record<string, unknown>)?.profile as Record<string, unknown>)?.name as string}
                                  </span>
                                  <span>|</span>
                                  <a
                                    href={p.paymentProofUrl as string}
                                    target="_blank"
                                    className="text-blue-500 underline"
                                    rel="noreferrer"
                                  >
                                    Lihat Bukti Transfer
                                  </a>
                                </div>
                              </div>
                              <div>
                                {p.paymentStatus === "paid" ? (
                                  <Badge className="bg-green-600">Terverifikasi (PAID)</Badge>
                                ) : (
                                  <Button
                                    onClick={() => approvePaymentMutation.mutate(p.id as string)}
                                    size="sm"
                                  >
                                    Approve Transaksi
                                  </Button>
                                )}
                              </div>
                            </div>
                          ))
                      ) : (
                        <p className="p-4 text-slate-500 text-center">
                          Tidak ada transaksi yang menunggu Approval Finance.
                        </p>
                      )}
                    </div>
                  </CardContent>
                </Card>
              </TabsContent>

              {/* ══════════════════════════════════════════════
                  TAB 5 — Absensi
              ══════════════════════════════════════════════ */}
              <TabsContent value="absensi">
                <Card>
                  <CardHeader><CardTitle>Laporan Absensi Aktual</CardTitle></CardHeader>
                  <CardContent>
                    <div className="border rounded p-4 text-center text-slate-500">
                      Terdapat{" "}
                      {activeEvent?.participants?.filter(
                        (r: Record<string, unknown>) => r.checkInAt !== null
                      ).length || 0}{" "}
                      peserta yang telah melakukan Scan QR Code / ID Card.
                    </div>
                  </CardContent>
                </Card>
              </TabsContent>

              {/* ══════════════════════════════════════════════
                  TAB 6 — Status
              ══════════════════════════════════════════════ */}
              <TabsContent value="status">
                <div className="space-y-6 p-6 border rounded-lg bg-gray-50">
                  <div className="text-center">
                    <h3 className="text-lg font-bold">Status Siklus Event</h3>
                    <p className="text-sm text-gray-500 mt-1">Status saat ini:</p>
                    <Badge
                      variant="outline"
                      className={`text-lg py-2 px-6 mt-2 ${activeEvent?.status === "LIVE"
                        ? "border-emerald-500 text-emerald-700 bg-emerald-50"
                        : activeEvent?.status === "PENDING"
                          ? "border-amber-500 text-amber-700 bg-amber-50"
                          : "border-slate-400"
                        }`}
                    >
                      {activeEvent?.status}
                    </Badge>
                  </div>

                  {/* Regional */}
                  {!isPusat && (
                    <div className="rounded-xl border-2 border-amber-200 bg-amber-50 p-5">
                      <h4 className="font-semibold text-amber-800 mb-1 flex items-center gap-2">
                        ⚠️ Akses Terbatas — Admin Regional
                      </h4>
                      <p className="text-sm text-amber-700 mb-4">
                        Kamu tidak dapat langsung mengaktifkan event ke <strong>LIVE</strong>. Ajukan ke Admin
                        Pusat untuk ditinjau.
                      </p>
                      <div className="flex flex-wrap gap-3">
                        {activeEvent?.status === "DRAFT" && (
                          <Button
                            className="bg-amber-600 hover:bg-amber-700"
                            onClick={() => approveEventMutation.mutate("ajukan")}
                            disabled={approveEventMutation.isPending}
                          >
                            📤 Ajukan ke Admin Pusat (Set ke PENDING)
                          </Button>
                        )}
                        {activeEvent?.status === "PENDING" && (
                          <div className="text-sm text-amber-800 font-medium py-2 px-4 bg-amber-100 rounded-lg">
                            ⏳ Menunggu Persetujuan Admin Pusat...
                          </div>
                        )}
                        {activeEvent?.status === "LIVE" && (
                          <div className="text-sm text-emerald-800 font-medium py-2 px-4 bg-emerald-100 rounded-lg">
                            ✅ Event LIVE — Pendaftaran Sedang Buka!
                          </div>
                        )}
                        {(activeEvent?.status === "LIVE" || activeEvent?.status === "PENDING") && (
                          <Button
                            variant="outline"
                            onClick={() => saveEventMutation.mutate(buildPayload({ status: "DRAFT" }))}
                          >
                            Tarik Kembali ke DRAFT
                          </Button>
                        )}
                      </div>
                    </div>
                  )}

                  {/* Pusat */}
                  {isPusat && (
                    <div className="space-y-4">
                      {activeEvent?.status === "PENDING" && (
                        <div className="rounded-xl border-2 border-blue-300 bg-blue-50 p-5">
                          <h4 className="font-semibold text-blue-800 mb-2">
                            🔔 Event Ini Menunggu Persetujuan Anda
                          </h4>
                          <div className="flex flex-wrap gap-3">
                            <Button
                              className="bg-emerald-600 hover:bg-emerald-700"
                              onClick={() => approveEventMutation.mutate("approve")}
                              disabled={approveEventMutation.isPending}
                            >
                              ✅ Setujui &amp; LIVE-kan Pendaftaran
                            </Button>
                            <Button
                              variant="destructive"
                              onClick={() => approveEventMutation.mutate("reject")}
                              disabled={approveEventMutation.isPending}
                            >
                              ❌ Tolak (Kembalikan ke DRAFT)
                            </Button>
                          </div>
                        </div>
                      )}
                      <div className="rounded-xl border bg-white p-5">
                        <h4 className="font-semibold text-slate-700 mb-3">Kontrol Penuh Admin Pusat</h4>
                        <div className="flex flex-wrap gap-3">
                          <Button
                            variant="outline"
                            onClick={() => saveEventMutation.mutate(buildPayload({ status: "DRAFT" }))}
                          >
                            Set ke DRAFT
                          </Button>
                          <Button
                            variant="secondary"
                            onClick={() => saveEventMutation.mutate(buildPayload({ status: "PENDING" }))}
                          >
                            Set ke PENDING
                          </Button>
                          <Button
                            className="bg-emerald-600 hover:bg-emerald-700"
                            onClick={() => approveEventMutation.mutate("approve")}
                          >
                            🚀 Buka Pendaftaran (LIVE)
                          </Button>
                          <Button
                            variant="destructive"
                            onClick={() => saveEventMutation.mutate(buildPayload({ status: "COMPLETED" }))}
                          >
                            Tutup &amp; Selesai
                          </Button>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              </TabsContent>
            </Tabs>
          </div>
        </DialogContent>
      </Dialog>

      {/* Event Cards Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {isLoading ? (
          <p>Memuat database event...</p>
        ) : (
          events?.map(event => (
            <Card
              key={event.id}
              className="hover:border-emerald-500 transition-all cursor-pointer group"
              onClick={() => handleOpenManager(event)}
            >
              <CardHeader className="pb-3">
                <div className="flex justify-between items-start">
                  <Badge
                    variant={
                      event.status === "LIVE" ? "default" : event.status === "COMPLETED" ? "secondary" : "outline"
                    }
                    className="mb-2"
                  >
                    {event.status}
                  </Badge>
                  {event.isPaid ? (
                    <Badge variant="secondary" className="bg-amber-100 text-amber-800 border-amber-200">
                      Berbayar
                    </Badge>
                  ) : (
                    <Badge variant="secondary" className="bg-emerald-100 text-emerald-800 border-emerald-200">
                      Gratis
                    </Badge>
                  )}
                </div>
                <CardTitle className="group-hover:text-emerald-700 transition-colors">{event.name}</CardTitle>
                <CardDescription className="flex items-center gap-1">
                  <Calendar className="h-3 w-3" />
                  {format(new Date(event.date), "dd MMMM yyyy, HH:mm", { locale: idLocale })}
                </CardDescription>
              </CardHeader>
              <CardContent>
                <div className="text-sm text-slate-500 mb-2 flex items-center gap-1">
                  <MapPin className="h-3 w-3" /> {event.location || "Online"}
                </div>
                <div className="text-sm text-slate-500 mb-4 flex items-center gap-1">
                  <Users className="h-3 w-3" /> Jalur: {event.isOpenForPublic ? "NIAM + Umum" : "Eksklusif NIAM"}
                </div>
                <div className="flex items-center justify-between text-sm text-emerald-600 font-medium bg-emerald-50 p-2 rounded">
                  <span className="flex items-center gap-2">
                    <FileText className="h-4 w-4" /> Kelola (6 Tab Panel)
                  </span>
                  <span>&rarr;</span>
                </div>
              </CardContent>
            </Card>
          ))
        )}

        {!isLoading && events?.length === 0 && (
          <div className="col-span-full text-center py-10 text-slate-500 bg-slate-50 rounded-lg border border-dashed">
            Belum ada event apapun. Silakan buat satu!
          </div>
        )}
      </div>
      </div>
      )}
    </div>
  );
};

export default AdminPusatEvent;
