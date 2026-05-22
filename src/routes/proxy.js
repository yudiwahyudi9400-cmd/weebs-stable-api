const router = require('express').Router();
const { request, buildHeaders } = require('../lib/http');

function isSafeTarget(urlString) {
  try {
    const url = new URL(urlString);
    const hostname = url.hostname.toLowerCase();
    const blocked = [
      /^localhost$/,
      /^127\./,
      /^10\./,
      /^0\./,
      /^169\.254\./,
      /^192\.168\./,
      /^172\.(1[6-9]|2[0-9]|3[0-1])\./,
      /^::1$/,
      /^fc00:/,
      /^fe80:/,
    ];
    return ['http:', 'https:'].includes(url.protocol) && !blocked.some((rx) => rx.test(hostname));
  } catch (e) {
    return false;
  }
}

router.get('/', async (req, res) => {
  const url = req.query.url;
  if (!url || !isSafeTarget(url)) {
    return res.status(400).json({ status: false, error: 'URL proxy tidak valid atau tidak aman.' });
  }

  try {
    const target = new URL(url);
    const referer = req.query.referer || `${target.origin}/`;
    const upstream = await request(url, {
      responseType: 'stream',
      timeout: Number(process.env.PROXY_TIMEOUT_MS || process.env.REQUEST_TIMEOUT_MS || 20000),
      headers: buildHeaders({ Referer: referer, Origin: target.origin }),
    });

    res.setHeader('Content-Type', upstream.headers['content-type'] || 'application/octet-stream');
    if (upstream.headers['content-length']) res.setHeader('Content-Length', upstream.headers['content-length']);
    res.setHeader('Cache-Control', 'public, max-age=86400, stale-while-revalidate=604800');
    upstream.data.pipe(res);
  } catch (err) {
    res.status(err.status || 502).json({ status: false, error: `Proxy gagal: ${err.message}` });
  }
});

module.exports = router;
