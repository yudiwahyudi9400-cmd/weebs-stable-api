const cheerio = require('cheerio');
const { getText } = require('../lib/http');
const { withCache } = require('../lib/cache');
const { envList, trimSlash } = require('../lib/env');
const { routeBase, ensureAbsolute, wrapProxy, encodeAnoboyParam, decodeAnoboyParam } = require('../lib/url');

function sourceList() {
  const fallback = process.env.ANOBOY_LINK ? [process.env.ANOBOY_LINK] : ['https://ww1.anoboy.app'];
  return envList('ANOBOY_LINKS', fallback).map(trimSlash);
}

function clean(text) {
  return String(text || '').replace(/\s+/g, ' ').trim();
}

async function fetchFromAnoboy(pathOrQuery = '/') {
  let lastError;
  for (const base of sourceList()) {
    try {
      const url = pathOrQuery.startsWith('http') ? pathOrQuery : `${base}${pathOrQuery.startsWith('/') ? '' : '/'}${pathOrQuery}`;
      const html = await getText(url, { headers: { Referer: `${base}/`, Origin: base } });
      return { html, base, url };
    } catch (err) {
      lastError = err;
    }
  }
  throw lastError;
}

function pickTitle($, el) {
  const $el = $(el);
  return clean(
    $el.find('h2').first().text() ||
    $el.find('h3').first().text() ||
    $el.find('.entry-title').first().text() ||
    $el.find('.title').first().text() ||
    $el.find('img').attr('alt') ||
    $el.find('a').first().text()
  );
}

function parseList(html, req, sourceBase) {
  const $ = cheerio.load(html);
  const base = routeBase(req);
  const seen = new Set();
  const data = [];

  const selectors = [
    'article', '.post', '.postbody', '.home_index .listupd .bs', '.listupd .bs', '.amv', '.column-content', '.entry', '.item', '.thumb', '.venz ul li', '.rapi ul li'
  ].join(',');

  $(selectors).each((i, el) => {
    const $el = $(el);
    const href = $el.find('a').first().attr('href') || $el.attr('href');
    if (!href) return;
    const absolute = ensureAbsolute(href, sourceBase);
    const param = encodeAnoboyParam(absolute);
    if (!param || seen.has(param)) return;
    const title = pickTitle($, el);
    if (!title || title.length < 2) return;
    const img = $el.find('img').attr('data-src') || $el.find('img').attr('data-lazy-src') || $el.find('img').attr('src');
    const episode = clean($el.find('.epx,.episode,.bt,.eps').first().text());
    const release = clean($el.find('.date,.time,.posted-on').first().text());
    seen.add(param);
    data.push({
      title,
      episode: episode || null,
      release: release || null,
      thumbnail: wrapProxy(ensureAbsolute(img, sourceBase), req, sourceBase),
      param,
      detail_url: `${base}/${param}`,
      source_url: absolute,
    });
  });

  if (data.length === 0) {
    $('a').each((i, el) => {
      const href = $(el).attr('href') || '';
      const text = clean($(el).text());
      if (!href || !text || text.length < 4) return;
      if (!/(episode|batch|anime|sub|indo|nonton)/i.test(`${href} ${text}`)) return;
      const absolute = ensureAbsolute(href, sourceBase);
      const param = encodeAnoboyParam(absolute);
      if (!param || seen.has(param)) return;
      seen.add(param);
      data.push({ title: text, thumbnail: null, param, detail_url: `${base}/${param}`, source_url: absolute });
    });
  }

  return data.slice(0, 40);
}

