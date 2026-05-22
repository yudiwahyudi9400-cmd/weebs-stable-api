const { envNumber } = require('./env');

function rateLimit() {
  const windowMs = envNumber('RATE_LIMIT_WINDOW_MS', 60000);
  const max = envNumber('RATE_LIMIT_MAX', 180);
  const buckets = new Map();

  setInterval(() => buckets.clear(), windowMs).unref();

  return (req, res, next) => {
    const ip = req.ip || req.headers['x-forwarded-for'] || 'unknown';
    const bucket = buckets.get(ip) || { count: 0, reset: Date.now() + windowMs };
    bucket.count += 1;
    buckets.set(ip, bucket);
    res.setHeader('X-RateLimit-Limit', max);
    res.setHeader('X-RateLimit-Remaining', Math.max(0, max - bucket.count));
    if (bucket.count > max) {
      return res.status(429).json({ status: false, error: 'Terlalu banyak request. Coba lagi sebentar.' });
    }
    next();
  };
}

module.exports = { rateLimit };
