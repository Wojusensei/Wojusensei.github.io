// Wojusensei 站点 Service Worker：给大陆访客提供 github.io 被间歇阻断时的离线兜底
// 策略（按资源类型分流，保证正常网络下更新零延迟）：
//   - 页面（HTML）        ：网络优先，超时（1.8s）先用缓存兜底，网络完成后再回填缓存
//   - /_astro/ 带哈希资源 ：缓存优先（文件名含内容哈希，永不过期，不存在旧版问题）
//   - 会随构建刷新的图片   ：stale-while-revalidate（先返回缓存，后台拉新回填，头像可自动更新）
//   - 其余同源静态资源    ：缓存优先（只下一次，不再每次后台刷新；更新靠 VERSION 换代）
//   - 跨域请求（访客计数等）：完全不干预
// 缓存版本：改动策略或想强制刷新底图时递增 VERSION，activate 会自动清掉旧版本缓存
const VERSION = 'v16';
const CACHE = `woju-${VERSION}`;
const PAGE_TIMEOUT = 1800;

// 构建最后一步由 scripts/inject-sw-manifest.mjs 注入精确的预缓存清单
self.__WOJU_PRECACHE = [];

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);

    // 旧版本缓存里已有的字体分片直接搬进新缓存（零网络，保留返访客的离线字体）
    const oldKeys = (await caches.keys()).filter((k) => k.startsWith('woju-') && k !== CACHE);
    for (const k of oldKeys) {
      const old = await caches.open(k);
      for (const req of await old.keys()) {
        const path = new URL(req.url).pathname;
        if (!path.startsWith('/fonts/ns2/')) continue;
        if (await cache.match(req, { ignoreVary: true })) continue;
        const res = await old.match(req, { ignoreVary: true });
        if (res) await cache.put(req, res);
      }
    }

    const list = self.__WOJU_PRECACHE || [];
    const addOne = async (u) => {
      try {
        const isHtml = u === '/' || u.endsWith('/') || u.endsWith('.html');
        const isHashed = u.startsWith('/_astro/');
        // 页面必须拿最新；带哈希资源复用刚加载过的 HTTP 缓存；其余非哈希资源做条件校验
        const cacheMode = isHashed ? 'default' : isHtml ? 'reload' : 'no-cache';
        await cache.add(new Request(u, { cache: cacheMode }));
      } catch { /* 单个失败不拖垮安装 */ }
    };
    // 限制并发，避免新 SW 安装瞬间把几十个请求全部压向 github.io
    let idx = 0;
    const workers = Math.min(4, list.length);
    await Promise.all(Array.from({ length: workers }, async () => {
      while (idx < list.length) await addOne(list[idx++]);
    }));
    self.skipWaiting();
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(
      keys.filter((k) => k.startsWith('woju-') && k !== CACHE).map((k) => caches.delete(k)),
    );
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== location.origin || url.pathname === '/sw.js') return;

  // 页面：HTML 导航 + Astro ClientRouter 的同源取页（fetch 目的地为空但路径形如页面）
  const isPage = req.mode === 'navigate'
    || req.destination === 'document'
    || url.pathname.endsWith('/')
    || url.pathname.endsWith('.html');
  const isHashed = url.pathname.startsWith('/_astro/');

  if (isPage) {
    const cachedPromise = caches.match(req, { ignoreVary: true });
    const network = fetch(req).then(async (res) => {
      if (!res || res.status >= 500) return null; // 5xx / 网络故障才用缓存兜底
      if (res.ok) {
        try {
          const cache = await caches.open(CACHE);
          await cache.put(req, res.clone());
        } catch { /* 缓存失败不影响返回 */ }
      }
      return res; // 404 等有效响应原样返回，不能再回退成缓存首页
    }).catch(() => null);
    event.waitUntil(network.then(() => {}));
    event.respondWith((async () => {
      const cached = await cachedPromise;
      if (!cached) {
        return (await network) || (await caches.match('/', { ignoreVary: true })) || new Response('', { status: 504 });
      }
      let timer;
      const timeout = new Promise((resolve) => {
        timer = setTimeout(() => resolve(null), PAGE_TIMEOUT);
      });
      const fresh = await Promise.race([network, timeout]);
      clearTimeout(timer);
      return fresh || cached;
    })());
    return;
  }

  if (isHashed) {
    event.respondWith((async () => {
      const cached = await caches.match(req, { ignoreVary: true });
      if (cached) return cached;
      try {
        const res = await fetch(req);
        if (res && res.ok) {
          caches.open(CACHE).then((c) => c.put(req, res.clone())).catch(() => {});
        }
        return res;
      } catch {
        return new Response('', { status: 504 });
      }
    })());
    return;
  }

  // 会随构建刷新的图片（站长头像、站点图标、赞赏码、贡献者头像、组织 logo、友链头像）：
  // stale-while-revalidate —— 先用缓存秒开，后台再拉一份新内容写回缓存，供下次访问使用；
  // 纯缓存优先会让定时构建刷新后的 GitHub 头像永远被旧缓存挡住
  const isFreshImage =
    url.pathname === '/images/wojusensei-avatar.png' ||
    url.pathname === '/favicon.png' ||
    url.pathname === '/apple-touch-icon.png' ||
    url.pathname.startsWith('/donate/') ||
    url.pathname.startsWith('/contrib-avatars/') ||
    url.pathname.startsWith('/contrib-logos/') ||
    (url.pathname.startsWith('/friends/') && !url.pathname.includes('/shots/'));
  if (isFreshImage) {
    event.respondWith((async () => {
      const cache = await caches.open(CACHE);
      const cached = await cache.match(req, { ignoreVary: true });
      const network = fetch(req)
        .then(async (res) => {
          if (res && res.ok) {
            try { await cache.put(req, res.clone()); } catch { /* 缓存失败不影响返回 */ }
          }
          return res;
        })
        .catch(() => null);
      if (cached) {
        event.waitUntil(network.then(() => {}));
        return cached;
      }
      const res = await network;
      return res || new Response('', { status: 504 });
    })());
    return;
  }

  // 其余同源静态资源：缓存优先（字体、图片只下载一次；更新通过递增 VERSION 清缓存）
  event.respondWith((async () => {
    const cached = await caches.match(req, { ignoreVary: true });
    if (cached) return cached;
    try {
      const res = await fetch(req);
      if (res && res.ok) {
        const cache = await caches.open(CACHE);
        await cache.put(req, res.clone());
      }
      return res;
    } catch {
      return new Response('', { status: 504 });
    }
  })());
});
