const express = require('express');
const morgan = require('morgan');
const cors = require('cors');
const compression = require('compression');

const { rateLimit } = require('./lib/rateLimit');
const { cache } = require('./lib/cache');

function createApp() {
  const app = express();

  app.set('trust proxy', true);
  app.use(cors({ origin: '*', methods: ['GET', 'POST', 'DELETE', 'OPTIONS'] }));
  app.use(compression());
  app.use(express.json({ limit: '1mb' }));
  app.use(express.urlencoded({ extended: true }));
  app.use(morgan(process.env.NODE_ENV === 'production' ? 'combined' : 'dev'));
  app.use(rateLimit());

  app.get('/', (req, res) => {
    res.json({
      status: true,
      name: 'Weebs Stable API',
      version: '2.0.0',
      message: 'API hidup. Gunakan /health, /api/anoboy, /api/komiku, /api/komikcast.',
      endpoints: {
        health: `${publicOrigin(req)}/health`,
        anoboy: `${publicOrigin(req)}/api/anoboy`,
        komiku: `${publicOrigin(req)}/api/komiku`,
        komikcast: `${publicOrigin(req)}/api/komikcast`,
        proxy: `${publicOrigin(req)}/api/proxy?url=...`,
      },
    });
  });

  app.get('/health', (req, res) => {
    res.json({
      status: true,
      code: 200,
      uptime: process.uptime(),
      timestamp: new Date().toISOString(),
      cache: cache.stats(),
    });
  });

  app.get('/api/cache/stats', (req, res) => {
    res.json({ status: true, data: cache.stats() });
  });

  app.all('/api/cache/clear', (req, res) => {
    const token = req.query.token || req.headers['x-admin-token'];
    if (process.env.ADMIN_TOKEN && token !== process.env.ADMIN_TOKEN) {
      return res.status(401).json({ status: false, error: 'Unauthorized. Kirim ?token=ADMIN_TOKEN atau header x-admin-token.' });
    }
    const result = cache.clear();
    res.json({ status: true, message: 'Cache cleared', data: result });
  });

  app.use('/api/anoboy', require('./routes/anoboy'));
  app.use('/api/komiku', require('./routes/komiku'));
  app.use('/api/komikcast', require('./routes/komikcast'));
  app.use('/api/proxy', require('./routes/proxy'));

  app.use((req, res) => {
    res.status(404).json({ status: false, code: 404, error: 'Endpoint tidak ditemukan' });
  });

  app.use((err, req, res, next) => {
    console.error('[UnhandledError]', err);
    res.status(err.status || 500).json({
      status: false,
      code: err.status || 500,
      error: err.message || 'Internal Server Error',
    });
  });

  return app;
}

function publicOrigin(req) {
  return (process.env.PUBLIC_BASE_URL || `${req.protocol}://${req.get('host')}`).replace(/\/$/, '');
}

module.exports = { createApp, publicOrigin };
