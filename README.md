# Weebs Stable API

Versi backend Node.js yang lebih stabil dan kompatibel dengan endpoint `Weebs_Scraper`:

- `/api/anoboy`
- `/api/anoboy/:param`
- `/api/komiku`
- `/api/komiku/:param`
- `/api/komiku/chapter/:param`
- `/api/komikcast`
- `/api/komikcast/:param`
- `/api/komikcast/chapter/:param/:chapter`
- `/api/proxy?url=...`
- `/health`
- `/api/cache/stats`
- `/api/cache/clear?token=ADMIN_TOKEN`

Fitur tambahan:

- cache memory + file JSON
- stale cache: kalau source error, data lama tetap bisa dipakai
- timeout dan retry request
- fallback domain untuk Anoboy dan referer Komikcast
- proxy image/video yang lebih aman
- rate limit ringan supaya API tidak mudah jebol
- PHP client helper untuk cPanel

> Gunakan hanya untuk source yang kamu punya izin akses/distribusi. Scraper bisa berubah sewaktu-waktu jika struktur web sumber berubah.

---

## 1. Jalankan lokal di Termux / VPS

```bash
npm install
cp .env.example .env
nano .env
npm start
```

Tes:

```bash
curl http://localhost:3000/health
curl http://localhost:3000/api/komiku
curl http://localhost:3000/api/komikcast
curl "http://localhost:3000/api/anoboy?s=one%20piece"
```

---

## 2. Env penting

```env
PORT=3000
ADMIN_TOKEN=ubah-token-ini
CACHE_DISK=true
CACHE_DIR=./cache
REQUEST_TIMEOUT_MS=15000
REQUEST_RETRIES=2

ANOBOY_LINK=https://domain-anoboy-aktif.com
KOMIKU_BASE=https://api.komiku.org
KOMIKU_REFERER=https://komiku.org/
KOMIKCAST_API=https://be.komikcast.cc
KOMIKCAST_LINK=https://komikcast.cz
```

Kalau Anoboy punya beberapa domain fallback:

```env
ANOBOY_LINKS=https://domain1.com,https://domain2.com
```

Kalau Komikcast kena 403 karena IP hosting diblokir:

```env
KOMIKCAST_PROXY=http://username:password@proxy-host:proxy-port
```

---

## 3. Deploy ke Render

1. Upload folder ini ke GitHub repo kamu.
2. Buka Render.
3. New Web Service.
4. Pilih repo.
5. Build Command:

```bash
npm install
```

6. Start Command:

```bash
npm start
```

7. Health Check Path:

```txt
/health
```

8. Isi Environment Variables dari `.env.example`.

Saran: pakai Render Starter/Paid agar tidak sleep. Render Free bisa lambat karena cold start.

---

## 4. Deploy ke VPS Ubuntu

```bash
sudo apt update
sudo apt install -y nodejs npm nginx
npm install -g pm2

cd /var/www/weebs-stable-api
npm install
cp .env.example .env
nano .env
pm2 start server.js --name weebs-api
pm2 save
pm2 startup
```

Nginx reverse proxy contoh:

```nginx
server {
    server_name api.domainkamu.com;

    location / {
        proxy_pass http://127.0.0.1:3000;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }
}
```

Aktifkan SSL:

```bash
sudo apt install -y certbot python3-certbot-nginx
sudo certbot --nginx -d api.domainkamu.com
```

---

## 5. Pakai dari cPanel PHP

Upload file ini:

```txt
php-client/weebs-api-client.php
```

Edit bagian:

```php
$WEEBS_API_BASES = [
    'https://api-domain-kamu.com',
    'https://api-backup-kamu.com'
];
```

Contoh pakai:

```php
require_once __DIR__ . '/weebs-api-client.php';
$data = weebs_komiku_latest(1);
print_r($data);
```

---

## 6. Endpoint contoh

```txt
GET /health
GET /api/anoboy
GET /api/anoboy?s=kaguya
GET /api/anoboy/2022~12~bleach-sennen-kessen-hen-episode-9~

GET /api/komiku
GET /api/komiku?s=Kaguya
GET /api/komiku/{slug}
GET /api/komiku/chapter/{chapter-slug}

GET /api/komikcast
GET /api/komikcast?s=Kaguya
GET /api/komikcast/{slug}
GET /api/komikcast/chapter/{slug}/{chapter}

GET /api/proxy?url=https%3A%2F%2Fexample.com%2Fimage.jpg
```

---

## 7. Bersihkan cache

```bash
curl "https://api-domain-kamu.com/api/cache/clear?token=ISI_ADMIN_TOKEN"
```

Atau lihat statistik cache:

```bash
curl https://api-domain-kamu.com/api/cache/stats
```
