# 📚 DOKUMENTASI PROYEK — MPJ Apps v3

> Versi: 3.0.0 | Terakhir diperbarui: April 2026

---

## 🧭 Gambaran Umum

**MPJ Apps v3** adalah platform manajemen organisasi berbasis web untuk komunitas **Majelis Pesantren Jurnalistik (MPJ)**. Sistem ini mengelola data pesantren anggota, kru media, event, tiketing, dan keuangan secara terpusat.

---

## 🏗️ Tech Stack

| Layer | Teknologi |
|---|---|
| **Frontend** | React 18 + Vite + TypeScript |
| **Styling** | Tailwind CSS + shadcn/ui |
| **State & Data Fetching** | TanStack Query (React Query) |
| **Backend** | Node.js + Fastify |
| **ORM** | Prisma |
| **Database** | PostgreSQL |
| **Auth** | JWT (custom) |
| **Routing** | React Router v6 |
| **Tunneling (dev)** | Ngrok |

---

## 📁 Struktur Proyek

```
mpjappsv3-main/
├── prisma/
│   └── schema.prisma          # Skema database Prisma
├── server/
│   ├── index.ts               # Entry point Fastify server
│   └── routes/
│       ├── auth-routes.ts
│       ├── event-routes.ts    # Route event + payment
│       └── ...
├── src/
│   ├── components/
│   │   ├── admin-pusat/       # Komponen dashboard Admin Pusat
│   │   │   ├── AdminPusatEvent.tsx        # Manajemen event (form)
│   │   │   ├── AdminPusatMasterEvent.tsx  # Master event (listing + approve)
│   │   │   ├── AdminPusatMasterData.tsx   # Master data pesantren/media/kru
│   │   │   ├── AdminPusatAdministrasi.tsx
│   │   │   ├── AdminPusatRegional.tsx
│   │   │   ├── AdminPusatKeuangan.tsx
│   │   │   └── AdminPusatPengaturan.tsx
│   │   ├── shared/
│   │   ├── ui/                # shadcn/ui components
│   │   └── ...
│   ├── contexts/
│   │   └── AuthContext.tsx
│   ├── hooks/
│   │   └── use-toast.ts
│   ├── lib/
│   │   ├── api-client.ts      # Wrapper fetch ke backend
│   │   └── id-utils.ts        # Format NIP, NIAM
│   └── pages/
│       ├── AdminPusatDashboard.tsx  # Layout sidebar Admin Pusat
│       ├── Login.tsx
│       └── ...
├── vite.config.ts
├── package.json
└── DOKUMENTASI_PROYEK.md
```

---

## 👥 Struktur Role Pengguna

| Role | Dashboard | Akses Utama |
|---|---|---|
| `user` | User Dashboard | Pendaftaran pesantren, profil |
| `admin_regional` | Regional Dashboard | Kelola pesantren di wilayahnya |
| `admin_pusat` | Admin Pusat Dashboard | Semua event, approve klaim, konfigurasi |
| `admin_finance` | Finance Dashboard | Verifikasi pembayaran |
| `crew` / `coordinator` | Crew Dashboard | Profil & konten media |

---

## 📦 Modul & Fitur

### 1. 🏫 Manajemen Pesantren
- Pendaftaran pesantren baru (multi-step form)
- Upload SK/dokumen bukti
- Sistem klaim kepemilikan pesantren lama
- Approval berjenjang: Admin Regional → Admin Pusat
- Profil pesantren lengkap (lokasi, sosial media, kru)

### 2. 🎪 Manajemen Event
- **Tab: Master Event** — tabel listing semua event dengan filter status/kategori, approve/reject oleh admin pusat
- **Tab: Kelola Event** — form buat & edit event dengan 6 sub-tab:
  1. **Info & Acara** — nama, kategori, tanggal, lokasi, narasumber, daftar kelas
  2. **SDM** — panitia & struktur tim
  3. **Peserta** — daftar peserta (jalur NIAM & Umum)
  4. **Keuangan** — laporan pembayaran
  5. **Absensi** — sistem check-in
  6. **Status** — publish/unpublish event

#### Kategori Event
| Kategori | Deskripsi |
|---|---|
| `Sistem Kelas` | Event dengan beberapa kelas & pembagian narasumber per kelas |
| `Non-Kelas` | Event umum/seminar |

#### Status Event
| Status | Warna | Deskripsi |
|---|---|---|
| `DRAFT` | Abu | Baru dibuat, belum dikirim |
| `PENDING` | Kuning | Menunggu approval Admin Pusat |
| `APPROVED` | Biru | Disetujui, siap di-live-kan |
| `LIVE` | Hijau | Aktif untuk pendaftaran publik |
| `FINISHED` | Ungu | Acara selesai |
| `COMPLETED` | Emerald | Dikomplitkan dengan LPJ |

### 3. 💳 Sistem Pembayaran (Dual Mode)

#### Mode A: Transfer Manual
- Admin input nomor rekening tujuan
- Sistem generate **kode unik 3 digit** per peserta (misal: harga Rp 50.000 → peserta bayar Rp 50.**123**)
- Admin Finance verifikasi secara manual

