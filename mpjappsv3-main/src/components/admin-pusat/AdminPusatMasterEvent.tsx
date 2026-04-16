import { useState, useMemo } from "react";
import {
  Search, Eye, CheckCircle, XCircle, X, Calendar, MapPin,
  Users, CreditCard, Filter, Download, LayoutGrid, LayoutList,
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Label } from "@/components/ui/label";
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from "@/components/ui/table";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription,
} from "@/components/ui/dialog";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";

// ─────────────────────────────────────────────
// Types
// ─────────────────────────────────────────────
type EventStatus = "DRAFT" | "PENDING" | "APPROVED" | "LIVE" | "FINISHED" | "COMPLETED";
type EventCategory = "Sistem Kelas" | "Non-Kelas";
type PaymentMethod = "manual" | "gateway" | "free";

interface MasterEventItem {
  id: string;
  name: string;
  category: EventCategory;
  date: string;
  location: string;
  status: EventStatus;
  isOpenForPublic: boolean;
  isPaid: boolean;
  priceNiam: number;
  pricePublic: number;
  paymentMethod: PaymentMethod;
  rekeningUtama?: string;
  narasumber: string[];
  participantCount: number;
  pendingPaymentCount: number;
  description: string;
  createdAt: string;
}

// ─────────────────────────────────────────────
// Dummy Data (15 event realistis MPJ)
// ─────────────────────────────────────────────
const DUMMY_EVENTS: MasterEventItem[] = [
  {
    id: "evt-001",
    name: "Pelatihan Jurnalistik Dasar 2025",
    category: "Sistem Kelas",
    date: "2025-05-10T08:00:00",
    location: "Aula Tebuireng, Jombang",
    status: "LIVE",
    isOpenForPublic: true,
    isPaid: true,
    priceNiam: 50000,
    pricePublic: 100000,
    paymentMethod: "manual",
    rekeningUtama: "BSI 7123456789 a.n MPJ Pusat",
    narasumber: ["Dr. Ahmad Fauzi, M.Pd", "Ustadz Hasan Al-Mujib", "Nisa Rahmadhani, S.Sos"],
    participantCount: 87,
    pendingPaymentCount: 12,
    description: "Pelatihan dasar jurnalistik bagi seluruh kru media pesantren se-Jawa Timur. Mencakup Kelas Penulisan Berita, Kelas Fotografi, dan Kelas Videografi.",
    createdAt: "2025-03-01",
  },
  {
    id: "evt-002",
    name: "Workshop Desain Grafis Majalah Pesantren",
    category: "Non-Kelas",
    date: "2025-06-22T09:00:00",
    location: "Ballroom Hotel Bumi, Surabaya",
    status: "PENDING",
    isOpenForPublic: true,
    isPaid: true,
    priceNiam: 75000,
    pricePublic: 150000,
    paymentMethod: "gateway",
    narasumber: ["Budi Santoso, S.Ds", "Farida Nuur"],
    participantCount: 34,
    pendingPaymentCount: 5,
    description: "Workshop intensif desain grafis untuk majalah pesantren. Menggunakan Adobe InDesign dan Canva Pro.",
    createdAt: "2025-04-10",
  },
  {
    id: "evt-003",
    name: "Rapat Koordinasi Nasional MPJ 2025",
    category: "Non-Kelas",
    date: "2025-04-30T08:00:00",
    location: "Zoom Meetings Online",
    status: "APPROVED",
    isOpenForPublic: false,
    isPaid: false,
    priceNiam: 0,
    pricePublic: 0,
    paymentMethod: "free",
    narasumber: ["Ketua Umum MPJ"],
    participantCount: 152,
    pendingPaymentCount: 0,
    description: "Rapat koordinasi tahunan seluruh pengurus MPJ se-nasional. Membahas program kerja 2025-2026.",
    createdAt: "2025-03-25",
  },
  {
    id: "evt-004",
    name: "Bimtek Pengelolaan Media Sosial Pesantren",
    category: "Sistem Kelas",
    date: "2025-07-15T08:00:00",
    location: "Asrama Haji Sukolilo, Surabaya",
    status: "DRAFT",
    isOpenForPublic: true,
    isPaid: true,
    priceNiam: 30000,
    pricePublic: 80000,
    paymentMethod: "manual",
    rekeningUtama: "BRI 001234567 a.n MPJ Jatim",
    narasumber: ["Rizki Kurniawan", "Ayu Lestari, M.Kom"],
    participantCount: 0,
    pendingPaymentCount: 0,
    description: "Bimbingan teknis pengelolaan akun Instagram, TikTok, dan YouTube untuk media pesantren.",
    createdAt: "2025-04-15",
  },
  {
    id: "evt-005",
    name: "Kongres Media Pesantren Jawa Timur 2025",
    category: "Non-Kelas",
    date: "2025-03-20T08:00:00",
    location: "PP. Sidogiri, Pasuruan",
    status: "COMPLETED",
    isOpenForPublic: false,
    isPaid: false,
    priceNiam: 0,
    pricePublic: 0,
    paymentMethod: "free",
    narasumber: ["Ustadz Ghazali Nawawi", "Habib Umar As-Saqqaf"],
    participantCount: 210,
    pendingPaymentCount: 0,
    description: "Kongres tahunan yang membahas perkembangan media pesantren di Jawa Timur. Dihadiri seluruh admin media MPJ.",
    createdAt: "2025-01-10",
  },
  {
    id: "evt-006",
    name: "Pelatihan Podcast & Audio Kreatif",
    category: "Non-Kelas",
    date: "2025-08-05T09:00:00",
    location: "Gedung PWNU Jatim, Surabaya",
    status: "DRAFT",
    isOpenForPublic: true,
    isPaid: true,
    priceNiam: 40000,
    pricePublic: 90000,
    paymentMethod: "manual",
    rekeningUtama: "BSI 9876543210 a.n MPJ Pusat",
    narasumber: ["Fajar Hidayat (Podcaster)"],
    participantCount: 0,
    pendingPaymentCount: 0,
    description: "Pelatihan produksi konten podcast untuk santri. Mempelajari teknik rekam, edit, dan distribusi podcast.",
    createdAt: "2025-04-20",
  },
  {
    id: "evt-007",
    name: "Seminar Literasi Digital Santri",
    category: "Non-Kelas",
    date: "2025-05-28T08:00:00",
    location: "Auditorium Unisma, Malang",
    status: "LIVE",
    isOpenForPublic: true,
    isPaid: false,
    priceNiam: 0,
    pricePublic: 0,
    paymentMethod: "free",
    narasumber: ["Prof. Dr. Zainal Arifin"],
    participantCount: 320,
    pendingPaymentCount: 0,
    description: "Seminar terbuka tentang literasi digital, hoax, dan etika bermedia sosial bagi santri.",
    createdAt: "2025-04-01",
  },
  {
    id: "evt-008",
    name: "Pelatihan Penulisan Konten Dakwah Digital",
    category: "Sistem Kelas",
    date: "2025-09-10T08:00:00",
    location: "Pondok Pesantren Al-Anwar, Rembang",
    status: "PENDING",
    isOpenForPublic: true,
    isPaid: true,
    priceNiam: 60000,
    pricePublic: 120000,
    paymentMethod: "gateway",
    narasumber: ["Gus Hilmy Muhammad", "Ning Farida, M.Ag"],
    participantCount: 42,
    pendingPaymentCount: 8,
    description: "Pelatihan menulis konten dakwah digital yang menarik dan berbobot. Mencakup Kelas Artikel dan Kelas Short Video Script.",
    createdAt: "2025-04-12",
  },
  {
    id: "evt-009",
    name: "Festival Media Pesantren 2025",
    category: "Non-Kelas",
    date: "2025-10-17T08:00:00",
    location: "GOR Delta Sidoarjo",
    status: "DRAFT",
    isOpenForPublic: true,
    isPaid: false,
    priceNiam: 0,
    pricePublic: 0,
    paymentMethod: "free",
    narasumber: ["Panitia Festival"],
    participantCount: 0,
    pendingPaymentCount: 0,
    description: "Festival tahunan yang menampilkan karya terbaik media pesantren se-Jawa Timur: foto, video, dan tulisan.",
    createdAt: "2025-04-18",
  },
  {
    id: "evt-010",
    name: "Kelas Videografi Lanjutan Batch 2",
    category: "Sistem Kelas",
    date: "2025-04-05T09:00:00",
    location: "Studio MPJ Pusat, Surabaya",
    status: "FINISHED",
    isOpenForPublic: false,
    isPaid: true,
    priceNiam: 100000,
    pricePublic: 200000,
    paymentMethod: "manual",
    rekeningUtama: "BSI 7123456789 a.n MPJ Pusat",
    narasumber: ["Moch. Ridwan (Videografer)", "Dina Amalia"],
    participantCount: 23,
    pendingPaymentCount: 0,
    description: "Kelas videografi lanjutan batch kedua. Teknik sinematografi, color grading, dan motion graphics.",
    createdAt: "2025-02-15",
  },
];

