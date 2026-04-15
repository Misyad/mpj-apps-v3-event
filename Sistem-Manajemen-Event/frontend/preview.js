const http = require('http');
const fs = require('fs');
const path = require('path');

http.createServer((req, res) => {
    let filePath = req.url;
    if (filePath === '/') filePath = '/views/checkout.php';
    
    const fullPath = path.join(__dirname, filePath);

    fs.readFile(fullPath, 'utf8', (err, data) => {
        if (err) {
            res.writeHead(404);
            res.end("File Not Found");
            return;
        }
        res.writeHead(200, { 'Content-Type': 'text/html' });
        
        if (fullPath.endsWith('.php')) {
            // Karena PHP tidak ada di sistem Anda, ini adalah trik untuk merender PHP menjadi HTML statis sementara waktu
            
            // Baca file API config
            let apiHtml = "";
            try {
                const apiPhp = fs.readFileSync(path.join(__dirname, 'config/api.php'), 'utf8');
                apiHtml = apiPhp.replace(/<\?php[\s\S]*?\?>/g, '') // Hapus block PHP
                               .replace(/<\?= API_BASE_URL \?>/g, 'http://localhost:3000/api');
            } catch(e) {}

            // Hapus require PHP dan inject script helpernya
            data = data.replace(/<\?php require_once '\.\.\/config\/api\.php'; \?>/g, apiHtml);
            // Hapus blok komentar/auth php di atas file scanner
            data = data.replace(/<\?php[\s\S]*?\?>/gi, '');
        }
        
        res.end(data);
    });
}).listen(8081, () => {
    console.log('Preview Server UI Frontend berjalan di http://localhost:8081');
    console.log(' - Buka: http://localhost:8081/views/checkout.php');
    console.log(' - Buka: http://localhost:8081/views/scanner.php');
});
