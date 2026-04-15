<?php 
require_once '../config/api.php'; 
// Di *real world*, di sini Anda perlu validasi authorization
// if(!userIsLoggedIn() || $_SESSION['role'] !== 'panitia') die('Forbidden');
?>
<!DOCTYPE html>
<html lang="id">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no">
    <title>Scanner Absensi Panitia</title>
    <!-- Tailwind -->
    <script src="https://cdn.tailwindcss.com"></script>
    <!-- HTML5 Qrcode Library -->
    <script src="https://unpkg.com/html5-qrcode" type="text/javascript"></script>
    <!-- SweetAlert2 -->
    <script src="https://cdn.jsdelivr.net/npm/sweetalert2@11"></script>
</head>
<body class="bg-gray-900 text-white min-h-screen flex flex-col items-center pb-10">

<!-- Header Modern -->
<header class="w-full bg-gray-800 p-4 shadow-md flex items-center justify-between sticky top-0 z-50">
    <div class="flex items-center gap-3">
        <div class="w-10 h-10 bg-green-500 rounded-full flex items-center justify-center shadow-lg shadow-green-500/30">
            <svg class="w-6 h-6 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 4v16m8-8H4"></path></svg>
        </div>
        <div>
            <h1 class="font-bold text-lg leading-tight">Pos Absensi</h1>
            <p class="text-xs text-gray-400">Scan E-Ticket Peserta</p>
        </div>
    </div>
</header>

<main class="w-full max-w-md p-4 mt-4 flex flex-col flex-1">
    
    <!-- Camera Reader Box -->
    <div class="bg-black border-2 border-dashed border-gray-700 rounded-2xl overflow-hidden shadow-2xl relative" style="min-height: 350px;">
        <!-- Container Scanner -->
        <div id="reader" class="w-full h-full"></div>
        <div id="overlayText" class="absolute inset-0 flex items-center justify-center text-gray-400 font-medium pointer-events-none z-10 hidden bg-black/80">
            Mohon Tunggu...
        </div>
    </div>
    
    <div class="mt-6 text-center text-sm text-gray-400">
        <p>Arahkan kode QR peserta ke kotak pemindai.</p>
        <p>Sistem akan memverifikasi pembayaran secara otomatis.</p>
    </div>

    <!-- Tombol Reset / Lanjut (Awalnya Sembunyi) -->
    <button id="resetBtn" class="hidden mt-auto mb-4 w-full py-4 bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 text-white rounded-xl font-bold uppercase tracking-wider shadow-lg shadow-blue-500/30 transition-all active:scale-95">
        Scan Tiket Berikutnya &rarr;
    </button>
</main>

<script>
    const readerElement = document.getElementById("reader");
    const overlay = document.getElementById('overlayText');
    const resetBtn = document.getElementById('resetBtn');
    
    // Inisialisasi konfigurasi scanner kamera (Mendukung Kamera Belakang)
    const html5QrcodeScanner = new Html5QrcodeScanner(
        "reader", 
        { 
            fps: 10, 
            qrbox: { width: 250, height: 250 }, 
            aspectRatio: 1.0,
            showTorchButtonIfSupported: true // Fitur nyalakan senter HP
        }, 
        /* verbose= */ false
    );

    async function onScanSuccess(decodedText, decodedResult) {
        // Hentikan tangkapan kamera agar tidak terscan 2x
        html5QrcodeScanner.pause();
        overlay.classList.remove('hidden');

        try {
            // Hit Backend Node.js endpoint yg ada pengecekan Event ID & Order ID (TBD)
            const res = await fetchAPI('/scanner/validate', 'POST', { qris_order_id: decodedText });
            
            overlay.classList.add('hidden');

            if (res.success && res.status_hadir === 'PRESENT') {
                // UI Sukses
                Swal.fire({
                    icon: 'success',
                    title: 'LUNAS & VALID!',
                    html: `<b>${res.participant_name}</b><br/>Telah diverifikasi hadir.`,
                    confirmButtonColor: '#10b981',
                    confirmButtonText: 'Oke',
                    allowOutsideClick: false
                });
            } else {
                // UI Gagal (Tolak karena belum lunas/Sudah pernah absen)
                Swal.fire({
                    icon: 'error',
                    title: 'TIKET DITOLAK',
                    text: res.message || 'Pembayaran belum diselesaikan atau QR Tidak Valid.',
                    confirmButtonColor: '#ef4444',
                    confirmButtonText: 'Tutup',
                    allowOutsideClick: false
                });
            }
        } catch (err) {
            overlay.classList.add('hidden');
            Swal.fire('Error', 'Sistem Backend Node.js tidak merespon!', 'error');
        }

        // Tampilkan tombol untuk melanjutkan
        resetBtn.classList.remove('hidden');
    }

    function onScanFailure(error) {
        // Terus berjalan membaca frame per frame
    }

    // Mulai Scanner
    html5QrcodeScanner.render(onScanSuccess, onScanFailure);

    // Meneruskan scanner setelah modal alert ditutup
    resetBtn.addEventListener('click', () => {
        resetBtn.classList.add('hidden');
        html5QrcodeScanner.resume(); // Kamera menyala lagi
    });
</script>

<style>
    /* Styling override untuk merapihkan library html5-qrcode bawaan ke gaya Tailwind */
    #reader { border: none !important; }
    #reader__scan_region { background-color: #000; }
    #reader button {
        background-color: #374151; color: white; padding: 8px 16px; border-radius: 8px; margin: 5px; font-size: 14px;
        transition: 0.2s; cursor: pointer; border: 1px solid #4B5563;
    }
    #reader button:hover { background-color: #4B5563; }
    #reader a { color: #10b981; }
</style>
</body>
</html>