async function latest(req) {
  const page = Number(req.query.page || 1);
  const keyword = req.query.s || req.query.q || '';
  const key = `anoboy:list:${page}:${keyword}`;

  return withCache(key, keyword ? 300 : 600, async () => {
    let path = '/';
    if (keyword) path = `/?s=${encodeURIComponent(keyword)}`;
    else if (page > 1) path = `/page/${page}/`;

    const { html, base: sourceBase } = await fetchFromAnoboy(path);
    const data = parseList(html, req, sourceBase);
    const apiBase = routeBase(req);

    return {
      status: true,
      source: 'anoboy',
      source_base: sourceBase,
      next_page: `${apiBase}?${keyword ? `s=${encodeURIComponent(keyword)}&` : ''}page=${page + 1}`,
      prev_page: page > 1 ? `${apiBase}?${keyword ? `s=${encodeURIComponent(keyword)}&` : ''}page=${page - 1}` : null,
      data,
    };
  });
}

function extractStreams($, req, sourceBase) {
  const streams = [];
  const push = (label, rawUrl, type = 'iframe') => {
    const link = ensureAbsolute(rawUrl, sourceBase);
    if (!link || !/^https?:\/\//i.test(link)) return;
    if (streams.some((s) => s.link === link)) return;
    streams.push({
      server: label || `Server ${streams.length + 1}`,
      type,
      link,
      proxy_link: wrapProxy(link, req, sourceBase),
    });
  };

  $('iframe').each((i, el) => push($(el).attr('title') || `Iframe ${i + 1}`, $(el).attr('src'), 'iframe'));
  $('video source, source').each((i, el) => push($(el).attr('res') || $(el).attr('label') || `Video ${i + 1}`, $(el).attr('src'), 'video'));
  $('a').each((i, el) => {
    const href = $(el).attr('href') || '';
    const text = clean($(el).text()) || `Link ${i + 1}`;
    if (/(mp4|m3u8|embed|stream|drive|blogger|dood|streamtape|filemoon|pixeldrain|kraken|sendvid|sibnet|ok\.ru)/i.test(href)) {
      push(text, href, /mp4|m3u8/i.test(href) ? 'video' : 'iframe');
    }
  });

  return streams;
}

function extractEpisodes($, req, sourceBase) {
  const base = routeBase(req);
  const seen = new Set();
  const episodes = [];
  $('a').each((i, el) => {
    const href = $(el).attr('href') || '';
    const text = clean($(el).text());
    if (!href || !text) return;
    if (!/(episode|eps|batch|ova|movie|sub|indo)/i.test(`${href} ${text}`)) return;
    const absolute = ensureAbsolute(href, sourceBase);
    const param = encodeAnoboyParam(absolute);
    if (!param || seen.has(param)) return;
    seen.add(param);
    episodes.push({ title: text, param, detail_url: `${base}/${param}`, source_url: absolute });
  });
  return episodes.slice(0, 200);
}

async function detail(req) {
  const param = req.params.param;
  const decoded = decodeAnoboyParam(param);
  const key = `anoboy:detail:${decoded}`;

  return withCache(key, 1800, async () => {
    const { html, base: sourceBase, url } = await fetchFromAnoboy(`/${decoded}/`);
    const $ = cheerio.load(html);
    const title = clean($('h1').first().text() || $('.entry-title').first().text() || $('title').text());
    const poster = $('.entry-content img, article img, .thumb img, .post img').first().attr('data-src') || $('.entry-content img, article img, .thumb img, .post img').first().attr('src');
    const synopsis = clean($('.sinopsis, .synopsis, .entry-content p, article p').first().text());

    const genre = [];
    $('a[rel="tag"], .genre a, .genres a').each((i, el) => {
      const g = clean($(el).text());
      if (g) genre.push(g);
    });

    return {
      status: true,
      source: 'anoboy',
      source_base: sourceBase,
      data: {
        title,
        param,
        source_url: url,
        thumbnail: wrapProxy(ensureAbsolute(poster, sourceBase), req, sourceBase),
        synopsis,
        genre: [...new Set(genre)],
        streams: extractStreams($, req, sourceBase),
        episodes: extractEpisodes($, req, sourceBase),
      },
    };
  });
}

module.exports = { latest, detail };
