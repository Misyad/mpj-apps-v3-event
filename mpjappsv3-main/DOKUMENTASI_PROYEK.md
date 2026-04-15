# 📋 Dokumentasi Proyek: MPJ APPS v3 — Sistem Manajemen Event Otomatis

> **Versi**: 3.0 (April 2026)  
> **Stack**: React (Vite) + Node.js (Fastify) + PostgreSQL (Prisma ORM) + Tailwind CSS + Shadcn/UI  
> **Lokasi Proyek**: `c:\Users\HASANPAKIS\Documents\MPJ APPS\mpjappsv3-main`

---

## 📁 Struktur Folder Utama

```
mpjappsv3-main/
├── prisma/
│   └── schema.prisma          # ORM Schema — Model Database Seluruh Sistem
├── server/
│   ├── index.ts               # Entrypoint Fastify API (Port 3001)
│   ├── auth-guard.ts          # Middleware JWT Authentication
│   ├── prisma.ts              # Prisma Client Instance
│   └── routes/
│       ├── auth.ts            # Rute Login, Register, /me
│       ├── event-routes.ts    # ✅ RUTE UTAMA MODUL EVENT
│       ├── admin.ts           # Rute Manajemen Admin
│       └── claims.ts          # Rute Klaim Pesantren
├── src/
│   ├── contexts/
│   │   └── AuthContext.tsx    # Global Auth State (role, profile, token)
│   ├── components/
│   │   └── admin-pusat/
│   │       └── AdminPusatEvent.tsx  # ✅ KOMPONEN UTAMA 7-TAB ADMIN EVENT
│   └── lib/
│       └── api-client.ts      # Helper HTTP Client (fetch wrapper)
├── .env                       # Konfigurasi Environment (DB URL, JWT Secret)
├── DOKUMENTASI_PROYEK.md      # File ini
└── package.json
```

---

## 🖥️ Cara Menjalankan Aplikasi

```bash
# Terminal 1 — Backend API (Fastify, Port 3001)
npm run dev:api

# Terminal 2 — Frontend (Vite, Port 8080)
npm run dev
```

> **Login Admin**: `admin@gmail.com` / `bismillah`

---

## 🗄️ Arsitektur Database (Prisma — PostgreSQL)

### Model `Event` (Induk Acara)

| Field | Tipe | Keterangan |
|---|---|---|
| `id` | UUID | Primary Key |
| `name` | String | Nama Event |
| `description` | String? | Deskripsi Acara |
| `category` | String | `Non-Kelas` \| `Sistem Kelas` |
| `date` | DateTime | Tanggal Pelaksanaan |
| `location` | String? | Nama Lokasi (Teks) |
| `locationLink` | String? | URL G-Maps / Zoom / Meet |
| `narasumber` | String? | Nama Pembicara / Bintang Tamu |
| `status` | String | `DRAFT` → `PENDING` → `LIVE` → `COMPLETED` |
| `isOpenForPublic` | Boolean | Aktifkan Jalur Tamu (Guest) |
| `isPaid` | Boolean | Aktifkan Gateway Pembayaran |
| `priceNiam` | Int | Harga Tiket Jalur NIAM (Anggota) |
| `pricePublic` | Int | Harga Tiket Jalur Umum (Tamu) |
| `rekeningUtama` | String? | No. Rekening Tujuan Pembayaran |
| `gdriveLpj` | String? | Link GDrive LPJ Acara |
| `posterUrl` | String? | URL Poster Acara |

---

### Model `EventParticipant` (Peserta & Transaksi)

Berfungsi sebagai **Junction Table** antara Event ↔ Peserta, sekaligus **Pencatat Transaksi Tiket**.

| Field | Tipe | Keterangan |
|---|---|---|
| `id` | UUID | Primary Key |
| `eventId` | UUID | FK → `events` |
| `crewId` | UUID? | FK → `crews` (Jalur NIAM — Nullable) |
| `guestId` | UUID? | FK → `event_guests` (Jalur Umum — Nullable) |
| `registrationPath` | Enum | `niam` \| `umum` |
| `paymentStatus` | Enum | `free` \| `unpaid` \| `pending_approval` \| `paid` |
| `uniqueAmount` | Int? | Nominal Harga + 3 Digit Kode Unik |
| `paymentProofUrl` | String? | URL Bukti Transfer |
| `attendanceStatus` | Enum | `registered` \| `attended` \| `cancelled` |
| `checkInAt` | DateTime? | Waktu Scan QR / Check-in |

---

### Model `EventGuest` (Tamu / Lead Generation)

Menyimpan data sementara calon anggota dari jalur publik, yang dapat direkrut pasca-acara.

| Field | Tipe | Keterangan |
|---|---|---|
| `id` | UUID | Primary Key |
| `fullName` | String | Nama Lengkap Tamu |
| `institutionName` | String? | Nama Institusi / Pesantren |
| `whatsapp` | String | No. WhatsApp |
| `idCardUrl` | String? | URL Upload Identitas (KTP/KTM) |

---

### Model `EventCommittee` (Panitia Internal)

Menghubungkan User (Kru) yang bertugas sebagai panitia di sebuah event.

### Model `EventVoucher` (Kode Diskon)

Generator kode diskon dengan persentase yang bisa dikonfigurasi per event.

---

## 🔌 Daftar API Endpoint (`/api/events/...`)

### CRUD Master Event

| Method | Endpoint | Hak Akses | Keterangan |
|---|---|---|---|
| `GET` | `/api/events` | Auth | Daftar semua event |
| `POST` | `/api/events/` | Auth | Buat event baru |
| `PUT` | `/api/events/:id` | Auth (Guard) | Update data event |
| `GET` | `/api/events/:id` | Auth | Detail event + relasi lengkap |