// ─────────────────────────────────────────────
// Helper: Status Badge
// ─────────────────────────────────────────────
const getStatusBadge = (status: EventStatus) => {
  const map: Record<EventStatus, { label: string; className: string }> = {
    DRAFT:     { label: "Draft",     className: "bg-slate-100 text-slate-700 border-slate-300" },
    PENDING:   { label: "Pending",   className: "bg-amber-100 text-amber-700 border-amber-300" },
    APPROVED:  { label: "Disetujui", className: "bg-blue-100 text-blue-700 border-blue-300" },
    LIVE:      { label: "Live 🔴",   className: "bg-green-100 text-green-700 border-green-300" },
    FINISHED:  { label: "Selesai",   className: "bg-purple-100 text-purple-700 border-purple-300" },
    COMPLETED: { label: "Completed", className: "bg-emerald-100 text-emerald-700 border-emerald-300" },
  };
  const cfg = map[status];
  return <Badge variant="outline" className={cfg.className}>{cfg.label}</Badge>;
};

// ─────────────────────────────────────────────
// Helper: Category Badge
// ─────────────────────────────────────────────
const getCategoryBadge = (category: EventCategory) =>
  category === "Sistem Kelas"
    ? <Badge className="bg-blue-100 text-blue-700 border border-blue-300 hover:bg-blue-100">🎓 Sistem Kelas</Badge>
    : <Badge className="bg-orange-100 text-orange-700 border border-orange-300 hover:bg-orange-100">📋 Non-Kelas</Badge>;

