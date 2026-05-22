function publicOrigin(req) {
  return (process.env.PUBLIC_BASE_URL || `${req.protocol}://${req.get('host')}`).replace(/\/$/, '');
}

function routeBase(req) {
  return `${publicOrigin(req)}${req.baseUrl}`.replace(/\/$/, '');
}

function ensureAbsolute(url, base) {
  if (!url) return null;
  if (url.startsWith('//')) return `https:${url}`;
  if (url.startsWith('http://') || url.startsWith('https://')) return url;
  try { return new URL(url, base).toString(); } catch (e) { return url; }
}

function wrapProxy(url, req, referer = '') {
  if (!url) return null;
  if (!/^https?:\/\//i.test(url)) return url;
  const base = publicOrigin(req);
  const qp = new URLSearchParams({ url });
  if (referer) qp.set('referer', referer);
  return `${base}/api/proxy?${qp.toString()}`;
}

function wrapArrayProxy(urls, req, referer = '') {
  return (Array.isArray(urls) ? urls : [])
    .map((url) => wrapProxy(url, req, referer))
    .filter(Boolean);
}

function encodeAnoboyParam(urlOrPath) {
  if (!urlOrPath) return '';
  let path = urlOrPath;
  try { path = new URL(urlOrPath).pathname; } catch (e) {}
  path = path.replace(/^\/+|\/+$/g, '');
  return path ? path.split('/').join('~') + '~' : '';
}

function decodeAnoboyParam(param) {
  return String(param || '').replace(/~/g, '/').replace(/^\/+|\/+$/g, '');
}

function lastPathSegment(url) {
  if (!url) return '';
  try {
    return new URL(url).pathname.split('/').filter(Boolean).pop() || '';
  } catch (e) {
    return String(url).split('/').filter(Boolean).pop() || '';
  }
}

module.exports = {
  publicOrigin,
  routeBase,
  ensureAbsolute,
  wrapProxy,
  wrapArrayProxy,
  encodeAnoboyParam,
  decodeAnoboyParam,
  lastPathSegment,
};