### Alur Status Approval (Role-Based)

| Method | Endpoint | Hak Akses | Keterangan |
|---|---|---|---|
| `POST` | `/api/events/:id/ajukan` | Auth | Admin Regional → PENDING |
| `POST` | `/api/events/:id/approve` | Admin Pusat | Approve event → LIVE |
| `POST` | `/api/events/:id/reject` | Admin Pusat | Tolak event → DRAFT |

### SDM & Voucher

| Method | Endpoint | Keterangan |
|---|---|---|
| `POST` | `/api/events/:id/committee` | Assign panitia ke event |
| `POST` | `/api/events/:id/vouchers` | Generate voucher diskon |

### Peserta & Keuangan

| Method | Endpoint | Keterangan |
|---|---|---|
| `POST` | `/api/events/participant/:id/approve` | Admin Finance approve pembayaran tiket |

---

## 🔐 Sistem Role & Hak Akses

| Role | Kemampuan |
|---|---|
| `admin_pusat` | Akses penuh. Bisa Approve/Reject/LIVE-kan event |
| `admin_regional` | Buat Event, Edit Info, Ajukan ke Pusat. **TIDAK bisa set LIVE** |
| `admin_finance` | Approval Pembayaran Tiket |
| `user` | Akses alur pendaftaran publik |

### Guard di Backend (Double Protection)

```typescript
// server/routes/event-routes.ts — PUT /:id
const PROTECTED_STATUSES = ["LIVE", "COMPLETED", "APPROVED"];
if (data.status && PROTECTED_STATUSES.includes(data.status.toUpperCase())) {
    if (payload.role !== AppRole.admin_pusat) {
        return reply.status(403).send({
            message: "Hanya Admin Pusat yang dapat mengubah status Event ke LIVE."
        });
    }
}
```

---

## 🎯 Alur Siklus Status Event

```
[Admin Regional]              [Admin Pusat]
      │                             │
  Buat Event                        │
      │                             │
   [DRAFT]                          │
      │                             │
  Ajukan ──────────────────────> [PENDING]
                                     │
                          ┌─────────┴──────────┐
                          ▼                    ▼
                  ✅ Approve              ❌ Reject
                       │                     │
                    [LIVE]               [DRAFT]
                       │
              Pendaftaran Terbuka
                       │
                  [COMPLETED]
```

---

## 🖼️ Antarmuka Admin (7-Tab Panel)

| Tab | Nama | Isi |
|---|---|---|
| 1 | **Info Tiket** | Nama, Kategori, Tanggal, Deskripsi, Sakelar Jalur & Berbayar, Harga Ganda |
| 2 | **Acara** | Lokasi, Link Platform (GMaps/Zoom), Narasumber |
| 3 | **SDM** | Assign Panitia via ID User |
| 4 | **Peserta** | Tabel peserta (jalur NIAM vs Publik, status pembayaran) |
| 5 | **Verifikasi Keuangan** | Daftar transaksi Pending, Nominal Unik, Approve Finance |
| 6 | **Absensi** | Jumlah peserta yang sudah Scan QR |
| 7 | **Status** | UI Adaptif per Role (Regional = Ajukan; Pusat = Approve/LIVE) |

---

## 💳 Alur Pembayaran Tiket (Kode Unik 3 Digit)

```
1. User mendaftar (Jalur NIAM atau Publik)
2. Sistem cek isPaid Event → True
3. Sistem generate Kode Unik (3 digit: 001-999)
4. uniqueAmount = Harga Tiket + Kode Unik
   Contoh: Rp 50.000 + 012 = Rp 50.012
5. User transfer sesuai nominal unik
6. User upload bukti transfer → status: pending_approval
7. Admin Finance cocokkan kode di mutasi rekening
8. Admin klik [Approve] → status: paid, attendanceStatus: registered
9. (Event Gratis → status langsung: free)
```

---

## 🌱 Fitur Lead Generation (Pasca Event)

Data dari `event_guests` yang berstatus `attended` dapat:
1. Diekstrak oleh Admin Pusat / sistem otomatis
2. Dijadikan target broadcast WhatsApp via **Fonnte** (integrasi planned)
3. Pesan: *"Terima kasih hadir! Bergabung sebagai anggota resmi MPJ untuk harga spesial event berikutnya."*

---

## 📌 Catatan Penting

> **Setiap ubah schema Prisma:**
> ```bash
> npx prisma db push --accept-data-loss
> # Hentikan server dulu jika ada error EPERM lalu:
> npx prisma generate
> npm run dev:api
> ```

---

## 📝 Changelog

| Tanggal | Perubahan |
|---|---|
| Apr 2026 | Implementasi 7-Tab Panel Event Management (Info, Acara, SDM, Peserta, Keuangan, Absensi, Status) |
| Apr 2026 | Schema Dual Pricing: `priceNiam` + `pricePublic` (mengganti `price` tunggal) |
| Apr 2026 | Penggantian `EventRegistrant/Transaction` → `EventParticipant` + `EventGuest` |
| Apr 2026 | Sistem Approval berbasis Role: Admin Regional Ajukan, Admin Pusat Approve |
| Apr 2026 | Tab Acara: Input Narasumber + Link Lokasi |
| Apr 2026 | Banner Link Pendaftaran Publik di header dialog event |
| Apr 2026 | Guard API berlapis: `PUT /api/events/:id` menolak set LIVE bagi non-admin_pusat (403) |
| Apr 2026 | Enum baru: `RegistrationPath`, `EventPaymentStatus`, `AttendanceStatus` |