**Endpoint:** `POST /api/events/:eventId/generate-payment-code`

#### Mode B: Payment Gateway (Midtrans Snap)
- Admin input Server Key + Client Key Midtrans
- Toggle Sandbox / Production
- Peserta diarahkan ke popup Midtrans (QRIS, VA, dll)
- Status pembayaran auto-update via webhook

**Endpoints:**
- `POST /api/events/:eventId/payment/create` — buat transaksi Snap
- `POST /api/events/payment/notification` — webhook Midtrans

### 4. 📊 Master Data
- Tabel data pesantren, media, dan kru
- Filter per regional
- Search global
- Export ke Excel & Import dari Excel

---

## 🗄️ Skema Database (Prisma)

### Model `Event` (field utama)
```prisma
model Event {
  id              String   @id @default(cuid())
  name            String
  description     String?
  category        String   @default("Non-Kelas")
  date            DateTime
  location        String?
  locationLink    String?
  status          String   @default("DRAFT")
  isOpenForPublic Boolean  @default(true)
  isPaid          Boolean  @default(false)
  priceNiam       Float    @default(0)
  pricePublic     Float    @default(0)
  rekeningUtama   String?
  narasumber      String?  // JSON: { kelasList, speakers } atau Narasumber[]
  paymentMethod   String   @default("manual")  // "manual" | "gateway"
  gatewayProvider String?  // "midtrans"
  gatewayConfig   Json?    // { serverKey, clientKey, isSandbox }
  posterUrl       String?
  gdriveLpj       String?
  createdAt       DateTime @default(now())
  updatedAt       DateTime @updatedAt
}
```

---

## 🔌 API Endpoints Utama

| Method | Endpoint | Deskripsi |
|---|---|---|
| `GET` | `/api/events` | Ambil daftar semua event |
| `POST` | `/api/events` | Buat event baru |
| `PUT` | `/api/events/:id` | Update event |
| `DELETE` | `/api/events/:id` | Hapus event |
| `POST` | `/api/events/:eventId/generate-payment-code` | Generate kode unik TF manual |
| `POST` | `/api/events/:eventId/payment/create` | Buat transaksi Midtrans Snap |
| `POST` | `/api/events/payment/notification` | Webhook Midtrans |
| `GET` | `/api/admin/master-data` | Ambil data pesantren/media/kru |
| `PUT` | `/api/admin/master-data/pesantren/:id` | Update data pesantren |
| `POST` | `/api/auth/login` | Login |
| `POST` | `/api/auth/logout` | Logout |

---

## ⚙️ Setup & Menjalankan Proyek

### Prasyarat
- Node.js v18+
- PostgreSQL (lokal atau cloud)
- npm

### Instalasi
```bash
# Install dependencies
npm install

# Copy dan isi environment variables
cp .env.example .env

# Sinkronisasi schema ke database
npx prisma db push

# Generate Prisma Client
npx prisma generate
```

### .env yang Dibutuhkan
```env
DATABASE_URL="postgresql://user:password@localhost:5432/mpjappsv3_local"
JWT_SECRET="your-secret-key"
PORT=8080
```

### Menjalankan Dev Server
```bash
# Terminal 1: Backend (Fastify)
npm run dev:api

# Terminal 2: Frontend (Vite)
npm run dev

# Terminal 3: Tunnel (opsional, untuk akses remote)
npx ngrok http 8080
```

---

## 🔒 Catatan Keamanan

> ⚠️ **Penting untuk Production:**
> - `gatewayConfig.serverKey` (Midtrans Server Key) tersimpan sebagai JSON di database. Untuk environment production, enkripsi field ini sebelum disimpan.
> - Ganti `JWT_SECRET` dengan string acak yang kuat (min. 32 karakter)
> - Jangan commit file `.env` ke repository

---

## 📋 Pola Pengembangan (Pattern)

### Komponen UI Baru
Ikuti pola `AdminPusatMasterData.tsx`:
1. **Desktop:** `<div className="hidden md:block">` + `<Table>`
2. **Mobile:** `<div className="md:hidden">` + card-based list
3. **Filter bar:** `<Select>` regional + `<Input>` search
4. **Dialog:** shadcn `<Dialog>` untuk form edit/detail

### Menambah Endpoint Backend
File: `server/routes/` → daftarkan di `server/index.ts`

### Menambah Menu di Dashboard
File: `src/pages/AdminPusatDashboard.tsx` → tambah `menuItems` dan `renderContent()`

---

## 🗺️ Roadmap

- [x] Manajemen pesantren & kru
- [x] Dual payment system (manual TF + Midtrans)
- [x] Master Event (listing + approve/reject)
- [x] Form manajemen event (6 tab panel)
- [ ] Integrasi frontend Midtrans Snap (tombol "Bayar")
- [ ] Notifikasi WA otomatis (setelah pembayaran)
- [ ] Export laporan event ke PDF
- [ ] Deployment ke VPS (SSH)
- [ ] PWA / Mobile optimization

---

*Dokumentasi ini dibuat otomatis berdasarkan state proyek per April 2026.*
