import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Calendar, Plus, MapPin, FileText, CheckCircle, XCircle, ChevronLeft, CreditCard, Users, Link } from "lucide-react";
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
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useAuth } from "@/contexts/AuthContext";
import { useToast } from "@/hooks/use-toast";
import { apiRequest } from "@/lib/api-client";

// Types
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
  posterUrl?: string;
  gdriveLpj?: string;
  committees?: Record<string, unknown>[];
  vouchers?: Record<string, unknown>[];
  participants?: Record<string, unknown>[];
}

const AdminPusatEvent = () => {
  const { toast } = useToast();
  const { profile } = useAuth();
  const isPusat = profile?.role === 'admin_pusat';
  const queryClient = useQueryClient();
  const [selectedEventId, setSelectedEventId] = useState<string | null>(null);
  
  // Dialog Open States
  const [isManageOpen, setIsManageOpen] = useState(false);
  const [activeTab, setActiveTab] = useState("info");

  // Formulir state manual agar interaktif saat Create/Edit
  const [formData, setFormData] = useState({
    name: "", description: "", date: "", location: "", 
    category: "Non-Kelas", isOpenForPublic: true, isPaid: false, priceNiam: 0, pricePublic: 0,
    rekeningUtama: "", status: "DRAFT", narasumber: "", locationLink: ""
  });

  // -- Queries --
  const { data: events, isLoading } = useQuery({
    queryKey: ["events"],
    queryFn: async () => await apiRequest<EventDetail[]>("/api/events")
  });

  const { data: activeEvent, isLoading: isLoadingActiveEvent, refetch: refetchActiveEvent } = useQuery({
    queryKey: ["events", selectedEventId],
    queryFn: async () => {
      if (!selectedEventId) return null;
      return await apiRequest<EventDetail>(`/api/events/${selectedEventId}`);
    },
    enabled: !!selectedEventId,
  });

  // -- Mutations --
  const saveEventMutation = useMutation({
    mutationFn: async (payload: Record<string, unknown>) => {
      if (selectedEventId) {
        return await apiRequest(`/api/events/${selectedEventId}`, { method: "PUT", body: JSON.stringify(payload) });
      } else {
        return await apiRequest("/api/events", { method: "POST", body: JSON.stringify(payload) });
      }
    },
    onSuccess: (data: Record<string, unknown>) => {
      queryClient.invalidateQueries({ queryKey: ["events"] });
      toast({ title: "Berhasil", description: "Data Event berhasil disimpan!" });
      if (!selectedEventId && data?.id) {
        setSelectedEventId(data.id as string); // Otomatis masuk mode Manage setelah Create
        setActiveTab("acara"); // Arahkan ke tab selanjutnya
      }
    },
    onError: () => toast({ title: "Gagal", description: "Terjadi kesalahan", variant: "destructive" }),
  });

  const assignCommitteeMutation = useMutation({
    mutationFn: async (userId: string) => {
       await apiRequest(`/api/events/${selectedEventId}/committee`, { method: "POST", body: JSON.stringify({ userId }) });
    },
    onSuccess: () => {
      refetchActiveEvent();
      toast({ title: "Berhasil", description: "Panitia di-assign" });
    }
  });

  const generateVoucherMutation = useMutation({
    mutationFn: async (code: string) => {
       await apiRequest(`/api/events/${selectedEventId}/vouchers`, { method: "POST", body: JSON.stringify({ code, discountPercent: 100 }) });
    },
    onSuccess: () => {
      refetchActiveEvent();
      toast({ title: "Voucher Generated", description: "Voucher siap dipakai" });
    }
  });

  const approveEventMutation = useMutation({
    mutationFn: async (action: 'approve' | 'reject' | 'ajukan') => {
       return await apiRequest(`/api/events/${selectedEventId}/${action}`, { method: "POST" });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["events"] });
      refetchActiveEvent();
      toast({ title: "Status Diperbarui", description: "Status event berhasil diubah." });
    },
    onError: (err: Error) => toast({ title: "Akses Ditolak", description: err.message, variant: "destructive" }),
  });

  const approvePaymentMutation = useMutation({
    mutationFn: async (participantId: string) => {
       await apiRequest(`/api/events/participant/${participantId}/approve`, { method: "POST" });
    },
    onSuccess: () => {
      refetchActiveEvent();
      toast({ title: "Pembayaran Disetujui", description: "Transaksi berhasil divalidasi." });
    }
  });

  // -- Handlers --
  const handleOpenManager = (event?: EventDetail) => {
    if (event) {
      setSelectedEventId(event.id);
      setFormData({
        name: event.name, description: event.description || "", 
        date: event.date.slice(0, 16), location: event.location || "", 
        category: event.category || "Non-Kelas",
        isOpenForPublic: event.isOpenForPublic,
        isPaid: event.isPaid,
        priceNiam: event.priceNiam || 0,
        pricePublic: event.pricePublic || 0,
        rekeningUtama: event.rekeningUtama || "", status: event.status,
        narasumber: event.narasumber || "", locationLink: event.locationLink || ""
      });
      setActiveTab("info");
    } else {
      setSelectedEventId(null);
      setFormData({ 
        name: "", description: "", date: "", location: "", 
        category: "Non-Kelas", isOpenForPublic: true, isPaid: false, priceNiam: 0, pricePublic: 0,
        rekeningUtama: "", status: "DRAFT", narasumber: "", locationLink: "" 
      });
      setActiveTab("info");
    }
    setIsManageOpen(true);
  };

  const handleSaveInfo = (e: React.FormEvent) => {
    e.preventDefault();
    saveEventMutation.mutate(formData);
  };

  // 1. EVENT MANAGER DIALOG (The 7-Tabs UI)
  const renderManagerDialog = () => (
    <Dialog open={isManageOpen} onOpenChange={setIsManageOpen}>
      <DialogContent className="max-w-5xl h-[90vh] flex flex-col p-0">
        <DialogHeader className="p-6 pb-2 border-b">
          <DialogTitle className="text-2xl">{selectedEventId ? "Manajemen Event & Tiketing" : "Buat Event Baru"}</DialogTitle>
          <DialogDescription>
            {selectedEventId ? `Silakan atur Detail Acara, Tiket, dan Validasi Keuangan.` : "Atur konfigurasi pendaftaran (Terbuka/Tertutup, Gratis/Berbayar) terlebih dahulu."}
          </DialogDescription>
          {selectedEventId && (
            <div className="mt-3 p-3 bg-blue-50 border border-blue-200 rounded flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <span className="text-sm font-medium text-blue-800">Link Publik Pendaftaran:</span>
              <div className="flex gap-2 w-full sm:w-auto">
                <Input readOnly value={`${window.location.origin}/pendaftaran?event=${selectedEventId}`} className="bg-white max-w-full sm:w-[350px] text-xs h-8" />
                <Button size="sm" onClick={() => { navigator.clipboard.writeText(`${window.location.origin}/pendaftaran?event=${selectedEventId}`); toast({ description: "Link disalin!" })}}>Copy</Button>
              </div>
            </div>
          )}
        </DialogHeader>

        <div className="flex-1 overflow-y-auto p-6 pt-2">
          <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
            <TabsList className="grid grid-cols-7 mb-6 overflow-x-auto h-auto p-1 bg-slate-100 rounded-lg">
               <TabsTrigger value="info">1. Info Tiket</TabsTrigger>
               <TabsTrigger value="acara" disabled={!selectedEventId}>2. Acara</TabsTrigger>
               <TabsTrigger value="sdm" disabled={!selectedEventId}>3. SDM</TabsTrigger>
               <TabsTrigger value="peserta" disabled={!selectedEventId}>4. Peserta</TabsTrigger>
               <TabsTrigger value="pembayaran" disabled={!selectedEventId}>5. Verifikasi Keuangan</TabsTrigger>
               <TabsTrigger value="absensi" disabled={!selectedEventId}>6. Absensi</TabsTrigger>
               <TabsTrigger value="status" disabled={!selectedEventId}>7. Status</TabsTrigger>
            </TabsList>

            {/* TAB 1: INFO & PRICING */}
            <TabsContent value="info" className="space-y-4">
              <form onSubmit={handleSaveInfo} className="grid grid-cols-12 gap-4">
                <div className="col-span-12 md:col-span-8 space-y-4">
                    <div className="space-y-2">
                      <Label>Nama Event</Label>
                      <Input value={formData.name} onChange={(e) => setFormData({...formData, name: e.target.value})} required placeholder="Contoh: Rapat Akbar Nasional" />
                    </div>
                    <div className="grid grid-cols-2 gap-4">
                       <div className="space-y-2">
                          <Label>Kategori Sistem</Label>
                          <select className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm" value={formData.category} onChange={(e) => setFormData({...formData, category: e.target.value})}>
                             <option value="Non-Kelas">Umum (Non-Kelas)</option>
                             <option value="Sistem Kelas">Sistem Kelas</option>
                          </select>
                       </div>
                       <div className="space-y-2">
                          <Label>Tanggal</Label>
                          <Input type="datetime-local" value={formData.date} onChange={(e) => setFormData({...formData, date: e.target.value})} required />
                       </div>
                    </div>
                    <div className="space-y-2">
                      <Label>Deskripsi Singkat</Label>
                      <Textarea value={formData.description} onChange={(e) => setFormData({...formData, description: e.target.value})} />
                    </div>
                </div>

                <div className="col-span-12 md:col-span-4 space-y-4 bg-slate-50 p-4 border rounded-lg">
                    <h3 className="font-semibold text-lg text-slate-700">Manajemen Harga & Akses</h3>
                    
                    <div className="flex items-center gap-2 mt-4">
                       <input type="checkbox" id="publicAccess" className="h-4 w-4" checked={formData.isOpenForPublic} onChange={(e) => setFormData({...formData, isOpenForPublic: e.target.checked})} />
                       <Label htmlFor="publicAccess" className="cursor-pointer">Terbuka Untuk Umum (Guest Registration)</Label>
                    </div>

                    <div className="flex items-center gap-2 mb-4">
                       <input type="checkbox" id="isPaid" className="h-4 w-4" checked={formData.isPaid} onChange={(e) => setFormData({...formData, isPaid: e.target.checked})} />
                       <Label htmlFor="isPaid" className="cursor-pointer">Aktifkan Pembayaran Tiket (Berbayar)</Label>
                    </div>

                    {formData.isPaid && (
                       <div className="space-y-3 mt-4 border-t pt-4">
                          <div className="space-y-1">
                             <Label className="text-xs text-slate-500">Harga Jalur NIAM (Anggota)</Label>
                             <Input type="number" value={formData.priceNiam} onChange={(e) => setFormData({...formData, priceNiam: parseInt(e.target.value) || 0})} />
                          </div>
                          {formData.isOpenForPublic && (
                              <div className="space-y-1">
                                 <Label className="text-xs text-slate-500">Harga Jalur Umum (Guest)</Label>
                                 <Input type="number" value={formData.pricePublic} onChange={(e) => setFormData({...formData, pricePublic: parseInt(e.target.value) || 0})} />
                              </div>
                          )}
                          <div className="space-y-1 pt-2">
                             <Label className="text-xs text-slate-500">Nomor Rekening Tujuan Pembayaran</Label>
                             <Input placeholder="BSI 12345 a.n MPJ" value={formData.rekeningUtama} onChange={(e) => setFormData({...formData, rekeningUtama: e.target.value})} />
                          </div>
                       </div>
                    )}
                </div>
                
                <div className="col-span-12 mt-4 flex justify-end pt-4 border-t">
                   <Button type="submit" disabled={saveEventMutation.isPending}>
                      {saveEventMutation.isPending ? "Menyimpan..." : (selectedEventId ? "Simpan Perbaikan Info" : "Buat Event & Atur Tab Lainnya")}
                   </Button>
                </div>
              </form>
            </TabsContent>

            {/* TAB 2: ACARA (NARA & LOKASI) */}
            <TabsContent value="acara" className="space-y-4">
              <form onSubmit={handleSaveInfo} className="grid grid-cols-2 gap-4">
                 <div className="space-y-2 col-span-2">
                  <Label>Lokasi Pelaksanaan (Teks)</Label>
                  <Input value={formData.location} onChange={(e) => setFormData({...formData, location: e.target.value})} placeholder="Jakarta / Online / Nama Gedung" />
                </div>
                <div className="space-y-2 col-span-2">
                  <Label>Tautan / Link Platform (G-Maps / Zoom / Meet)</Label>
                  <Input value={formData.locationLink} onChange={(e) => setFormData({...formData, locationLink: e.target.value})} placeholder="https://maps.app.goo.gl/..." />
                </div>
                <div className="space-y-2 col-span-2">
                  <Label>Narasumber (Pembicara / Bintang Tamu)</Label>
                  <Textarea value={formData.narasumber} onChange={(e) => setFormData({...formData, narasumber: e.target.value})} placeholder="Daftar nama narasumber, pisahkan dengan koma jika lebih dari satu" />
                </div>
                <div className="col-span-2 mt-4 flex justify-end">
                   <Button type="submit" disabled={saveEventMutation.isPending}>
                      {saveEventMutation.isPending ? "Menyimpan..." : "Simpan Detail Acara"}
                   </Button>
                </div>
              </form>
            </TabsContent>

            {/* TAB 3: SDM */}
            <TabsContent value="sdm" className="space-y-4">
               <Card>
                 <CardHeader><CardTitle>Assign Panitia Server</CardTitle></CardHeader>
                 <CardContent>
                   <div className="flex gap-2 mb-4">
                     <Input id="crew-id" placeholder="Masukkan ID / NIAM user..." />
                     <Button onClick={() => {
                        const val = (document.getElementById('crew-id') as HTMLInputElement).value;
                        if(val) assignCommitteeMutation.mutate(val);
                     }}>Tambah</Button>
                   </div>
                   <div className="rounded border divide-y">
                     {activeEvent?.committees?.length ? activeEvent.committees.map(c => (
                        <div key={c.id as string} className="p-3 flex justify-between">
                           <div>
                             <p className="font-semibold">{(c.user as Record<string,unknown>)?.name as string || "Profil User"}</p>
                             <p className="text-xs text-gray-500">{c.userId as string}</p>
                           </div>
                           <Badge>Panitia</Badge>
                        </div>
                     )) : <div className="p-4 text-center text-gray-500">Belum ada panitia di event ini.</div>}
                   </div>
                 </CardContent>
               </Card>
            </TabsContent>

            {/* TAB 4: Peserta */}
            <TabsContent value="peserta">
               <Card>
                 <CardHeader>
                    <CardTitle>Kehadiran & Registran</CardTitle>
                    <CardDescription>Rincian pendaftar dari Jalur NIAM maupun Publik.</CardDescription>
                 </CardHeader>
                 <CardContent>
                    <div className="rounded border bg-slate-50 p-4 border-dashed mb-4">
                      Total Pendaftar Keseluruhan: <strong className="text-lg">{activeEvent?.participants?.length || 0}</strong>
                    </div>

                    <div className="divide-y border rounded">
                       {activeEvent?.participants?.length ? activeEvent.participants.map(p => (
                          <div key={p.id} className="p-3 flex justify-between items-center">
                             <div>
                                <p className="font-semibold">{(p.guest?.fullName as string) || (p.crew?.profile?.name as string) || "Unknown"}</p>
                                <div className="text-xs text-gray-500 mt-1 flex gap-2 items-center">
                                   <Badge variant="outline">{p.registrationPath === 'niam' ? 'Jalur NIAM' : 'Jalur Publik'}</Badge>
                                   <span className="flex items-center text-emerald-600 gap-1 capitalize">Status: {p.paymentStatus}</span>
                                </div>
                             </div>
                          </div>
                       )) : <p className="p-4 text-slate-500 text-center">Belum ada peserta terdaftar.</p>}
                    </div>
                 </CardContent>
               </Card>
            </TabsContent>

            {/* TAB 5: Verifikasi Finansial */}
            <TabsContent value="pembayaran">
               <Card>
                 <CardHeader>
                    <CardTitle>Approval Verifikasi Pembayaran</CardTitle>
                    <CardDescription>Jika event ini berbayar, Admin Finance mencocokkan Nominal Transfer Unik di mutasi Bank dengan nominal sistem.</CardDescription>
                 </CardHeader>
                 <CardContent>
                    <div className="divide-y border rounded">
                       {activeEvent?.participants?.filter(p => p.paymentStatus === 'pending_approval' || p.paymentStatus === 'paid').length ? 
                          activeEvent.participants.filter(p => p.paymentStatus === 'pending_approval' || p.paymentStatus === 'paid').map(p => (
                          <div key={p.id} className="p-3 flex justify-between items-center">
                             <div>
                                <p className="font-semibold">Tagihan: Rp {(p.uniqueAmount as number)?.toLocaleString()}</p>
                                <div className="text-xs text-gray-500 mt-1 flex gap-2 items-center">
                                   <span>Peserta: {(p.guest?.fullName as string) || (p.crew?.profile?.name as string)}</span>
                                   <span>|</span>
                                   <a href={p.paymentProofUrl as string} target="_blank" className="text-blue-500 underline" rel="noreferrer">Lihat Bukti Transfer</a>
                                </div>
                             </div>
                             <div>
                               {p.paymentStatus === 'paid' ? 
                                 <Badge className="bg-green-600">Terverifikasi (PAID)</Badge> : 
                                 <Button onClick={() => approvePaymentMutation.mutate(p.id)} size="sm">Approve Transaksi Ini</Button>
                               }
                             </div>
                          </div>
                       )) : <p className="p-4 text-slate-500 text-center">Tidak ada transaksi yang menunggu Approval Finance saat ini.</p>}
                    </div>
                 </CardContent>
               </Card>
            </TabsContent>

            {/* TAB 6: Absensi */}
            <TabsContent value="absensi">
               <Card>
                 <CardHeader><CardTitle>Laporan Absensi Aktual</CardTitle></CardHeader>
                 <CardContent>
                    <div className="border rounded p-4 text-center text-slate-500">
                      Terdapat {activeEvent?.participants?.filter((r: Record<string, unknown>) => r.checkInAt !== null).length || 0} peserta yang telah melakukan Scan QR Code / ID Card.
                    </div>
                 </CardContent>
               </Card>
            </TabsContent>

            {/* TAB 7: Status — Berbeda tampilan untuk Regional vs Pusat */}
            <TabsContent value="status">
               <div className="space-y-6 p-6 border rounded-lg bg-gray-50">
                  <div className="text-center">
                     <h3 className="text-lg font-bold">Status Siklus Event</h3>
                     <p className="text-sm text-gray-500 mt-1">Status saat ini:</p>
                     <Badge 
                        variant="outline" 
                        className={`text-lg py-2 px-6 mt-2 ${activeEvent?.status === 'LIVE' ? 'border-emerald-500 text-emerald-700 bg-emerald-50' : activeEvent?.status === 'PENDING' ? 'border-amber-500 text-amber-700 bg-amber-50' : 'border-slate-400'}`}
                     >
                        {activeEvent?.status}
                     </Badge>
                  </div>

                  {/* TAMPILAN ADMIN REGIONAL */}
                  {!isPusat && (
                     <div className="rounded-xl border-2 border-amber-200 bg-amber-50 p-5">
                        <h4 className="font-semibold text-amber-800 mb-1 flex items-center gap-2">
                           <span>⚠️</span> Akses Terbatas — Admin Regional
                        </h4>
                        <p className="text-sm text-amber-700 mb-4">
                           Kamu tidak dapat langsung mengaktifkan event ke <strong>LIVE</strong>. 
                           Lakukan pengajuan ke Admin Pusat untuk ditinjau dan disetujui.
                        </p>
                        <div className="flex flex-wrap gap-3">
                           {activeEvent?.status === 'DRAFT' && (
                              <Button 
                                 className="bg-amber-600 hover:bg-amber-700"
                                 onClick={() => approveEventMutation.mutate('ajukan')}
                                 disabled={approveEventMutation.isPending}
                              >
                                 📤 Ajukan ke Admin Pusat (Set ke PENDING)
                              </Button>
                           )}
                           {activeEvent?.status === 'PENDING' && (
                              <div className="text-sm text-amber-800 font-medium py-2 px-4 bg-amber-100 rounded-lg">
                                 ⏳ Menunggu Persetujuan Admin Pusat...
                              </div>
                           )}
                           {activeEvent?.status === 'LIVE' && (
                              <div className="text-sm text-emerald-800 font-medium py-2 px-4 bg-emerald-100 rounded-lg">
                                 ✅ Event LIVE — Pendaftaran Sedang Buka!
                              </div>
                           )}
                           {(activeEvent?.status === 'LIVE' || activeEvent?.status === 'PENDING') && (
                              <Button 
                                 variant="outline"
                                 onClick={() => saveEventMutation.mutate({ ...formData, status: "DRAFT" })}
                              >
                                 Tarik Kembali ke DRAFT
                              </Button>
                           )}
                        </div>
                     </div>
                  )}

                  {/* TAMPILAN ADMIN PUSAT */}
                  {isPusat && (
                     <div className="space-y-4">
                        {activeEvent?.status === 'PENDING' && (
                           <div className="rounded-xl border-2 border-blue-300 bg-blue-50 p-5">
                              <h4 className="font-semibold text-blue-800 mb-2">🔔 Event Ini Menunggu Persetujuan Anda</h4>
                              <div className="flex flex-wrap gap-3">
                                 <Button className="bg-emerald-600 hover:bg-emerald-700" onClick={() => approveEventMutation.mutate('approve')} disabled={approveEventMutation.isPending}>
                                    ✅ Setujui & LIVE-kan Pendaftaran
                                 </Button>
                                 <Button variant="destructive" onClick={() => approveEventMutation.mutate('reject')} disabled={approveEventMutation.isPending}>
                                    ❌ Tolak (Kembalikan ke DRAFT)
                                 </Button>
                              </div>
                           </div>
                        )}

                        <div className="rounded-xl border bg-white p-5">
                           <h4 className="font-semibold text-slate-700 mb-3">Kontrol Penuh Admin Pusat</h4>
                           <div className="flex flex-wrap gap-3">
                              <Button variant="outline" onClick={() => saveEventMutation.mutate({ ...formData, status: "DRAFT" })}>Set ke DRAFT</Button>
                              <Button variant="secondary" onClick={() => saveEventMutation.mutate({ ...formData, status: "PENDING" })}>Set ke PENDING</Button>
                              <Button className="bg-emerald-600 hover:bg-emerald-700" onClick={() => approveEventMutation.mutate('approve')}>🚀 Buka Pendaftaran (LIVE)</Button>
                              <Button variant="destructive" onClick={() => saveEventMutation.mutate({ ...formData, status: "COMPLETED" })}>Tutup & Selesai</Button>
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
  );

  // 2. MAIN DASHBOARD VIEW
  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Manajemen Full-Scale Event</h1>
          <p className="text-slate-500 mt-1">Mengelola Master Acara, Tiketing (Harga Anggota/Publik), & Keuangan</p>
        </div>
        
        <Button className="bg-[#166534] hover:bg-[#14532d]" onClick={() => handleOpenManager()}>
          <Plus className="h-4 w-4 mr-2" />
          Setelan Event Baru
        </Button>
      </div>

      {renderManagerDialog()}

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {isLoading ? (
          <p>Memuat database event...</p>
        ) : events?.map((event) => (
          <Card
            key={event.id}
            className="hover:border-emerald-500 transition-all cursor-pointer group"
            onClick={() => handleOpenManager(event)}
          >
            <CardHeader className="pb-3">
              <div className="flex justify-between items-start">
                <Badge variant={
                  event.status === 'LIVE' ? 'default' : 
                  event.status === 'COMPLETED' ? 'secondary' : 'outline'
                } className="mb-2">
                  {event.status}
                </Badge>
                {event.isPaid ? <Badge variant="secondary" className="bg-amber-100 text-amber-800 border-amber-200">Berbayar</Badge> : <Badge variant="secondary" className="bg-emerald-100 text-emerald-800 border-emerald-200">Gratis</Badge>}
              </div>
              <CardTitle className="group-hover:text-emerald-700 transition-colors">{event.name}</CardTitle>
              <CardDescription className="flex items-center gap-1">
                <Calendar className="h-3 w-3" />
                {format(new Date(event.date), "dd MMMM yyyy, HH:mm", { locale: idLocale })}
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="text-sm text-slate-500 mb-2 flex items-center gap-1 flex-wrap">
                <MapPin className="h-3 w-3" /> {event.location || "Online"}
              </div>
              <div className="text-sm text-slate-500 mb-4 flex items-center gap-1 flex-wrap">
                <Users className="h-3 w-3" /> Jalur: {event.isOpenForPublic ? 'NIAM + Umum' : 'Eksklusif NIAM'}
              </div>
              <div className="flex items-center justify-between text-sm text-emerald-600 font-medium bg-emerald-50 p-2 rounded">
                <span className="flex items-center gap-2">
                  <FileText className="h-4 w-4" /> Kelola (7 Tab Panel)
                </span>
                <span>&rarr;</span>
              </div>
            </CardContent>
          </Card>
        ))}

        {!isLoading && events?.length === 0 && (
          <div className="col-span-full text-center py-10 text-slate-500 bg-slate-50 rounded-lg border border-dashed">
            Belum ada event apapaun. Silakan buat satu!
          </div>
        )}
      </div>
    </div>
  );
};

export default AdminPusatEvent;
