<?php
session_start();

// BASE_URL Node.js API (Ubah jika server backend Node.js Anda bukan di localhost:3000)
define('API_BASE_URL', 'http://localhost:3000/api');

// Contoh fungsi helper cek login panitia/user
function userIsLoggedIn() {
    return isset($_SESSION['user_id']);
}
?>
<!-- Inject Helper JS ke seluruh template yang meng-include file ini -->
<script>
    const API_BASE_URL = "<?= API_BASE_URL ?>";
    
    // Helper function untuk Fetch API ke Node.js Backend
    async function fetchAPI(endpoint, method = 'GET', bodyData = null) {
        let options = {
            method: method,
            headers: {
                'Content-Type': 'application/json',
                // Aktifkan baris di bawah jika sudah implementasi JWT di localStorage
                // 'Authorization': 'Bearer ' + localStorage.getItem('token') 
            }
        };
        if (bodyData) options.body = JSON.stringify(bodyData);
        
        try {
            const response = await fetch(API_BASE_URL + endpoint, options);
            return await response.json();
        } catch (error) {
            console.error("Terjadi masalah saat request ke API:", error);
            return { error: true, message: "Koneksi ke backend gagal!" };
        }
    }
</script>
