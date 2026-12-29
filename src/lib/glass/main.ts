// 入口：玻璃折射滤镜 + 亮暗/中英切换
// （背景液滴物理引擎已按需求移除，engine/physics/jelly 源码保留在目录中备用）
// 挂在 astro:page-load 上：首次加载与 View Transitions 的每次客户端导航都会触发，
// 各 init 自己负责拆掉上一页遗留的监听器 / 动画循环（见各模块的 teardown）

import { initParticles } from './particles';
import { initReveal } from './reveal';
import { initHeroAvatar } from './heroAvatar';
import { initCardLensFilter } from './cardFilter';
import { initTilt } from './tilt';
import { initTheme, initLang } from '../toggles';

// 蔚蓝档案点击特效 + 光标拖尾库体积较大（约 567KB，gzip 约 240KB）：
// 不进首屏包，等页面空闲或首次交互时再按需加载，避免阻塞首屏/导航
let baFxInit: (() => void) | null = null;
let baFxLoading = false;
let baFxArmed = false;

function loadBaFx() {
  if (baFxInit) {
    baFxInit();
    return;
  }
  if (baFxLoading) return;
  baFxLoading = true;
  import('./ba-fx')
    .then((m) => {
      baFxInit = m.initBaFx;
      baFxLoading = false;
      baFxInit();
    })
    .catch(() => { baFxLoading = false; });
}

function setupBaFx() {
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const saveData = (navigator as { connection?: { saveData?: boolean } }).connection?.saveData;
  if (reduce || saveData) return;
  if (baFxInit) {
    baFxInit();
    return;
  }
  if (baFxLoading || baFxArmed) return;
  baFxArmed = true;
  const trigger = () => {
    window.removeEventListener('pointerdown', trigger);
    window.removeEventListener('touchstart', trigger);
    if (!baFxInit && !baFxLoading) loadBaFx();
  };
  window.addEventListener('pointerdown', trigger, { passive: true });
  window.addEventListener('touchstart', trigger, { passive: true });
  const scheduleIdle = () => {
    const ric = (window as Window & {
      requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
    }).requestIdleCallback;
    if (ric) ric(() => { if (!baFxInit && !baFxLoading) loadBaFx(); }, { timeout: 4000 });
    else setTimeout(() => { if (!baFxInit && !baFxLoading) loadBaFx(); }, 2500);
  };
  // 等页面 load 完再缓 1.5 秒空闲加载，避开首屏图片/字体和 SW 安装的带宽竞争
  const startIdle = () => setTimeout(scheduleIdle, 1500);
  if (document.readyState === 'complete') startIdle();
  else window.addEventListener('load', startIdle, { once: true });
}

function start() {
  initParticles();
  initReveal();
  initHeroAvatar();
  initTheme();
  initLang();

  // 双皮肤分派：液态玻璃 = 折射滤镜 + 重力倾斜；毛玻璃 = 无这两样（低开销）
  const skin = document.documentElement.dataset.skin === 'liquid' ? 'liquid' : 'frosted';
  if (skin === 'liquid') {
    initCardLensFilter();
    initTilt();
  }
  // 蔚蓝档案点击 + 光标拖尾特效：两种皮肤都保留（站长要求），按需加载
  setupBaFx();

  // 右下角皮肤切换：写入偏好 → 加载幕 → 留在当前页面换肤
  // 方向以 localStorage 为准（客户端导航后 dataset.skin 可能滞后）；
  // URL 带时间戳击穿 HTTP 缓存，确保拿到新构建的 HTML
  document.getElementById('skin-toggle')?.addEventListener('click', () => {
    let cur = 'frosted';
    try { cur = localStorage.getItem('woju-skin') || 'frosted'; } catch { /* 存储不可用时按默认处理 */ }
    const next = cur === 'liquid' ? 'frosted' : 'liquid';
    try {
      localStorage.setItem('woju-skin', next);
      sessionStorage.setItem('woju-veil-force', '1');
    } catch { /* 存储不可用时静默，仍然跳转 */ }
    location.href = location.pathname + '?s=' + Date.now();
  });
}

document.addEventListener('astro:page-load', start);

// Service Worker：仅生产构建注册，为大陆访客提供 github.io 被间歇阻断时的离线兜底
// （dev 模式不注册，避免干扰实时预览；注册失败静默忽略，站点行为不变）
if ('serviceWorker' in navigator && !import.meta.env.DEV) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => {});
  });
}
