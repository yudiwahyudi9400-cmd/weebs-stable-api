const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { envNumber } = require('./env');

class CacheStore {
  constructor() {
    this.memory = new Map();
    this.cacheDir = process.env.CACHE_DIR || path.join(process.cwd(), 'cache');
    this.useDisk = String(process.env.CACHE_DISK || 'true') !== 'false';
    this.defaultTtl = envNumber('CACHE_DEFAULT_TTL_SECONDS', 600) * 1000;
    this.staleTtl = envNumber('CACHE_STALE_SECONDS', 86400) * 1000;
    this.hits = 0;
    this.misses = 0;
    this.staleHits = 0;
    if (this.useDisk) fs.mkdirSync(this.cacheDir, { recursive: true });
  }

  safeKey(key) {
    return crypto.createHash('sha1').update(String(key)).digest('hex');
  }

  filePath(key) {
    return path.join(this.cacheDir, `${this.safeKey(key)}.json`);
  }

  getRecord(key) {
    const now = Date.now();
    let record = this.memory.get(key);
    if (!record && this.useDisk) {
      try {
        record = JSON.parse(fs.readFileSync(this.filePath(key), 'utf8'));
        this.memory.set(key, record);
      } catch (e) {}
    }
    if (!record) return null;
    record.age_ms = now - record.created_at;
    return record;
  }

  getFresh(key) {
    const record = this.getRecord(key);
    if (!record) {
      this.misses++;
      return null;
    }
    if (Date.now() <= record.expires_at) {
      this.hits++;
      return record;
    }
    this.misses++;
    return null;
  }

  getStale(key) {
    const record = this.getRecord(key);
    if (!record) return null;
    if (Date.now() <= record.stale_until) {
      this.staleHits++;
      return record;
    }
    return null;
  }

  set(key, data, ttlMs = this.defaultTtl) {
    const now = Date.now();
    const record = {
      key,
      created_at: now,
      expires_at: now + ttlMs,
      stale_until: now + ttlMs + this.staleTtl,
      ttl_ms: ttlMs,
      data,
    };
    this.memory.set(key, record);
    if (this.useDisk) {
      try { fs.writeFileSync(this.filePath(key), JSON.stringify(record)); } catch (e) {}
    }
    return record;
  }

  clear() {
    const memoryCount = this.memory.size;
    this.memory.clear();
    let fileCount = 0;
    if (this.useDisk) {
      try {
        for (const file of fs.readdirSync(this.cacheDir)) {
          if (file.endsWith('.json')) {
            fs.unlinkSync(path.join(this.cacheDir, file));
            fileCount++;
          }
        }
      } catch (e) {}
    }
    return { memory: memoryCount, files: fileCount };
  }

  stats() {
    let files = 0;
    if (this.useDisk) {
      try { files = fs.readdirSync(this.cacheDir).filter((f) => f.endsWith('.json')).length; } catch (e) {}
    }
    return {
      memory_items: this.memory.size,
      disk_items: files,
      hits: this.hits,
      misses: this.misses,
      stale_hits: this.staleHits,
      disk_enabled: this.useDisk,
      cache_dir: this.cacheDir,
    };
  }
}

const cache = new CacheStore();

async function withCache(key, ttlSeconds, loader) {
  const fresh = cache.getFresh(key);
  if (fresh) {
    return { ...fresh.data, _cache: { status: 'hit', age_ms: fresh.age_ms } };
  }

  try {
    const data = await loader();
    cache.set(key, data, ttlSeconds * 1000);
    return { ...data, _cache: { status: 'miss', saved: true } };
  } catch (err) {
    const stale = cache.getStale(key);
    if (stale) {
      return {
        ...stale.data,
        _cache: { status: 'stale', age_ms: Date.now() - stale.created_at },
        warning: `Source error, memakai cache lama: ${err.message}`,
      };
    }
    throw err;
  }
}

module.exports = { cache, withCache };
