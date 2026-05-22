<?php
/**
 * Weebs Stable API PHP Client
 * Upload file ini ke cPanel, lalu include dari website kamu.
 */

$WEEBS_API_BASES = [
    'https://api-domain-kamu.com',
    // 'https://api-backup-kamu.com',
    // 'https://weeb-scraper.onrender.com', // hanya fallback terakhir, jangan utama
];

function weebs_api_get($path, $query = [], $timeout = 10) {
    global $WEEBS_API_BASES;

    $path = '/' . ltrim($path, '/');
    $qs = !empty($query) ? ('?' . http_build_query($query)) : '';

    foreach ($WEEBS_API_BASES as $base) {
        $url = rtrim($base, '/') . $path . $qs;

        $ch = curl_init($url);
        curl_setopt_array($ch, [
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_FOLLOWLOCATION => true,
            CURLOPT_CONNECTTIMEOUT => $timeout,
            CURLOPT_TIMEOUT => $timeout,
            CURLOPT_SSL_VERIFYPEER => true,
            CURLOPT_HTTPHEADER => [
                'Accept: application/json',
                'User-Agent: PinkyWeb/1.0 (+cPanel PHP)'
            ],
        ]);

        $body = curl_exec($ch);
        $code = curl_getinfo($ch, CURLINFO_HTTP_CODE);
        $err = curl_error($ch);
        curl_close($ch);

        if ($body !== false && $code >= 200 && $code < 300) {
            $json = json_decode($body, true);
            if (json_last_error() === JSON_ERROR_NONE) {
                return $json;
            }
        }

        error_log("Weebs API failed: {$url} HTTP {$code} {$err}");
    }

    return [
        'status' => false,
        'error' => 'Semua API gagal diakses. Coba beberapa saat lagi.'
    ];
}

function weebs_anoboy_latest($page = 1, $search = '') {
    return weebs_api_get('/api/anoboy', array_filter(['page' => $page, 's' => $search]));
}

function weebs_anoboy_detail($param) {
    return weebs_api_get('/api/anoboy/' . rawurlencode($param));
}

function weebs_komiku_latest($page = 1, $search = '', $tag = 'hot') {
    return weebs_api_get('/api/komiku', array_filter(['page' => $page, 's' => $search, 'tag' => $tag]));
}

function weebs_komiku_detail($param) {
    return weebs_api_get('/api/komiku/' . rawurlencode($param));
}

function weebs_komiku_chapter($param) {
    return weebs_api_get('/api/komiku/chapter/' . rawurlencode($param));
}

function weebs_komikcast_latest($page = 1, $search = '') {
    return weebs_api_get('/api/komikcast', array_filter(['page' => $page, 's' => $search]));
}

function weebs_komikcast_detail($param) {
    return weebs_api_get('/api/komikcast/' . rawurlencode($param));
}

function weebs_komikcast_chapter($param, $chapter) {
    return weebs_api_get('/api/komikcast/chapter/' . rawurlencode($param) . '/' . rawurlencode($chapter));
}
