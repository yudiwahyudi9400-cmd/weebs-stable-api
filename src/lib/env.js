function envList(name, fallback = []) {
  const raw = process.env[name];
  if (!raw) return fallback;
  return raw.split(/[|,]/).map((s) => s.trim()).filter(Boolean);
}

function envNumber(name, fallback) {
  const n = Number(process.env[name]);
  return Number.isFinite(n) && n > 0 ? n : fallback;
}

function trimSlash(url) {
  return String(url || '').replace(/\/+$/, '');
}

module.exports = { envList, envNumber, trimSlash };
