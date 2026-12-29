// Wojusensei 站点 Service Worker：给大陆访客提供 github.io 被间歇阻断时的离线兜底
// 策略（按资源类型分流，保证正常网络下更新零延迟）：
//   - 页面（HTML）        ：网络优先，超时（1.8s）先用缓存兜底，网络完成后再回填缓存
//   - /_astro/ 带哈希资源 ：缓存优先（文件名含内容哈希，永不过期，不存在旧版问题）
//   - 其余同源静态资源    ：缓存优先 + 后台刷新（stale-while-revalidate）
//   - 跨域请求（访客计数等）：完全不干预
// 缓存版本：改动策略或想强制刷新底图时递增 VERSION，activate 会自动清掉旧版本缓存
const VERSION = 'v8';
const CACHE = `woju-${VERSION}`;
const PAGE_TIMEOUT = 1800;

// 构建最后一步由 scripts/inject-sw-manifest.mjs 注入精确的预缓存清单
self.__WOJU_PRECACHE = [];

// 字体分片文件名带内容哈希，内容长期不变：部署换版时优先从旧缓存复制，
// 不再用 cache: 'reload' 强制重新下载约 1.4MB 的 woff2，避免部署后和页面抢带宽
const isImmutableFont = (u) => u.startsWith('/fonts/ns2/');

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    const list = self.__WOJU_PRECACHE || [];
    const addOne = async (u) => {
      try {
        if (isImmutableFont(u)) {
          const hit = await caches.match(u, { ignoreVary: true });
          if (hit) {
            await cache.put(u, hit);
            return;
          }
        }
        await cache.add(new Request(u, { cache: 'reload' }));
      } catch { /* 单个失败不拖垮安装 */ }
    };
    // 限制并发，避免新 SW 安装瞬间把几十个请求全部压向 github.io
    let idx = 0;
    const workers = Math.min(6, list.length);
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
      if (!res || !res.ok) return null;
      try {
        const cache = await caches.open(CACHE);
        await cache.put(req, res.clone());
      } catch { /* 缓存失败不影响返回 */ }
      return res;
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

  // 其余同源静态资源：stale-while-revalidate
  event.respondWith((async () => {
    const cached = await caches.match(req, { ignoreVary: true });
    const refresh = fetch(req).then((res) => {
      if (res && res.ok) {
        caches.open(CACHE).then((c) => c.put(req, res.clone())).catch(() => {});
      }
      return res;
    }).catch(() => null);
    if (cached) {
      event.waitUntil(refresh.catch(() => {}));
      return cached;
    }
    return (await refresh) || new Response('', { status: 504 });
  })());
});