// ─────────────────────────────────────────────
// Helper: Format date
// ─────────────────────────────────────────────
const formatDate = (dateStr: string) => {
  const d = new Date(dateStr);
  return d.toLocaleDateString("id-ID", { day: "numeric", month: "short", year: "numeric" });
};

// ─────────────────────────────────────────────
// Helper: Format price
// ─────────────────────────────────────────────
const formatPrice = (n: number) =>
  n === 0 ? "Gratis" : `Rp ${n.toLocaleString("id-ID")}`;

// ─────────────────────────────────────────────
// Main Component
// ─────────────────────────────────────────────
const AdminPusatMasterEvent = () => {
  const { toast } = useToast();

  // ── UI State ──
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [categoryFilter, setCategoryFilter] = useState<string>("all");
  const [viewMode, setViewMode] = useState<"table" | "grid">("table");
  const [detailEvent, setDetailEvent] = useState<MasterEventItem | null>(null);
  const [events, setEvents] = useState<MasterEventItem[]>(DUMMY_EVENTS);

  // ── Stats ──
  const stats = useMemo(() => ({
    total:     events.length,
    live:      events.filter(e => e.status === "LIVE").length,
    pending:   events.filter(e => e.status === "PENDING").length,
    draft:     events.filter(e => e.status === "DRAFT").length,
    completed: events.filter(e => e.status === "COMPLETED" || e.status === "FINISHED").length,
  }), [events]);

  // ── Filtered data ──
  const filtered = useMemo(() => {
    return events.filter(e => {
      const matchSearch = searchQuery === "" ||
        e.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        e.location.toLowerCase().includes(searchQuery.toLowerCase()) ||
        e.narasumber.some(n => n.toLowerCase().includes(searchQuery.toLowerCase()));
      const matchStatus = statusFilter === "all" || e.status === statusFilter;
      const matchCat = categoryFilter === "all" || e.category === categoryFilter;
      return matchSearch && matchStatus && matchCat;
    });
  }, [events, searchQuery, statusFilter, categoryFilter]);

  // ── Approve / Reject ──
  const handleApprove = (event: MasterEventItem) => {
    setEvents(prev => prev.map(e =>
      e.id === event.id ? { ...e, status: "APPROVED" as EventStatus } : e
    ));
    toast({ title: "✅ Event Disetujui", description: `"${event.name}" telah disetujui.` });
    setDetailEvent(prev => prev ? { ...prev, status: "APPROVED" } : null);
  };

  const handleReject = (event: MasterEventItem) => {
    setEvents(prev => prev.map(e =>
      e.id === event.id ? { ...e, status: "DRAFT" as EventStatus } : e
    ));
    toast({
      title: "❌ Event Dikembalikan",
      description: `"${event.name}" dikembalikan ke Draft.`,
      variant: "destructive",
    });
    setDetailEvent(prev => prev ? { ...prev, status: "DRAFT" } : null);
  };

  const handleSetLive = (event: MasterEventItem) => {
    setEvents(prev => prev.map(e =>
      e.id === event.id ? { ...e, status: "LIVE" as EventStatus } : e
    ));
    toast({ title: "🔴 Event LIVE!", description: `"${event.name}" kini aktif untuk pendaftaran.` });
    setDetailEvent(prev => prev ? { ...prev, status: "LIVE" } : null);
  };

  // ── Export (dummy) ──
  const handleExport = () => {
    toast({ title: "Export", description: `${filtered.length} event berhasil di-export.` });
  };

  // ── Render ──
  return (
    <div className="space-y-4 md:space-y-6">

      {/* ── Stats Cards ── */}
      <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
        {[
          { label: "Total Event", value: stats.total,     color: "bg-slate-100 text-slate-700",   icon: "📋" },
          { label: "Live",        value: stats.live,      color: "bg-green-100 text-green-700",   icon: "🔴" },
          { label: "Pending",     value: stats.pending,   color: "bg-amber-100 text-amber-700",   icon: "⏳" },
          { label: "Draft",       value: stats.draft,     color: "bg-slate-100 text-slate-600",   icon: "📝" },
          { label: "Selesai",     value: stats.completed, color: "bg-purple-100 text-purple-700", icon: "✅" },
        ].map(s => (
          <Card key={s.label} className={`border-0 shadow-sm ${s.color}`}>
            <CardContent className="p-4">
              <div className="text-2xl font-bold">{s.value}</div>
              <div className="text-xs font-medium mt-1 opacity-80">{s.icon} {s.label}</div>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* ── Filter & Search ── */}
      <Card className="border-0 shadow-sm">
        <CardContent className="p-4">
          <div className="flex flex-col md:flex-row gap-3">
            {/* Status Filter */}
            <div className="min-w-[160px]">
              <Label className="text-xs text-muted-foreground mb-1 block">Status</Label>
              <Select value={statusFilter} onValueChange={setStatusFilter}>
                <SelectTrigger>
                  <SelectValue placeholder="Semua Status" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Semua Status</SelectItem>
                  <SelectItem value="DRAFT">Draft</SelectItem>
                  <SelectItem value="PENDING">Pending</SelectItem>
                  <SelectItem value="APPROVED">Disetujui</SelectItem>
                  <SelectItem value="LIVE">Live</SelectItem>
                  <SelectItem value="FINISHED">Selesai</SelectItem>
                  <SelectItem value="COMPLETED">Completed</SelectItem>
                </SelectContent>
              </Select>
            </div>
            {/* Category Filter */}
            <div className="min-w-[160px]">
              <Label className="text-xs text-muted-foreground mb-1 block">Kategori</Label>
              <Select value={categoryFilter} onValueChange={setCategoryFilter}>
                <SelectTrigger>
                  <SelectValue placeholder="Semua Kategori" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Semua Kategori</SelectItem>
                  <SelectItem value="Sistem Kelas">Sistem Kelas</SelectItem>
                  <SelectItem value="Non-Kelas">Non-Kelas</SelectItem>
                </SelectContent>
              </Select>
            </div>
            {/* Search */}
            <div className="flex-1">
              <Label className="text-xs text-muted-foreground mb-1 block">Cari</Label>
              <div className="relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <Input
                  placeholder="Nama event, lokasi, atau narasumber..."
                  value={searchQuery}
                  onChange={e => setSearchQuery(e.target.value)}
                  className="pl-10"
                />
                {searchQuery && (
                  <Button
                    variant="ghost" size="sm"
                    className="absolute right-1 top-1/2 -translate-y-1/2 h-7 w-7 p-0"
                    onClick={() => setSearchQuery("")}
                  >
                    <X className="h-4 w-4" />
                  </Button>
                )}
              </div>
            </div>
            {/* Actions */}
            <div className="flex items-end gap-2">
              <Button variant="outline" size="sm" onClick={handleExport} className="gap-1.5">
                <Download className="h-4 w-4" />
                <span className="hidden sm:inline">Export</span>
              </Button>
              <Button
                variant="outline" size="sm"
                onClick={() => setViewMode(v => v === "table" ? "grid" : "table")}
                className="gap-1.5"
              >
                {viewMode === "table"
                  ? <LayoutGrid className="h-4 w-4" />
                  : <LayoutList className="h-4 w-4" />}
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* ── Data Table / Grid ── */}
      <Card className="border-0 shadow-sm">
        <CardHeader className="pb-3">
          <CardTitle className="text-base md:text-lg font-semibold flex items-center justify-between">
            <span>Daftar Event ({filtered.length})</span>
            {(statusFilter !== "all" || categoryFilter !== "all") && (
              <Button
                variant="ghost" size="sm"
                onClick={() => { setStatusFilter("all"); setCategoryFilter("all"); }}
                className="text-xs gap-1"
              >
                <Filter className="h-3 w-3" /> Reset Filter
              </Button>
            )}
          </CardTitle>
        </CardHeader>
        <CardContent>

          {/* ── Desktop Table ── */}
          {viewMode === "table" && (
            <div className="hidden md:block overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="text-muted-foreground">Nama Event</TableHead>
                    <TableHead className="text-muted-foreground">Tanggal</TableHead>
                    <TableHead className="text-muted-foreground">Kategori</TableHead>
                    <TableHead className="text-muted-foreground">Status</TableHead>
                    <TableHead className="text-muted-foreground text-center">Peserta</TableHead>
                    <TableHead className="text-muted-foreground">Tiket</TableHead>
                    <TableHead className="text-muted-foreground text-right">Aksi</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filtered.length > 0 ? filtered.map(ev => (
                    <TableRow key={ev.id} className="hover:bg-muted/30">
                      <TableCell>
                        <div className="font-medium text-foreground max-w-[220px] truncate" title={ev.name}>
                          {ev.name}
                        </div>
                        <div className="text-xs text-muted-foreground flex items-center gap-1 mt-0.5">
                          <MapPin className="h-3 w-3" /> {ev.location}
                        </div>
                      </TableCell>
                      <TableCell className="text-sm text-muted-foreground whitespace-nowrap">
                        <div className="flex items-center gap-1">
                          <Calendar className="h-3 w-3" />
                          {formatDate(ev.date)}
                        </div>
                      </TableCell>
                      <TableCell>{getCategoryBadge(ev.category)}</TableCell>
                      <TableCell>{getStatusBadge(ev.status)}</TableCell>
                      <TableCell className="text-center">
                        <div className="flex items-center justify-center gap-1 text-sm">
                          <Users className="h-3 w-3 text-muted-foreground" />
                          <span>{ev.participantCount}</span>
                          {ev.pendingPaymentCount > 0 && (
                            <span className="text-amber-600 text-xs font-medium">
                              (+{ev.pendingPaymentCount} bayar)
                            </span>
                          )}
                        </div>
                      </TableCell>
                      <TableCell>
                        {ev.isPaid ? (
                          <div className="text-xs">
                            <div className="font-medium text-foreground">{formatPrice(ev.priceNiam)}</div>
                            <div className="text-muted-foreground">NIAM</div>
                          </div>
                        ) : (
                          <Badge variant="outline" className="bg-green-50 text-green-700 border-green-300">Gratis</Badge>
                        )}
                      </TableCell>
                      <TableCell className="text-right">
                        <div className="flex items-center justify-end gap-1">
                          <Button
                            variant="ghost" size="sm"
                            onClick={() => setDetailEvent(ev)}
                            title="Lihat Detail"
                          >
                            <Eye className="h-4 w-4" />
                          </Button>
                          {ev.status === "PENDING" && (
                            <>
                              <Button
                                variant="ghost" size="sm"
                                onClick={() => handleApprove(ev)}
                                title="Approve"
                                className="text-green-600 hover:text-green-700 hover:bg-green-50"
                              >
                                <CheckCircle className="h-4 w-4" />
                              </Button>
                              <Button
                                variant="ghost" size="sm"
                                onClick={() => handleReject(ev)}
                                title="Reject"
                                className="text-red-500 hover:text-red-700 hover:bg-red-50"
                              >
                                <XCircle className="h-4 w-4" />
                              </Button>
                            </>
                          )}
                          {ev.status === "APPROVED" && (
                            <Button
                              variant="ghost" size="sm"
                              onClick={() => handleSetLive(ev)}
                              title="Set Live"
                              className="text-green-700 hover:bg-green-50 text-xs font-semibold"
                            >
                              🔴 Live
                            </Button>
                          )}
                        </div>
                      </TableCell>
                    </TableRow>
                  )) : (
                    <TableRow>
                      <TableCell colSpan={7} className="text-center text-muted-foreground py-10">
                        {searchQuery ? "Tidak ada event yang cocok dengan pencarian." : "Belum ada data event."}
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            </div>
          )}

          {/* ── Mobile Cards / Grid Mode ── */}
          <div className={`space-y-3 ${viewMode === "table" ? "md:hidden" : ""}`}>
            {filtered.length > 0 ? filtered.map(ev => (
              <div
                key={ev.id}
                className="bg-muted/30 rounded-lg p-4 border border-border/50 hover:border-border transition-colors"
              >
                <div className="flex items-start justify-between gap-2 mb-2">
                  <div className="flex-1 min-w-0">
                    <p className="font-semibold text-foreground leading-tight truncate">{ev.name}</p>
                    <p className="text-xs text-muted-foreground mt-0.5 flex items-center gap-1">
                      <Calendar className="h-3 w-3 shrink-0" />
                      {formatDate(ev.date)}
                      <span className="mx-1">·</span>
                      <MapPin className="h-3 w-3 shrink-0" />
                      <span className="truncate">{ev.location}</span>
                    </p>
                  </div>
                  <Button
                    variant="ghost" size="sm"
                    className="h-8 w-8 p-0 shrink-0"
                    onClick={() => setDetailEvent(ev)}
                  >
                    <Eye className="h-4 w-4" />
                  </Button>
                </div>

                <div className="flex flex-wrap gap-2 mt-2">
                  {getStatusBadge(ev.status)}
                  {getCategoryBadge(ev.category)}
                  <Badge variant="outline" className="text-xs gap-1">
                    <Users className="h-3 w-3" /> {ev.participantCount}
                  </Badge>
                  {ev.isPaid
                    ? <Badge variant="outline" className="text-xs gap-1 bg-amber-50 text-amber-700 border-amber-300">
                        <CreditCard className="h-3 w-3" /> {formatPrice(ev.priceNiam)}
                      </Badge>
                    : <Badge variant="outline" className="text-xs bg-green-50 text-green-700 border-green-300">Gratis</Badge>
                  }
                </div>

                {ev.status === "PENDING" && (
                  <div className="flex gap-2 mt-3">
                    <Button size="sm" onClick={() => handleApprove(ev)}
                      className="flex-1 bg-green-600 hover:bg-green-700 text-white h-8 text-xs gap-1">
                      <CheckCircle className="h-3 w-3" /> Approve
                    </Button>
                    <Button size="sm" variant="destructive" onClick={() => handleReject(ev)}
                      className="flex-1 h-8 text-xs gap-1">
                      <XCircle className="h-3 w-3" /> Tolak
                    </Button>
                  </div>
                )}
                {ev.status === "APPROVED" && (
                  <Button size="sm" onClick={() => handleSetLive(ev)}
                    className="w-full mt-3 bg-emerald-600 hover:bg-emerald-700 text-white h-8 text-xs gap-1">
                    🔴 Set LIVE
                  </Button>
                )}
              </div>
            )) : (
              <div className="text-center text-muted-foreground py-10">
                {searchQuery ? "Tidak ada event yang cocok." : "Belum ada data event."}
              </div>
            )}
          </div>

        </CardContent>
      </Card>

      {/* ── Detail Dialog ── */}
      <Dialog open={!!detailEvent} onOpenChange={() => setDetailEvent(null)}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
          {detailEvent && (
            <>
              <DialogHeader>
                <DialogTitle className="text-lg leading-tight pr-6">{detailEvent.name}</DialogTitle>
                <DialogDescription className="flex flex-wrap gap-2 mt-2">
                  {getStatusBadge(detailEvent.status)}
                  {getCategoryBadge(detailEvent.category)}
                </DialogDescription>
              </DialogHeader>

              <div className="space-y-4 mt-2">

                {/* Info Dasar */}
                <div className="grid grid-cols-2 gap-3 text-sm">
                  <div className="space-y-1">
                    <p className="text-xs text-muted-foreground">Tanggal</p>
                    <p className="font-medium">{formatDate(detailEvent.date)}</p>
                  </div>
                  <div className="space-y-1">
                    <p className="text-xs text-muted-foreground">Lokasi</p>
                    <p className="font-medium">{detailEvent.location}</p>
                  </div>
                  <div className="space-y-1">
                    <p className="text-xs text-muted-foreground">Akses</p>
                    <p className="font-medium">{detailEvent.isOpenForPublic ? "Terbuka Umum" : "Anggota MPJ"}</p>
                  </div>
                  <div className="space-y-1">
                    <p className="text-xs text-muted-foreground">Tiket</p>
                    <p className="font-medium">
                      {detailEvent.isPaid
                        ? `${formatPrice(detailEvent.priceNiam)} (NIAM) / ${formatPrice(detailEvent.pricePublic)} (Umum)`
                        : "Gratis"}
                    </p>
                  </div>
                </div>

                {/* Deskripsi */}
                <div className="p-3 bg-muted/30 rounded-lg text-sm text-foreground">
                  {detailEvent.description}
                </div>

                {/* Narasumber */}
                <div>
                  <p className="text-xs text-muted-foreground mb-2 font-semibold uppercase tracking-wide">Narasumber</p>
                  <div className="flex flex-wrap gap-2">
                    {detailEvent.narasumber.map((ns, i) => (
                      <Badge key={i} variant="outline" className="text-sm py-1">{ns}</Badge>
                    ))}
                  </div>
                </div>

                {/* Statistik */}
                <div className="grid grid-cols-3 gap-3">
                  {[
                    { label: "Total Peserta", value: detailEvent.participantCount, color: "bg-blue-50 text-blue-700" },
                    { label: "Pending Bayar", value: detailEvent.pendingPaymentCount, color: "bg-amber-50 text-amber-700" },
                    { label: "ID Event", value: detailEvent.id.toUpperCase(), color: "bg-slate-50 text-slate-600", small: true },
                  ].map(s => (
                    <div key={s.label} className={`p-3 rounded-lg text-center ${s.color}`}>
                      <div className={`font-bold ${s.small ? "text-xs" : "text-xl"}`}>{s.value}</div>
                      <div className="text-xs mt-0.5 opacity-80">{s.label}</div>
                    </div>
                  ))}
                </div>

                {/* Rekening (jika manual) */}
                {detailEvent.isPaid && detailEvent.paymentMethod === "manual" && detailEvent.rekeningUtama && (
                  <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-lg text-sm">
                    <p className="text-xs font-semibold text-emerald-700 mb-1">🏦 Rekening Tujuan</p>
                    <p className="font-medium text-emerald-900">{detailEvent.rekeningUtama}</p>
                  </div>
                )}
                {detailEvent.isPaid && detailEvent.paymentMethod === "gateway" && (
                  <div className="p-3 bg-blue-50 border border-blue-200 rounded-lg text-sm">
                    <p className="text-xs font-semibold text-blue-700">⚡ Payment Gateway (Midtrans)</p>
                  </div>
                )}

                {/* Link Pendaftaran */}
                <div className="p-3 bg-slate-50 border rounded-lg">
                  <p className="text-xs text-muted-foreground mb-1">Link Pendaftaran Publik</p>
                  <p className="text-xs font-mono text-slate-700 break-all">
                    {window.location.origin}/pendaftaran?event={detailEvent.id}
                  </p>
                </div>

                {/* ── Action Buttons ── */}
                <div className="flex flex-col sm:flex-row gap-3 pt-2 border-t">
                  {detailEvent.status === "PENDING" && (
                    <>
                      <Button
                        className="flex-1 bg-green-600 hover:bg-green-700 gap-2"
                        onClick={() => handleApprove(detailEvent)}
                      >
                        <CheckCircle className="h-4 w-4" /> Approve Event
                      </Button>
                      <Button
                        variant="destructive" className="flex-1 gap-2"
                        onClick={() => handleReject(detailEvent)}
                      >
                        <XCircle className="h-4 w-4" /> Tolak (kembalikan ke Draft)
                      </Button>
                    </>
                  )}
                  {detailEvent.status === "APPROVED" && (
                    <Button
                      className="flex-1 bg-emerald-600 hover:bg-emerald-700 gap-2"
                      onClick={() => handleSetLive(detailEvent)}
                    >
                      🔴 Set Event LIVE
                    </Button>
                  )}
                  {(detailEvent.status === "LIVE" || detailEvent.status === "COMPLETED" ||
                    detailEvent.status === "FINISHED" || detailEvent.status === "DRAFT") && (
                    <div className="flex-1 p-3 bg-slate-50 border rounded-lg text-center text-sm text-muted-foreground">
                      {detailEvent.status === "LIVE"      ? "🔴 Event sedang berjalan"    : ""}
                      {detailEvent.status === "DRAFT"     ? "📝 Event masih dalam Draft"  : ""}
                      {detailEvent.status === "FINISHED"  ? "✅ Event telah selesai"       : ""}
                      {detailEvent.status === "COMPLETED" ? "🏆 Event telah dikomplitkan"  : ""}
                    </div>
                  )}
                  <Button variant="outline" onClick={() => setDetailEvent(null)} className="gap-2">
                    <X className="h-4 w-4" /> Tutup
                  </Button>
                </div>
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default AdminPusatMasterEvent;
