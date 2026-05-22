const { getJson, proxyFromEnv } = require('../lib/http');
const { withCache } = require('../lib/cache');
const { envList, trimSlash } = require('../lib/env');
const { routeBase, wrapProxy } = require('../lib/url');

function config() {
  const api = trimSlash(process.env.KOMIKCAST_API || 'https://be.komikcast.cc');
  const referers = envList('KOMIKCAST_REFERERS', [process.env.KOMIKCAST_LINK || 'https://komikcast.cz']).map(trimSlash);
  const proxy = proxyFromEnv(process.env.KOMIKCAST_PROXY);
  return { api, referers, proxy };
}

async function komikcastGet(path, query = {}) {
  const { api, referers, proxy } = config();
  const params = new URLSearchParams(query);
  const target = `${api}${path}${params.toString() ? `?${params.toString()}` : ''}`;
  let lastError;

  for (const referer of referers) {
    try {
      return await getJson(target, {
        proxy,
        headers: {
          Origin: referer,
          Referer: `${referer}/`,
          Accept: 'application/json,text/plain,*/*',
        },
      });
    } catch (err) {
      lastError = err;
    }
  }
  throw lastError;
}

async function latest(req) {
  const page = Number(req.query.page || 1);
  const keyword = req.query.s || req.query.q || '';
  const key = `komikcast:list:${page}:${keyword}`;
  return withCache(key, keyword ? 300 : 600, async () => {
    const take = Number(req.query.limit || 20);
    const query = keyword
      ? {
          takeChapter: 1,
          filter: `title=like="${keyword}",nativeTitle=like="${keyword}"`,
          take,
          page,
        }
      : { preset: 'rilisan_terbaru', take, takeChapter: 1, page };

    const raw = await komikcastGet('/series', query);
    const items = raw.data || [];
    const base = routeBase(req);
    const referer = config().referers[0];

    const data = items.map((item) => {
      const d = item.data || item;
      const chapter = item.chapters?.[0] || null;
      const chd = chapter?.data || chapter || null;
      const slug = d.slug || item.slug;
      return {
        title: d.title || item.title || '',
        thumbnail: wrapProxy(d.coverImage || d.cover || item.cover, req, referer),
        type: d.format || d.type || item.type || null,
        param: slug,
        rating: String(d.rating || item.rating || '0'),
        latest_chapter: chd ? String(chd.index || chd.chapterIndex || chapter.chapterIndex || '') : null,
        detail_url: `${base}/${slug}`,
      };
    }).filter((x) => x.param);

    return {
      status: true,
      source: 'komikcast',
      next_page: data.length >= take ? `${base}?${keyword ? `s=${encodeURIComponent(keyword)}&` : ''}page=${page + 1}` : null,
      prev_page: page > 1 ? `${base}?${keyword ? `s=${encodeURIComponent(keyword)}&` : ''}page=${page - 1}` : null,
      data,
    };
  });
}

async function detail(req) {
  const param = req.params.param;
  const key = `komikcast:detail:${param}`;
  return withCache(key, 1800, async () => {
    const [detailRaw, chaptersRaw] = await Promise.all([
      komikcastGet(`/series/${encodeURIComponent(param)}`, { includeMeta: true }),
      komikcastGet(`/series/${encodeURIComponent(param)}/chapters`),
    ]);

    const series = detailRaw.data || {};
    const d = series.data || series;
    const chapters = chaptersRaw.data || [];
    const base = routeBase(req);
    const referer = config().referers[0];

    const chapterList = chapters.map((chapter) => {
      const cd = chapter.data || chapter;
      const index = cd.index || cd.chapterIndex || chapter.chapterIndex;
      return {
        chapter: index ? String(index) : '',
        slug: index ? String(index) : '',
        param: index ? String(index) : '',
        release: chapter.createdAt || cd.createdAt || '',
        detail_url: `${base}/chapter/${param}/${index}`,
      };
    }).filter((x) => x.chapter);

    return {
      status: true,
      source: 'komikcast',
      data: {
        title: d.title || series.title || '',
        param,
        thumbnail: wrapProxy(d.coverImage || d.cover || series.cover, req, referer),
        meta_info: {
          status: d.status || series.status || null,
          author: d.author || series.author || null,
          type: d.format || d.type || series.type || null,
          rating: d.rating || series.rating || null,
        },
        genre: (d.genres || series.genres || []).map((g) => g.data?.name || g.name || g).filter(Boolean),
        synopsis: (d.synopsis || d.summary || series.synopsis || series.summary || '').trim(),
        chapters: chapterList,
      },
    };
  });
}

async function chapter(req) {
  const { param, chapter } = req.params;
  const key = `komikcast:chapter:${param}:${chapter}`;
  return withCache(key, 21600, async () => {
    const raw = await komikcastGet(`/series/${encodeURIComponent(param)}/chapters/${encodeURIComponent(chapter)}`);
    let images = raw.data?.data?.images || raw.data?.images || [];
    if ((!images || images.length === 0) && raw.data?.data?.dataImages) {
      images = Object.values(raw.data.data.dataImages);
    }
    return {
      status: true,
      source: 'komikcast',
      data: images.map((img) => wrapProxy(img, req, config().referers[0])).filter(Boolean),
    };
  });
}

module.exports = { latest, detail, chapter };
