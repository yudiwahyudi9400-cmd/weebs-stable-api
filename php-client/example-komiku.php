<?php
require_once __DIR__ . '/weebs-api-client.php';

$page = isset($_GET['page']) ? max(1, intval($_GET['page'])) : 1;
$q = isset($_GET['s']) ? trim($_GET['s']) : '';
$result = weebs_komiku_latest($page, $q);
?><!doctype html>
<html lang="id">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Contoh Komiku</title>
  <style>
    body{font-family:Arial,sans-serif;background:#0f1115;color:#fff;margin:0;padding:20px}.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:14px}.card{background:#181b22;border:1px solid #252a35;border-radius:10px;padding:10px}img{width:100%;height:210px;object-fit:cover;border-radius:8px}.title{font-weight:700;font-size:14px;margin-top:8px}a{color:#fff;text-decoration:none}form{margin-bottom:18px}input,button{padding:10px;border-radius:8px;border:0}button{background:#e50914;color:#fff}
  </style>
</head>
<body>
  <h1>Contoh Komiku API</h1>
  <form method="get">
    <input name="s" placeholder="Cari manga..." value="<?= htmlspecialchars($q) ?>">
    <button>Cari</button>
  </form>

  <?php if (empty($result['data'])): ?>
    <p>Data tidak ada / API gagal.</p>
    <pre><?= htmlspecialchars(json_encode($result, JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES)) ?></pre>
  <?php else: ?>
    <div class="grid">
      <?php foreach ($result['data'] as $item): ?>
        <a class="card" href="<?= htmlspecialchars($item['detail_url'] ?? '#') ?>">
          <?php if (!empty($item['thumbnail'])): ?><img src="<?= htmlspecialchars($item['thumbnail']) ?>" alt=""><?php endif; ?>
          <div class="title"><?= htmlspecialchars($item['title'] ?? '-') ?></div>
          <small><?= htmlspecialchars($item['latest_chapter'] ?? '') ?></small>
        </a>
      <?php endforeach; ?>
    </div>
  <?php endif; ?>
</body>
</html>
