const axios = require('axios');
const { envNumber } = require('./env');

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function proxyFromEnv(value) {
  if (!value) return false;
  try {
    const u = new URL(value);
    const proxy = {
      protocol: u.protocol.replace(':', ''),
      host: u.hostname,
      port: Number(u.port),
    };
    if (u.username || u.password) {
      proxy.auth = {
        username: decodeURIComponent(u.username),
        password: decodeURIComponent(u.password),
      };
    }
    return proxy;
  } catch (e) {
    return false;
  }
}

function buildHeaders(extra = {}) {
  return {
    'User-Agent': process.env.USER_AGENT || 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36',
    Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,application/json;q=0.8,*/*;q=0.7',
    'Accept-Language': 'id-ID,id;q=0.9,en-US;q=0.8,en;q=0.7',
    ...extra,
  };
}

async function request(url, options = {}) {
  const timeout = options.timeout || envNumber('REQUEST_TIMEOUT_MS', 15000);
  const retries = options.retries ?? envNumber('REQUEST_RETRIES', 2);
  const retryDelay = options.retryDelay ?? envNumber('REQUEST_RETRY_DELAY_MS', 900);
  const method = options.method || 'GET';

  let lastError;
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      const response = await axios({
        url,
        method,
        data: options.data,
        responseType: options.responseType || 'text',
        timeout,
        maxRedirects: 5,
        validateStatus: (status) => status >= 200 && status < 500,
        proxy: options.proxy === undefined ? false : options.proxy,
        headers: buildHeaders(options.headers),
      });

      if (response.status >= 400) {
        const error = new Error(`HTTP ${response.status} from source`);
        error.status = response.status;
        error.data = response.data;
        throw error;
      }
      return response;
    } catch (err) {
      lastError = err;
      const status = err.status || err.response?.status;
      const canRetry = attempt < retries && (!status || status >= 429 || status === 403);
      if (!canRetry) break;
      await sleep(retryDelay * (attempt + 1));
    }
  }
  throw lastError;
}

async function getText(url, options = {}) {
  const res = await request(url, { ...options, responseType: 'text' });
  return res.data;
}

async function getJson(url, options = {}) {
  const res = await request(url, { ...options, responseType: 'json' });
  return res.data;
}

module.exports = { request, getText, getJson, buildHeaders, proxyFromEnv };
