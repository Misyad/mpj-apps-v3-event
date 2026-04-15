<?php require_once '../config/api.php'; ?>
<!DOCTYPE html>
<html lang="id">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Checkout Event - MPJ</title>
    <!-- Tailwind CSS CDN -->
    <script src="https://cdn.tailwindcss.com"></script>
    <!-- SweetAlert2 untuk Alert estetik -->
    <script src="https://cdn.jsdelivr.net/npm/sweetalert2@11"></script>
</head>
<body class="bg-gray-50 flex items-center justify-center min-h-screen p-4">

<div class="bg-white p-8 rounded-xl shadow-lg w-full max-w-md">
    <div class="text-center mb-6">
        <h2 class="text-2xl font-extrabold text-gray-800">Registrasi Event</h2>
        <p class="text-sm text-gray-500 mt-1">Selesaikan pendaftaran Anda untuk mendapatkan E-Ticket</p>
    </div>

    <!-- FORM PENDAFTARAN -->
    <form id="checkoutForm" class="space-y-4">
        <div>
            <label class="block text-sm font-semibold text-gray-700">NIAM / Nama Lengkap</label>
            <input type="text" id="niam_nama" required placeholder="Contoh: MPJ-123456" class="mt-1 block w-full px-4 py-2 border border-gray-300 rounded-lg shadow-sm focus:outline-none focus:ring-2 focus:ring-green-500 focus:border-green-500 transition">
        </div>
        <div>
            <label class="block text-sm font-semibold text-gray-700">Nomor WhatsApp</label>
            <input type="tel" id="wa" required placeholder="081234567890" class="mt-1 block w-full px-4 py-2 border border-gray-300 rounded-lg shadow-sm focus:outline-none focus:ring-2 focus:ring-green-500 transition">
        </div>
        <div>
            <label class="block text-sm font-semibold text-gray-700">Kode Voucher <span class="text-xs font-normal text-gray-400">(Bila ada)</span></label>
            <input type="text" id="voucher" placeholder="Masukkan voucher diskon" class="mt-1 block w-full px-4 py-2 border border-gray-300 rounded-lg shadow-sm focus:outline-none focus:ring-2 focus:ring-green-500 transition">
        </div>
        <button type="submit" id="btnSubmit" class="w-full bg-green-600 text-white font-bold py-3 px-4 rounded-lg hover:bg-green-700 transition shadow-md mt-6">
            Lanjut Pembayaran
        </button>
    </form>

    <!-- SECTION QRIS (Akan dimunculkan otomatis via Javascript jika berbayar) -->
    <div id="qrisSection" class="hidden text-center mt-2 flex flex-col items-center">
        <div class="bg-blue-50 text-blue-800 p-3 rounded-lg text-sm w-full font-medium mb-4">
            Silakan scan QRIS di bawah ini melalui m-Banking / E-Wallet Anda.
        </div>
        
        <p class="text-sm text-red-600 font-bold mb-2">Batas Waktu: <span id="countdown" class="text-xl">15:00</span></p>
        
        <!-- Gambar QRIS placeholder (aslinya di-set dari fetch Node.js/Paymentku) -->
        <div class="bg-gray-100 p-2 rounded-xl inline-block border-2 border-dashed border-gray-300 mb-4">
            <img id="qrisImage" src="" alt="Menunggu QRIS..." class="w-56 h-56 object-cover rounded-lg shadow-sm">
        </div>

        <p class="text-sm text-gray-500 font-medium animate-pulse flex items-center justify-center gap-2">
            <svg class="animate-spin h-4 w-4 text-gray-500" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle>
                <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
            </svg>
            Menunggu konfirmasi pembayaran...
        </p>
    </div>
</div>

<script>
    let currentOrderId = null;

    document.getElementById('checkoutForm').addEventListener('submit', async function(e) {
        e.preventDefault();
        
        const btn = document.getElementById('btnSubmit');
        btn.innerHTML = 'Memproses...';
        btn.disabled = true;

        const payload = {
            niam_nama: document.getElementById('niam_nama').value,
            whatsapp: document.getElementById('wa').value,
            voucher_code: document.getElementById('voucher').value
        };

        // Simulasi request pendaftaran ke Node API
        const res = await fetchAPI('/registrations', 'POST', payload);

        if (res.error) {
            Swal.fire('Error', res.message, 'error');
            btn.innerHTML = 'Lanjut Pembayaran';
            btn.disabled = false;
            return;
        }

        // STATE 1: Jika GRATIS atau LUNAS (Voucher 100%)
        if (res.status_bayar === 'LUNAS') {
            Swal.fire('Berhasil!', 'Pendaftaran berhasil. E-Ticket telah dikirim ke WA Anda via Fonnte.', 'success');
            // Reset form atau alihkan halman
        } 
        // STATE 2: Jika BERBAYAR -> Munculkan QRIS
        else if (res.status_bayar === 'BERBAYAR') {
            document.getElementById('checkoutForm').classList.add('hidden');
            const qrisSection = document.getElementById('qrisSection');
            qrisSection.classList.remove('hidden');
            
            // Render path dari API
            document.getElementById('qrisImage').src = res.qris_url || 'https://via.placeholder.com/250?text=QRIS+Loading'; 
            currentOrderId = res.order_id;
            
            startCountdown(15 * 60); // 15 Menit
            pollPaymentStatus(); // Cek status otomatis ke server
        }
    });

    // Hitung mundur QRIS
    function startCountdown(duration) {
        let timer = duration, minutes, seconds;
        const display = document.getElementById('countdown');
        const interval = setInterval(() => {
            minutes = parseInt(timer / 60, 10);
            seconds = parseInt(timer % 60, 10);

            minutes = minutes < 10 ? "0" + minutes : minutes;
            seconds = seconds < 10 ? "0" + seconds : seconds;

            display.textContent = minutes + ":" + seconds;

            if (--timer < 0) {
                clearInterval(interval);
                display.textContent = "WAKTU HABIS";
                Swal.fire('Waktu Habis', 'Sesi pembayaran QRIS Anda telah kadaluarsa. Silakan mendaftar ulang.', 'error')
                .then(() => window.location.reload());
            }
        }, 1000);
    }

    // Polling API tiap 5 detik untuk mengecek kalau Webhook sudah merubah status di Node.js Backend
    async function pollPaymentStatus() {
        if(!currentOrderId) return;
        
        const interval = setInterval(async () => {
            const res = await fetchAPI(`/registrations/status/${currentOrderId}`);
            
            if (res.status_bayar === 'LUNAS') {
                clearInterval(interval); // Matikan polling
                Swal.fire({
                    title: 'Pembayaran Diterima!',
                    text: 'Terima kasih, pembayaran Anda berhasil! E-Ticket telah dikirim ke WA Anda.',
                    icon: 'success',
                    confirmButtonText: 'Selesai',
                    allowOutsideClick: false
                }).then(() => {
                    window.location.reload(); // Atau redirect ke dashboard member
                });
            } else if (res.status_bayar === 'EXPIRED') {
                clearInterval(interval);
                Swal.fire('Dibatalkan', 'Pembayaran QRIS telah Expired.', 'error');
            }
        }, 5000);
    }
</script>
</body>
</html>
