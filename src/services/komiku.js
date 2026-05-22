const cheerio = require('cheerio');
const { getText } = require('../lib/http');
const { withCache } = require('../lib/cache');
const { trimSlash } = require('../lib/env');
const { routeBase, ensureAbsolute, wrapProxy, lastPathSegment } = require('../lib/url');

const KOMIKU_BASE = trimSlash(process.env.KOMIKU_BASE || 'https://api.komiku.org');
const KOMIKU_REFERER = process.env.KOMIKU_REFERER || 'https://komiku.org/';

function clean(text) {
  return String(text || '').replace(/\s+/g, ' ').trim();
}

async function fetchKomiku(pathOrUrl) {
  const url = /^https?:\/\//.test(pathOrUrl) ? pathOrUrl : `${KOMIKU_BASE}${pathOrUrl}`;
  return getText(url, { headers: { Referer: KOMIKU_REFERER } });
}

function listUrl(page, keyword, tag, genre) {
  if (keyword) {
    return page <= 1
      ? `/?post_type=manga&s=${encodeURIComponent(keyword)}`
      : `/page/${page}/?post_type=manga&s=${encodeURIComponent(keyword)}`;
  }
  if (genre) return page <= 1 ? `/genre/${genre}` : `/genre/${genre}/page/${page}`;
  return page <= 1 ? `/other/${tag}/` : `/other/${tag}/page/${page}/`;
}

async function latest(req) {
  const page = Number(req.query.page || 1);
  const keyword = req.query.s || req.query.q || '';
  const tag = req.query.tag || 'hot';
  const genre = req.query.genre || '';
  const key = `komiku:list:${page}:${keyword}:${tag}:${genre}`;

  return withCache(key, keyword ? 300 : 600, async () => {
    const html = await fetchKomiku(listUrl(page, keyword, tag, genre));
    const $ = cheerio.load(html);
    const base = routeBase(req);
    const data = [];

    $('.bge').each((i, el) => {
      const $el = $(el);
      const title = clean($el.find('.kan h3').first().text()) || clean($el.find('h3').first().text());
      const description = clean($el.find('.kan p').first().text());
      const img = $el.find('.bgei img').attr('src') || $el.find('img').attr('data-src') || $el.find('img').attr('src');
      const href = $el.find('.kan a').first().attr('href') || $el.find('a').first().attr('href') || '';
      const param = lastPathSegment(href);
      const latestChapter = clean($el.find('.new1 span').last().text()) || clean($el.find('.new1').last().text());
      if (title && param) {
        data.push({
          title,
          description,
          latest_chapter: latestChapter,
          thumbnail: wrapProxy(ensureAbsolute((img || '').split('?')[0], KOMIKU_BASE), req, KOMIKU_REFERER),
          param,
          detail_url: `${base}/${param}`,
        });
      }
    });

    const extra = keyword ? `&s=${encodeURIComponent(keyword)}` : genre ? `&genre=${encodeURIComponent(genre)}` : `&tag=${encodeURIComponent(tag)}`;
    return {
      status: true,
      source: 'komiku',
      next_page: `${base}?page=${page + 1}${extra}`,
      prev_page: page > 1 ? `${base}?page=${page - 1}${extra}` : null,
      data,
    };
  });
}

async function detail(req) {
  const param = req.params.param;
  const key = `komiku:detail:${param}`;
  return withCache(key, 1800, async () => {
    const html = await fetchKomiku(`/manga/${param}/`);
    const $ = cheerio.load(html);
    const base = routeBase(req);
    const genre = [];
    const chapters = [];
    const similars = [];

    $('.genre a').each((i, el) => genre.push(clean($(el).text())));
    $('#Daftar_Chapter tr').each((i, el) => {
      const $el = $(el);
      const chapter = clean($el.find('.judulseries').text());
      if (!chapter || /Nomor Chapter/i.test(chapter)) return;
      const href = $el.find('a').attr('href') || '';
      const slug = lastPathSegment(href);
      if (!slug) return;
      chapters.push({
        chapter,
        param: slug,
        slug,
        release: clean($el.find('.tanggalseries').text()),
        detail_url: `${base}/chapter/${slug}`,
      });
    });

    $('#Spoiler .grd').each((i, el) => {
      const $el = $(el);
      const href = $el.find('a').attr('href') || '';
      const sParam = lastPathSegment(href);
      const img = $el.find('img').attr('data-src') || $el.find('img').attr('src');
      if (sParam) {
        similars.push({
          title: clean($el.find('.h4').text()) || clean($el.find('a').text()),
          thumbnail: wrapProxy(ensureAbsolute((img || '').split('?')[0], KOMIKU_BASE), req, KOMIKU_REFERER),
          synopsis: clean($el.find('p').text()),
          param: sParam,
          detail_url: `${base}/${sParam}`,
        });
      }
    });

    const img = $('.ims img').attr('src') || $('img').first().attr('src');
    return {
      status: true,
      source: 'komiku',
      data: {
        title: clean($('h1').first().text()),
        param,
        thumbnail: wrapProxy(ensureAbsolute((img || '').split('?')[0], KOMIKU_BASE), req, KOMIKU_REFERER),
        genre,
        synopsis: clean($('.sinopsis').text()),
        chapters,
        similars,
      },
    };
  });
}

async function batchDetail(req) {
  const body = Array.isArray(req.body) ? req.body : [];
  const items = [];
  for (const item of body.slice(0, 25)) {
    const param = typeof item === 'string' ? item : item.param || item.slug;
    if (!param) continue;
    const fakeReq = { ...req, params: { param } };
    const result = await detail(fakeReq);
    items.push(result.data);
  }
  return { status: true, source: 'komiku', data: items };
}

async function chapter(req) {
  const param = req.params.param;
  const key = `komiku:chapter:${param}`;
  return withCache(key, 21600, async () => {
    const html = await fetchKomiku(`/${param}/`);
    const $ = cheerio.load(html);
    const images = [];

    $('#Baca_Komik img, .entry-content img, article img').each((i, el) => {
      let src = $(el).attr('src') || $(el).attr('data-src') || $(el).attr('data-lazy-src');
      if (!src || src.startsWith('data:')) return;
      src = src.trim().replace('img.komiku.id', 'cdn.komiku.co.id');
      src = ensureAbsolute(src, KOMIKU_BASE);
      if (!/thumbnail|logo|avatar/i.test(src)) images.push(src);
    });

    if (images.length === 0) {
      $('img').each((i, el) => {
        const src = ensureAbsolute($(el).attr('src') || $(el).attr('data-src'), KOMIKU_BASE);
        if (src && /(komiku|cdn)/i.test(src) && !/thumbnail|logo|avatar/i.test(src)) images.push(src);
      });
    }

    return {
      status: true,
      source: 'komiku',
      data: [...new Set(images)].map((img) => wrapProxy(img, req, KOMIKU_REFERER)),
    };
  });
}

module.exports = { latest, detail, batchDetail, chapter };
