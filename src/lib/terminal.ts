// 终端板块：博客内可用的迷你 shell。
// 数据由页面构建时烘焙进 JSON；命令只操作站内本地数据与现有站点开关。

import { navigate } from 'astro:transitions/client';

type Locale = 'zh' | 'en';

interface TermPost {
  title: string;
  desc: string;
  date: string;
  tags: string[];
  minutes: number;
  href: string;
}
interface TermWork {
  name: string;
  desc: string;
  descEn: string;
  url: string;
  homepage: string | null;
  tags: string[];
  repoCount: number;
}
interface TermFriend {
  name: string;
  desc: string;
  url: string;
}
interface TermData {
  user: string;
  host: string;
  avatar: string;
  siteUrl: string;
  email: string;
  qq: string;
  github: string;
  bilibili: string;
  posts: TermPost[];
  works: TermWork[];
  friends: TermFriend[];
  about: { p1: string; p1En: string; intro: string; introEn: string; skills: string[] };
  stats: { posts: number; works: number; friends: number; words: string; uptimeDays: number };
}

type Group = 'nav' | 'content' | 'action';

interface HelpRow {
  group: Group;
  cmd: string;
  desc: string;
}

const STR = {
  zh: {
    placeholder: '输入命令，回车执行…',
    inputLabel: '终端命令输入',
    hint: '输入 <span class="term-em">help</span> 查看全部命令，或点击下方快捷命令。',
    helpTitle: '可用命令',
    groups: { nav: '导航', content: '内容', action: '操作' } as Record<Group, string>,
    help: [
      { group: 'nav', cmd: 'ls', desc: '列出页面与链接' },
      { group: 'nav', cmd: 'open <page>', desc: '打开页面（home、works、contributions、blog、friends、about、rss、github…）' },
      { group: 'nav', cmd: 'cd <page>', desc: '同 open' },
      { group: 'nav', cmd: 'posts', desc: '列出文章' },
      { group: 'nav', cmd: 'read <n>', desc: '打开第 n 篇文章' },
      { group: 'nav', cmd: 'search <keyword>', desc: '搜索文章、作品和友链' },
      { group: 'content', cmd: 'cat about', desc: '关于我' },
      { group: 'content', cmd: 'cat works', desc: '作品列表' },
      { group: 'content', cmd: 'cat friends', desc: '友链' },
      { group: 'content', cmd: 'cat contact', desc: '联系方式' },
      { group: 'content', cmd: 'cat post <n>', desc: '第 n 篇文章简介' },
      { group: 'content', cmd: 'stats', desc: '站点统计' },
      { group: 'content', cmd: 'fastfetch', desc: '系统信息卡（别名 neofetch）' },
      { group: 'action', cmd: 'theme [dark|light]', desc: '切换亮暗' },
      { group: 'action', cmd: 'skin [frosted|liquid]', desc: '切换皮肤（会刷新页面）' },
      { group: 'action', cmd: 'lang [zh|en]', desc: '切换语言' },
      { group: 'action', cmd: 'copy <field>', desc: '复制联系方式（email / qq / github / bilibili）' },
      { group: 'action', cmd: 'clear', desc: '清屏' },
      { group: 'action', cmd: 'history', desc: '查看命令历史' },
      { group: 'action', cmd: 'date, pwd, whoami, echo', desc: '其他小命令' },
    ] as HelpRow[],
    tryHelp: '输入 help 查看可用命令。',
    notFound: '命令不存在：',
    noPage: '没有这个页面：',
    tryLs: '可用页面用 ls 查看。',
    badPostIndex: '文章序号超出范围（1-',
    searchEmpty: '没有找到相关内容。',
    searchTitle: '搜索结果',
    groupPosts: '文章',
    groupWorks: '作品',
    groupFriends: '友链',
    aboutTitle: '关于',
    skills: '常用技术',
    worksTitle: '作品',
    friendsTitle: '友链',
    contactTitle: '联系方式',
    statsTitle: '站点统计',
    postsTitle: '文章',
    postLabel: '文章',
    dateLabel: '日期',
    tagsLabel: '标签',
    readTime: '阅读时长',
    copied: '已复制：',
    copyNeed: 'copy 需要参数：email / qq / github / bilibili',
    themeNow: '当前主题：',
    skinNow: '当前皮肤：',
    skinReload: '切换皮肤会刷新页面…',
    langNow: '当前语言：',
    historyEmpty: '还没有命令历史。',
    minuteUnit: '分钟',
    charging: '充电中',
    discharging: '使用电池',
    on: '开',
    off: '关',
    mouse: '鼠标 / 触控板',
    touch: '触摸',
    pageLabels: {
      home: '首页',
      works: '作品',
      contributions: '贡献',
      blog: '博客',
      friends: '友链',
      about: '关于',
      terminal: '终端',
      rss: 'RSS 订阅',
      github: 'GitHub',
      bilibili: 'Bilibili',
      mail: '邮箱',
    } as Record<string, string>,
  },
  en: {
    placeholder: 'Type a command and press Enter…',
    inputLabel: 'Terminal command input',
    hint: 'Type <span class="term-em">help</span> for all commands, or tap a quick command below.',
    helpTitle: 'Available commands',
    groups: { nav: 'Navigation', content: 'Content', action: 'Actions' } as Record<Group, string>,
    help: [
      { group: 'nav', cmd: 'ls', desc: 'List pages and links' },
      { group: 'nav', cmd: 'open <page>', desc: 'Open a page (home, works, contributions, blog, friends, about, rss, github…)' },
      { group: 'nav', cmd: 'cd <page>', desc: 'Same as open' },
      { group: 'nav', cmd: 'posts', desc: 'List posts' },
      { group: 'nav', cmd: 'read <n>', desc: 'Open post n' },
      { group: 'nav', cmd: 'search <keyword>', desc: 'Search posts, works and friends' },
      { group: 'content', cmd: 'cat about', desc: 'About me' },
      { group: 'content', cmd: 'cat works', desc: 'Works list' },
      { group: 'content', cmd: 'cat friends', desc: 'Friends' },
      { group: 'content', cmd: 'cat contact', desc: 'Contact info' },
      { group: 'content', cmd: 'cat post <n>', desc: 'Summary of post n' },
      { group: 'content', cmd: 'stats', desc: 'Site stats' },
      { group: 'content', cmd: 'fastfetch', desc: 'System info card (alias neofetch)' },
      { group: 'action', cmd: 'theme [dark|light]', desc: 'Switch theme' },
      { group: 'action', cmd: 'skin [frosted|liquid]', desc: 'Switch skin (reloads the page)' },
      { group: 'action', cmd: 'lang [zh|en]', desc: 'Switch language' },
      { group: 'action', cmd: 'copy <field>', desc: 'Copy contact field (email / qq / github / bilibili)' },
      { group: 'action', cmd: 'clear', desc: 'Clear the screen' },
      { group: 'action', cmd: 'history', desc: 'Show command history' },
      { group: 'action', cmd: 'date, pwd, whoami, echo', desc: 'Misc commands' },
    ] as HelpRow[],
    tryHelp: 'Type help to see available commands.',
    notFound: 'command not found:',
    noPage: 'No such page:',
    tryLs: 'Try ls to see available pages.',
    badPostIndex: 'Post index out of range (1-',
    searchEmpty: 'No matches found.',
    searchTitle: 'Search results',
    groupPosts: 'Posts',
    groupWorks: 'Works',
    groupFriends: 'Friends',
    aboutTitle: 'About',
    skills: 'Skills',
    worksTitle: 'Works',
    friendsTitle: 'Friends',
    contactTitle: 'Contact',
    statsTitle: 'Site stats',
    postsTitle: 'Posts',
    postLabel: 'Post',
    dateLabel: 'Date',
    tagsLabel: 'Tags',
    readTime: 'Read time',
    copied: 'Copied: ',
    copyNeed: 'copy needs an argument: email / qq / github / bilibili',
    themeNow: 'Theme: ',
    skinNow: 'Skin: ',
    skinReload: 'Switching skin reloads the page…',
    langNow: 'Language: ',
    historyEmpty: 'No command history yet.',
    minuteUnit: 'min',
    charging: 'charging',
    discharging: 'on battery',
    on: 'On',
    off: 'Off',
    mouse: 'Mouse / Trackpad',
    touch: 'Touch',
    pageLabels: {
      home: 'Home',
      works: 'Works',
      contributions: 'Contributions',
      blog: 'Blog',
      friends: 'Friends',
      about: 'About',
      terminal: 'Terminal',
      rss: 'RSS feed',
      github: 'GitHub',
      bilibili: 'Bilibili',
      mail: 'Email',
    } as Record<string, string>,
  },
} as const;

const PAGES = [
  { cmd: 'home', path: '/' },
  { cmd: 'works', path: '/works/' },
  { cmd: 'contributions', path: '/contributions/', aliases: ['contrib'] },
  { cmd: 'blog', path: '/blog/' },
  { cmd: 'friends', path: '/friends/' },
  { cmd: 'about', path: '/about/' },
  { cmd: 'terminal', path: '/terminal/' },
  { cmd: 'rss', path: '/rss.xml' },
];

const COMMAND_NAMES = [
  'help', 'ls', 'open', 'cd', 'posts', 'read', 'search', 'cat', 'stats',
  'fastfetch', 'neofetch', 'theme', 'skin', 'lang', 'copy', 'clear',
  'history', 'date', 'pwd', 'whoami', 'echo',
];

interface ClientInfo {
  os: string;
  arch: string;
  browser: string;
  engine: string;
  deviceType: string;
  screen: string;
  cpu: string;
  memory: string;
  gpu: string;
  languages: string;
}

function getGpuRenderer(): string {
  try {
    const canvas = document.createElement('canvas');
    const gl = (canvas.getContext('webgl') || canvas.getContext('experimental-webgl')) as
      | WebGLRenderingContext
      | null;
    if (!gl) return '—';
    const dbg = gl.getExtension('WEBGL_debug_renderer_info');
    const renderer = dbg ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER);
    return typeof renderer === 'string' && renderer.trim() ? renderer.trim() : '—';
  } catch {
    return '—';
  }
}

function detectClient(): ClientInfo {
  const nav = navigator as Navigator & {
    userAgentData?: {
      brands?: Array<{ brand: string; version: string }>;
      mobile?: boolean;
      platform?: string;
    };
    deviceMemory?: number;
  };
  const ua = nav.userAgent || '';
  const uaData = nav.userAgentData;
  const brands = (uaData?.brands ?? []).filter((b) => !/not/i.test(b.brand));
  const electron = ua.match(/Electron\/([\d.]+)/)?.[1] ?? '';
  const edgeFull = ua.match(/Edg(?:e|A|iOS)?\/([\d.]+)/)?.[1] ?? '';
  const chromeFull = ua.match(/Chrome\/([\d.]+)/)?.[1] ?? '';
  const firefoxFull = ua.match(/Firefox\/([\d.]+)/)?.[1] ?? '';
  const safariVer = ua.match(/Version\/([\d.]+).*Safari/)?.[1] ?? '';
  const webkit = ua.match(/AppleWebKit\/([\d.]+)/)?.[1] ?? '';
  const gecko = ua.match(/Gecko\/([\d.]+)/)?.[1] ?? '';

  let browser = 'Browser';
  let engine = '—';
  if (electron) {
    browser = `Electron ${electron}`;
    engine = chromeFull ? `Blink ${chromeFull}` : 'Blink';
  } else if (edgeFull) {
    browser = `Edge ${edgeFull}`;
    engine = chromeFull ? `Blink ${chromeFull}` : 'Blink';
  } else if (chromeFull) {
    browser = `Chrome ${chromeFull}`;
    engine = `Blink ${chromeFull}`;
  } else if (firefoxFull) {
    browser = `Firefox ${firefoxFull}`;
    engine = gecko ? `Gecko ${gecko}` : 'Gecko';
  } else if (safariVer) {
    browser = `Safari ${safariVer}`;
    engine = webkit ? `WebKit ${webkit}` : 'WebKit';
  } else {
    const preferred = brands.find((b) => /edge|opera|brave|chrome/i.test(b.brand));
    if (preferred) {
      const name = preferred.brand
        .replace(/^Google\s+/i, '')
        .replace(/^Microsoft\s+/i, '')
        .replace(/\s+/g, ' ')
        .trim();
      browser = `${name} ${preferred.version}`.trim();
      engine = 'Blink';
    } else if (brands.some((b) => /chromium/i.test(b.brand))) {
      const chrom = brands.find((b) => /chromium/i.test(b.brand))!;
      browser = `Chromium ${chrom.version}`;
      engine = 'Blink';
    }
  }

  let os = uaData?.platform || '';
  if (!os || /unknown/i.test(os)) {
    if (/iPhone|iPad|iPod/.test(ua)) os = 'iOS';
    else if (/Android/.test(ua)) os = 'Android';
    else if (/Mac OS X/.test(ua)) os = 'macOS';
    else if (/Windows/.test(ua)) os = 'Windows';
    else if (/CrOS/.test(ua)) os = 'ChromeOS';
    else if (/Linux/.test(ua)) os = 'Linux';
    else os = '—';
  }

  let deviceType = 'Desktop';
  if (uaData?.mobile || /Mobi|iPhone|iPod|Android.*Mobile/.test(ua)) deviceType = 'Mobile';
  else if (/iPad|Tablet/.test(ua)) deviceType = 'Tablet';

  const dpr = Number(window.devicePixelRatio.toFixed(2));
  const screenText = `${window.screen.width} × ${window.screen.height} @${dpr}x · ${window.screen.colorDepth}-bit`;
  const cpu = nav.hardwareConcurrency ? `${nav.hardwareConcurrency} cores` : '—';
  const mem =
    typeof nav.deviceMemory === 'number' && nav.deviceMemory > 0 ? `${nav.deviceMemory} GB` : '—';
  const rawLangs = (nav.languages?.length ? nav.languages : [nav.language]).filter(Boolean);
  const languages = Array.from(new Set(rawLangs)).join(' · ') || '—';

  return {
    os,
    arch: '—',
    browser,
    engine,
    deviceType,
    screen: screenText,
    cpu,
    memory: mem,
    gpu: getGpuRenderer(),
    languages,
  };
}

async function enrichClient(base: ClientInfo): Promise<ClientInfo> {
  const info = { ...base };
  const nav = navigator as Navigator & {
    userAgentData?: {
      platform?: string;
      getHighEntropyValues?: (hints: string[]) => Promise<Record<string, unknown>>;
    };
  };
  const uaData = nav.userAgentData;
  if (!uaData?.getHighEntropyValues) return info;
  try {
    const he = await uaData.getHighEntropyValues([
      'platform',
      'platformVersion',
      'architecture',
      'bitness',
      'model',
      'uaFullVersion',
      'fullVersionList',
    ]);
    const platform = typeof he.platform === 'string' ? he.platform : '';
    const platformVersion = typeof he.platformVersion === 'string' ? he.platformVersion : '';
    if (platform) info.os = platformVersion ? `${platform} ${platformVersion}` : platform;
    const arch = typeof he.architecture === 'string' ? he.architecture : '';
    const bitness = typeof he.bitness === 'string' ? he.bitness : '';
    if (arch) {
      info.arch =
        arch === 'x86' && bitness === '64'
          ? 'x86_64'
          : arch === 'arm' && bitness === '64'
            ? 'arm64'
            : `${arch}${bitness}`;
    }
    const model = typeof he.model === 'string' ? he.model.trim() : '';
    if (model) info.deviceType = `${info.deviceType} · ${model}`;
    const list = Array.isArray(he.fullVersionList)
      ? (he.fullVersionList as Array<{ brand: string; version: string }>)
      : [];
    const chromium = list.find((b) => /chromium/i.test(b.brand));
    const chrome = list.find((b) => /chrome/i.test(b.brand) && !/chromium/i.test(b.brand));
    const edge = list.find((b) => /edge/i.test(b.brand));
    if (/^Electron /.test(info.browser)) {
      if (chromium?.version) info.engine = `Blink ${chromium.version}`;
    } else if (/^Edge /.test(info.browser)) {
      if (edge?.version) info.browser = `Edge ${edge.version}`;
      if (chromium?.version) info.engine = `Blink ${chromium.version}`;
    } else if (/^Chrome /.test(info.browser)) {
      if (chrome?.version) info.browser = `Chrome ${chrome.version}`;
      if (chromium?.version) info.engine = `Blink ${chromium.version}`;
    } else if (/^Chromium /.test(info.browser)) {
      if (chromium?.version) {
        info.browser = `Chromium ${chromium.version}`;
        info.engine = `Blink ${chromium.version}`;
      }
    }
  } catch {
    /* 高熵信息不可用时保留基础检测结果 */
  }
  return info;
}

function fastfetchRows(info: ClientInfo): Array<[string, string]> {
  return [
    ['OS', info.os],
    ['Arch', info.arch],
    ['Browser', info.browser],
    ['Engine', info.engine],
    ['Device', info.deviceType],
    ['Screen', info.screen],
    ['CPU', info.cpu],
    ['RAM', info.memory],
    ['GPU', info.gpu],
    ['Languages', info.languages],
  ];
}

function getLocale(): Locale {
  try {
    return localStorage.getItem('woju-lang') === 'en' ? 'en' : 'zh';
  } catch {
    return 'zh';
  }
}

let fallbackOpenAt = 0;
function getOpenAt(): number {
  try {
    const saved = Number(sessionStorage.getItem('woju-open-at'));
    if (Number.isFinite(saved) && saved > 0) return saved;
  } catch {
    /* 会话存储不可用时退回内存计时 */
  }
  if (!fallbackOpenAt) fallbackOpenAt = Date.now();
  return fallbackOpenAt;
}

function esc(value: string): string {
  return value.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
}

function escapeAttr(value: string): string {
  return esc(value);
}

function copyText(text: string) {
  if (navigator.clipboard?.writeText) {
    navigator.clipboard.writeText(text).catch(() => fallbackCopy(text));
  } else {
    fallbackCopy(text);
  }
}

function fallbackCopy(text: string) {
  const ta = document.createElement('textarea');
  ta.value = text;
  ta.style.position = 'fixed';
  ta.style.opacity = '0';
  document.body.appendChild(ta);
  ta.select();
  try {
    document.execCommand('copy');
  } catch {
    /* 剪贴板不可用时静默 */
  }
  ta.remove();
}

function promptHtml(cmd?: string): string {
  return (
    '<span class="tp-user">woju@wojusensei</span>' +
    '<span class="tp-sep">:</span>' +
    '<span class="tp-path">~</span>' +
    '<span class="tp-dollar">$</span>' +
    (cmd !== undefined ? ` <span class="cmd-text">${esc(cmd)}</span>` : '')
  );
}

function syncTermInput(input: HTMLInputElement) {
  const t = STR[getLocale()];
  input.placeholder = t.placeholder;
  input.setAttribute('aria-label', t.inputLabel);
}

window.addEventListener('woju-lang', () => {
  const input = document.getElementById('term-input') as HTMLInputElement | null;
  if (input) syncTermInput(input);
});

let cleanup: (() => void) | null = null;

export function initTerminal() {
  cleanup?.();
  cleanup = null;
  const term = document.getElementById('term');
  const form = document.getElementById('term-form') as HTMLFormElement | null;
  const input = document.getElementById('term-input') as HTMLInputElement | null;
  const output = document.getElementById('term-output');
  if (!term || !form || !input || !output) return;
  if (term.dataset.ready === '1') return;
  term.dataset.ready = '1';

  const ac = new AbortController();
  const sig = { signal: ac.signal };
  cleanup = () => ac.abort();

  syncTermInput(input);

  const dataEl = document.getElementById('term-data');
  const data = JSON.parse(dataEl?.textContent || '{}') as TermData;
  let currentClient = detectClient();

  const history: string[] = [];
  let histIdx = 0;
  let draft = '';
  let hintEl: HTMLElement | null = null;

  const caretEl = document.getElementById('term-caret');
  const mirrorEl = document.getElementById('term-mirror');
  let caretRaf = 0;
  let caretTimer = 0;
  const placeCaret = (typing: boolean) => {
    caretRaf = 0;
    if (!caretEl || !mirrorEl) return;
    const start = input.selectionStart ?? input.value.length;
    const end = input.selectionEnd ?? start;
    if (document.activeElement !== input || start !== end) {
      caretEl.classList.remove('is-on', 'is-typing');
      return;
    }
    mirrorEl.textContent = input.value.slice(0, start);
    const x = Math.max(0, mirrorEl.getBoundingClientRect().width - input.scrollLeft);
    caretEl.style.transform = `translate3d(${x}px, -50%, 0)`;
    caretEl.classList.add('is-on');
    if (typing) {
      caretEl.classList.add('is-typing');
      window.clearTimeout(caretTimer);
      caretTimer = window.setTimeout(() => {
        if (caretEl.isConnected) caretEl.classList.remove('is-typing');
      }, 460);
    }
  };
  const scheduleCaret = (typing = false) => {
    if (caretRaf) cancelAnimationFrame(caretRaf);
    caretRaf = requestAnimationFrame(() => placeCaret(typing));
  };

  const locale = () => getLocale();
  const strings = () => STR[locale()];

  /* ---------- 右侧状态组件 ---------- */
  const twUptime = document.getElementById('tw-uptime');
  const twMem = document.getElementById('tw-mem');
  const twMemBar = document.getElementById('tw-mem-bar');
  const twMemSpark = document.getElementById('tw-mem-spark');
  const twLoad = document.getElementById('tw-load');
  const twSize = document.getElementById('tw-size');
  const twDot = document.getElementById('tw-online-dot');
  const twOnlineZh = document.getElementById('tw-online-zh');
  const twOnlineEn = document.getElementById('tw-online-en');
  const twClock = document.getElementById('tw-clock');
  const twViewport = document.getElementById('tw-viewport');
  const twTimezone = document.getElementById('tw-timezone');
  const twInput = document.getElementById('tw-input');
  const twBattery = document.getElementById('tw-battery');
  const twStorage = document.getElementById('tw-storage');
  const twNetType = document.getElementById('tw-net-type');
  const twNetDown = document.getElementById('tw-net-down');
  const twNetRtt = document.getElementById('tw-net-rtt');
  const twNetSave = document.getElementById('tw-net-save');

  const memInfo = (performance as Performance & {
    memory?: { usedJSHeapSize: number; totalJSHeapSize: number; jsHeapSizeLimit: number };
  }).memory;
  const navExtra = navigator as Navigator & {
    connection?: { effectiveType?: string; downlink?: number; rtt?: number; saveData?: boolean };
    getBattery?: () => Promise<{
      level: number;
      charging: boolean;
      addEventListener?: (type: string, cb: () => void) => void;
    }>;
  };
  const connection = navExtra.connection;
  let batteryInfo: { level: number; charging: boolean } | null = null;
  let storageText = '—';
  const memHistory: number[] = [];
  const openAt = getOpenAt();
  const pad2 = (n: number) => String(n).padStart(2, '0');
  const fmtUptime = (sec: number) => {
    const h = Math.floor(sec / 3600);
    const m = Math.floor((sec % 3600) / 60);
    const s = Math.floor(sec % 60);
    return `${pad2(h)}:${pad2(m)}:${pad2(s)}`;
  };
  const fmtBytes = (bytes?: number) => {
    if (typeof bytes !== 'number' || !Number.isFinite(bytes) || bytes <= 0) return '0 B';
    if (bytes >= 1024 ** 4) return `${(bytes / 1024 ** 4).toFixed(1)} TB`;
    if (bytes >= 1024 ** 3) return `${Math.round(bytes / 1024 ** 3)} GB`;
    if (bytes >= 1024 ** 2) return `${(bytes / 1024 ** 2).toFixed(1)} MB`;
    if (bytes >= 1024) return `${Math.round(bytes / 1024)} KB`;
    return `${Math.round(bytes)} B`;
  };
  const updateMemory = () => {
    if (!twMem || !twMemBar || !twMemSpark) return;
    if (!memInfo) {
      twMem.textContent = 'N/A';
      return;
    }
    const used = memInfo.usedJSHeapSize / 1048576;
    const total = memInfo.totalJSHeapSize / 1048576 || memInfo.jsHeapSizeLimit / 1048576;
    twMem.textContent = `${used.toFixed(1)} MB`;
    const pct = total > 0 ? Math.min(100, Math.max(2, (used / total) * 100)) : 0;
    twMemBar.style.width = `${pct.toFixed(1)}%`;
    memHistory.push(used);
    if (memHistory.length > 32) memHistory.shift();
    const min = Math.min(...memHistory);
    const max = Math.max(...memHistory);
    const span = max - min || 1;
    const pts = memHistory
      .map((v, i) => {
        const x = memHistory.length === 1 ? 60 : (i / (memHistory.length - 1)) * 120;
        const y = 24 - ((v - min) / span) * 20;
        return `${x.toFixed(1)},${y.toFixed(1)}`;
      })
      .join(' ');
    twMemSpark.setAttribute('points', pts);
  };
  const updateNetwork = () => {
    const on = navigator.onLine;
    twDot?.classList.toggle('off', !on);
    if (twOnlineZh) twOnlineZh.textContent = on ? '在线' : '离线';
    if (twOnlineEn) twOnlineEn.textContent = on ? 'ONLINE' : 'OFFLINE';
    const s = STR[locale()];
    if (twNetType) twNetType.textContent = connection?.effectiveType ? connection.effectiveType.toUpperCase() : '—';
    if (twNetDown) {
      twNetDown.textContent =
        typeof connection?.downlink === 'number' ? `${connection.downlink} Mbps` : '—';
    }
    if (twNetRtt) {
      twNetRtt.textContent = typeof connection?.rtt === 'number' ? `${connection.rtt} ms` : '—';
    }
    if (twNetSave) {
      twNetSave.textContent =
        typeof connection?.saveData === 'boolean' ? (connection.saveData ? s.on : s.off) : '—';
    }
  };
  const updateDevice = () => {
    const s = STR[locale()];
    if (twViewport) twViewport.textContent = `${window.innerWidth} × ${window.innerHeight}`;
    if (twTimezone) twTimezone.textContent = Intl.DateTimeFormat().resolvedOptions().timeZone || '—';
    if (twInput) {
      twInput.textContent = window.matchMedia('(pointer: coarse)').matches ? s.touch : s.mouse;
    }
    if (twBattery) {
      twBattery.textContent = batteryInfo
        ? `${Math.round(batteryInfo.level * 100)}% · ${batteryInfo.charging ? s.charging : s.discharging}`
        : '—';
    }
    if (twStorage) twStorage.textContent = storageText;
  };
  const updateWidgets = () => {
    if (twUptime) twUptime.textContent = fmtUptime(Math.max(0, (Date.now() - openAt) / 1000));
    if (twClock) twClock.textContent = new Date().toLocaleTimeString('en-GB', { hour12: false });
    updateMemory();
    updateNetwork();
    updateDevice();
  };
  const initWidgetStatic = () => {
    const nav = performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming | undefined;
    if (twLoad) {
      const ms = nav ? (nav.loadEventEnd || nav.domContentLoadedEventEnd) - nav.startTime : 0;
      twLoad.textContent = ms > 0 ? `${Math.round(ms)} ms` : '—';
    }
    if (twSize) {
      const resources = performance.getEntriesByType('resource') as PerformanceResourceTiming[];
      const total =
        resources.reduce((sum, r) => sum + (r.transferSize || r.encodedBodySize || 0), 0) +
        (nav?.transferSize || 0);
      twSize.textContent =
        total > 0 ? (total >= 1048576 ? `${(total / 1048576).toFixed(1)} MB` : `${Math.round(total / 1024)} KB`) : '—';
    }
  };
  if (navExtra.getBattery) {
    navExtra
      .getBattery()
      .then((b) => {
        batteryInfo = { level: b.level, charging: b.charging };
        const onChange = () => updateWidgets();
        b.addEventListener?.('levelchange', onChange);
        b.addEventListener?.('chargingchange', onChange);
        updateWidgets();
      })
      .catch(() => {});
  }
  if (navigator.storage?.estimate) {
    navigator.storage
      .estimate()
      .then((est) => {
        if (typeof est.usage === 'number' && typeof est.quota === 'number' && est.quota > 0) {
          storageText = `${fmtBytes(est.usage)} / ${fmtBytes(est.quota)}`;
        }
        updateWidgets();
      })
      .catch(() => {});
  }
  initWidgetStatic();
  updateWidgets();
  window.addEventListener('online', updateWidgets, sig);
  window.addEventListener('offline', updateWidgets, sig);
  window.addEventListener('resize', updateWidgets, sig);
  window.addEventListener(
    'woju-lang',
    () => {
      updateWidgets();
      if (hintEl?.isConnected) hintEl.innerHTML = strings().hint;
    },
    sig,
  );
  const widgetTimer = window.setInterval(updateWidgets, 1000);
  ac.signal.addEventListener('abort', () => {
    window.clearInterval(widgetTimer);
    window.clearTimeout(caretTimer);
    if (caretRaf) cancelAnimationFrame(caretRaf);
  });

  const scrollDown = () => {
    output.scrollTop = output.scrollHeight;
  };

  const pushNode = (node: Node) => {
    output.appendChild(node);
    scrollDown();
  };

  const pushLine = (text = '', cls = '') => {
    const div = document.createElement('div');
    div.className = `term-line${cls ? ` ${cls}` : ''}`;
    div.textContent = text;
    pushNode(div);
    return div;
  };

  const pushHTML = (html: string, cls = '') => {
    const div = document.createElement('div');
    div.className = `term-line${cls ? ` ${cls}` : ''}`;
    div.innerHTML = html;
    pushNode(div);
    return div;
  };

  const link = (href: string, label: string, external = false): string => {
    const target = external ? ' target="_blank" rel="noopener"' : '';
    return `<a class="term-link" href="${escapeAttr(href)}"${target}>${esc(label)}</a>`;
  };

  const pageList = () => {
    const t = strings();
    const internal = PAGES.map((p) => ({
      cmd: p.cmd,
      label: t.pageLabels[p.cmd] ?? p.cmd,
      path: p.path,
      external: false,
    }));
    const external = [
      { cmd: 'github', label: t.pageLabels.github, path: data.github, external: true },
      { cmd: 'bilibili', label: t.pageLabels.bilibili, path: data.bilibili, external: true },
      { cmd: 'mail', label: t.pageLabels.mail, path: `mailto:${data.email}`, external: false },
    ];
    return [...internal, ...external];
  };

  const pageAliases = (): string[] => {
    const aliases: string[] = ['home', '~'];
    PAGES.forEach((p) => {
      aliases.push(p.cmd);
      (p.aliases ?? []).forEach((a) => aliases.push(a));
    });
    aliases.push('github', 'bilibili', 'mail');
    return aliases;
  };

  const resolvePage = (raw: string) => {
    const t = strings();
    const key = raw.trim().toLowerCase();
    const all = pageList();
    if (key === '~' || key === '/') {
      const home = all.find((p) => p.cmd === 'home')!;
      return home;
    }
    if (key === 'contrib') {
      const c = all.find((p) => p.cmd === 'contributions');
      return c;
    }
    const hit = all.find((p) => p.cmd === key);
    if (hit) return hit;
    // 允许直接写路径
    const byPath = all.find((p) => p.path.toLowerCase() === key);
    if (byPath) return byPath;
    return { error: `${t.noPage} ${raw}` };
  };

  const renderFastfetch = () => {
    const rows = fastfetchRows(currentClient);
    const rowsHtml = rows
      .map(([k, v]) => {
        const long = v.length > 48;
        return (
          `<div class="tf-row${k === 'GPU' ? ' tf-wrap' : ''}" data-k="${esc(k)}">` +
          `<span class="k">${esc(k)}</span>` +
          `<span class="v"${long ? ` title="${escapeAttr(v)}"` : ''}>${esc(v)}</span>` +
          `</div>`
        );
      })
      .join('');
    pushHTML(
      `<div class="term-fetch">` +
        `<div class="term-fetch-logo"><img src="${escapeAttr(data.avatar)}" alt="" width="112" height="112" loading="lazy" decoding="async" /><span class="term-fetch-scan"></span></div>` +
        `<div class="term-fetch-info">` +
        `<div class="tf-user"><span>${esc(data.user)}</span><b>@</b><span>${esc(data.host)}</span></div>` +
        `<div class="tf-rule" aria-hidden="true">────────────────────────────</div>` +
        rowsHtml +
        `<div class="tf-palette" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i></div>` +
        `</div></div>`,
    );
  };

  const updateFastfetchRows = (info: ClientInfo) => {
    const map = new Map(fastfetchRows(info));
    output.querySelectorAll<HTMLElement>('.term-fetch .tf-row').forEach((row) => {
      const k = row.dataset.k;
      const v = row.querySelector<HTMLElement>('.v');
      if (!k || !v || !map.has(k)) return;
      const next = map.get(k)!;
      v.textContent = next;
      if (next.length > 48) v.title = next;
      else v.removeAttribute('title');
    });
  };

  const renderHint = () => {
    hintEl = pushHTML(strings().hint, 'term-hint');
  };

  const renderHelp = () => {
    const t = strings();
    let html = `<div class="term-help-title">${esc(t.helpTitle)}</div>`;
    (['nav', 'content', 'action'] as Group[]).forEach((group) => {
      html += `<div class="term-help-group">${esc(t.groups[group])}</div>`;
      t.help
        .filter((row) => row.group === group)
        .forEach((row) => {
          html += `<div class="term-help-row"><code>${esc(row.cmd)}</code><span>${esc(row.desc)}</span></div>`;
        });
    });
    pushHTML(html);
  };

  const renderLs = () => {
    const t = strings();
    const html = pageList()
      .map((p) => {
        const name = p.cmd === 'rss' ? 'rss.xml' : p.external || p.path.startsWith('mailto:') ? p.cmd : p.cmd + '/';
        return (
          `<div class="term-list-row"><span class="idx">·</span>` +
          `${link(p.path, name, p.external)}` +
          `<span class="desc">${esc(p.label)}</span></div>`
        );
      })
      .join('');
    pushHTML(html);
  };

  const renderPosts = () => {
    const t = strings();
    if (!data.posts.length) {
      pushLine(t.postsTitle + ': 0');
      return;
    }
    const html = data.posts
      .map((p, i) => {
        const time =
          locale() === 'en' ? `~${p.minutes} ${t.minuteUnit}` : `约 ${p.minutes} ${t.minuteUnit}`;
        return (
          `<div class="term-list-row">` +
          `<span class="idx">${String(i + 1).padStart(2, '0')}</span>` +
          `<span class="date">${esc(p.date)}</span>` +
          `${link(p.href, p.title)}` +
          `<span class="desc">${esc(time)}</span>` +
          `</div>`
        );
      })
      .join('');
    pushHTML(html);
  };

  const openPost = (index: number) => {
    const t = strings();
    if (!Number.isInteger(index) || index < 1 || index > data.posts.length) {
      const close = locale() === 'en' ? ')' : '）';
      pushLine(`${t.badPostIndex}${data.posts.length}${close}`, 'err');
      return;
    }
    const post = data.posts[index - 1]!;
    void navigate(post.href);
  };

  const openPage = (raw: string) => {
    const t = strings();
    const target = raw.trim();
    if (/^https?:\/\//i.test(target)) {
      pushLine(`Opening ${target}`);
      window.open(target, '_blank', 'noopener');
      return;
    }
    const page = resolvePage(target);
    if ('error' in page) {
      pushLine(page.error, 'err');
      pushLine(t.tryLs, 'dim');
      return;
    }
    if (page.external) {
      pushLine(`Opening ${page.path}`);
      window.open(page.path, '_blank', 'noopener');
      return;
    }
    if (page.path.startsWith('mailto:')) {
      window.location.href = page.path;
      return;
    }
    void navigate(page.path);
  };

  const renderCatAbout = () => {
    const t = strings();
    const isEn = locale() === 'en';
    pushHTML(`<div class="term-help-title">${esc(t.aboutTitle)}</div>`);
    pushLine(isEn ? data.about.p1En : data.about.p1);
    pushLine(isEn ? data.about.introEn : data.about.intro, 'dim');
    pushLine(`${t.skills}: ${data.about.skills.join(' · ')}`);
  };

  const renderCatWorks = () => {
    const t = strings();
    const isEn = locale() === 'en';
    pushHTML(`<div class="term-help-title">${esc(t.worksTitle)}</div>`);
    const html = data.works
      .map((w, i) => {
        const desc = isEn ? w.descEn : w.desc;
        return (
          `<div class="term-list-row term-wrap-row">` +
          `<span class="idx">${String(i + 1).padStart(2, '0')}</span>` +
          `${link(w.url, w.name, true)}` +
          `<span class="desc">${esc(desc)}</span>` +
          `</div>`
        );
      })
      .join('');
    pushHTML(html);
  };

  const renderCatFriends = () => {
    const t = strings();
    pushHTML(`<div class="term-help-title">${esc(t.friendsTitle)}</div>`);
    const html = data.friends
      .map((f) => `<div class="term-list-row term-wrap-row">${link(f.url, f.name, true)}<span class="desc">${esc(f.desc)}</span></div>`)
      .join('');
    pushHTML(html);
  };

  const renderCatContact = () => {
    const t = strings();
    pushHTML(`<div class="term-help-title">${esc(t.contactTitle)}</div>`);
    const rows: Array<[string, string]> = [
      ['email', data.email],
      ['github', data.github],
      ['bilibili', data.bilibili],
      ['qq', data.qq],
    ];
    const html = rows
      .map(
        ([k, v]) =>
          `<div class="term-kv"><b>${esc(k)}</b><span>` +
          (k === 'email' ? link(`mailto:${v}`, v) : k === 'qq' ? esc(v) : link(v, v, true)) +
          `</span></div>`,
      )
      .join('');
    pushHTML(html);
  };

  const renderCatPost = (n: number) => {
    const t = strings();
    if (!Number.isInteger(n) || n < 1 || n > data.posts.length) {
      const close = locale() === 'en' ? ')' : '）';
      pushLine(`${t.badPostIndex}${data.posts.length}${close}`, 'err');
      return;
    }
    const p = data.posts[n - 1]!;
    pushHTML(`<div class="term-help-title">${esc(t.postLabel)}</div>`);
    pushHTML(
      `<div class="term-kv">` +
        `<b>${esc(t.postLabel)}</b><span>${link(p.href, p.title)}</span>` +
        `<b>${esc(t.dateLabel)}</b><span>${esc(p.date)}</span>` +
        `<b>${esc(t.tagsLabel)}</b><span>${esc(p.tags.join(' · '))}</span>` +
        `<b>${esc(t.readTime)}</b><span>${p.minutes} ${esc(t.minuteUnit)}</span>` +
        `</div>`,
    );
    pushLine(p.desc);
  };

  const renderStats = () => {
    const t = strings();
    pushHTML(`<div class="term-help-title">${esc(t.statsTitle)}</div>`);
    const isEn = locale() === 'en';
    const rows: Array<[string, string]> = [
      ['Posts', String(data.stats.posts)],
      ['Works', String(data.stats.works)],
      ['Friends', String(data.stats.friends)],
      ['Words', data.stats.words],
      ['Uptime', `${data.stats.uptimeDays}${isEn ? ' days' : ' 天'}`],
    ];
    const html = rows
      .map(([k, v]) => `<div class="term-kv"><b>${esc(k)}</b><span>${esc(v)}</span></div>`)
      .join('');
    pushHTML(html);
  };

  const renderSearch = (query: string) => {
    const t = strings();
    const q = query.trim().toLowerCase();
    if (!q) {
      pushLine('search <keyword>', 'dim');
      return;
    }
    const isEn = locale() === 'en';
    const posts = data.posts.filter((p) =>
      `${p.title} ${p.desc} ${p.tags.join(' ')}`.toLowerCase().includes(q),
    );
    const works = data.works.filter((w) =>
      `${w.name} ${w.desc} ${w.descEn} ${w.tags.join(' ')}`.toLowerCase().includes(q),
    );
    const friends = data.friends.filter((f) => `${f.name} ${f.desc}`.toLowerCase().includes(q));
    if (!posts.length && !works.length && !friends.length) {
      pushLine(t.searchEmpty, 'dim');
      return;
    }
    pushHTML(`<div class="term-help-title">${esc(t.searchTitle)}: ${esc(query)}</div>`);
    if (posts.length) {
      pushHTML(`<div class="term-help-group">${esc(t.groupPosts)}</div>`);
      pushHTML(
        posts
          .map(
            (p) =>
              `<div class="term-list-row"><span class="idx">·</span>${link(p.href, p.title)}` +
              `<span class="desc">${esc(p.date)} · ${esc(p.desc)}</span></div>`,
          )
          .join(''),
      );
    }
    if (works.length) {
      pushHTML(`<div class="term-help-group">${esc(t.groupWorks)}</div>`);
      pushHTML(
        works
          .map(
            (w) =>
              `<div class="term-list-row"><span class="idx">·</span>${link(w.url, w.name, true)}` +
              `<span class="desc">${esc(isEn ? w.descEn : w.desc)}</span></div>`,
          )
          .join(''),
      );
    }
    if (friends.length) {
      pushHTML(`<div class="term-help-group">${esc(t.groupFriends)}</div>`);
      pushHTML(
        friends
          .map(
            (f) =>
              `<div class="term-list-row"><span class="idx">·</span>${link(f.url, f.name, true)}` +
              `<span class="desc">${esc(f.desc)}</span></div>`,
          )
          .join(''),
      );
    }
  };

  const setTheme = (target?: string) => {
    const t = strings();
    const cur = document.documentElement.dataset.theme === 'light' ? 'light' : 'dark';
    let next: 'dark' | 'light';
    if (!target || target === 'toggle') next = cur === 'dark' ? 'light' : 'dark';
    else if (target === 'dark' || target === 'light') next = target;
    else {
      pushLine(`theme: ${target}`, 'err');
      return;
    }
    if (next !== cur) document.getElementById('theme-toggle')?.click();
    pushLine(`${t.themeNow}${next}`);
  };

  const setSkin = (target?: string) => {
    const t = strings();
    let cur = document.documentElement.dataset.skin || 'frosted';
    try {
      cur = localStorage.getItem('woju-skin') || cur;
    } catch {
      /* ignore */
    }
    let next: 'frosted' | 'liquid';
    if (!target || target === 'toggle') next = cur === 'liquid' ? 'frosted' : 'liquid';
    else if (target === 'frosted' || target === 'liquid') next = target;
    else {
      pushLine(`skin: ${target}`, 'err');
      return;
    }
    if (next === cur) {
      pushLine(`${t.skinNow}${next}`);
      return;
    }
    pushLine(t.skinReload);
    window.setTimeout(() => document.getElementById('skin-toggle')?.click(), 120);
  };

  const setLang = (target?: string) => {
    const cur = locale();
    const raw = (target || '').toLowerCase();
    let next: Locale;
    if (!raw || raw === 'toggle') next = cur === 'zh' ? 'en' : 'zh';
    else if (raw === 'zh' || raw === 'cn' || raw === 'chinese') next = 'zh';
    else if (raw === 'en' || raw === 'english') next = 'en';
    else {
      pushLine(`lang: ${target}`, 'err');
      return;
    }
    if (next !== cur) document.getElementById('lang-toggle')?.click();
    const t = strings();
    pushLine(`${t.langNow}${next}`);
  };

  const doCopy = (target?: string) => {
    const t = strings();
    const map: Record<string, string> = {
      email: data.email,
      qq: data.qq,
      github: data.github,
      bilibili: data.bilibili,
    };
    if (!target || !(target.toLowerCase() in map)) {
      pushLine(t.copyNeed, 'err');
      return;
    }
    const key = target.toLowerCase();
    copyText(map[key]!);
    pushLine(`${t.copied} ${key} = ${map[key]}`);
  };

  const renderHistory = () => {
    const t = strings();
    if (!history.length) {
      pushLine(t.historyEmpty, 'dim');
      return;
    }
    history.forEach((cmd, i) => pushLine(`${String(i + 1).padStart(3, ' ')}  ${cmd}`));
  };

  const runCommand = (raw: string) => {
    const t = strings();
    const parts = raw.trim().split(/\s+/);
    const cmd = (parts[0] ?? '').toLowerCase();
    const args = parts.slice(1);
    switch (cmd) {
      case 'help':
      case '?':
        renderHelp();
        break;
      case 'ls':
      case 'll':
        renderLs();
        break;
      case 'open':
      case 'cd':
      case 'goto': {
        if (!args.length) {
          pushLine(`${cmd} <page>`, 'dim');
          break;
        }
        if ((cmd === 'open' || cmd === 'cd') && args[0] === 'post') {
          const n = Number(args[1]);
          if (Number.isInteger(n)) openPost(n);
          else renderPosts();
          break;
        }
        if (args.length === 1 && /^\d+$/.test(args[0]!)) {
          openPost(Number(args[0]));
          break;
        }
        openPage(args.join(' '));
        break;
      }
      case 'posts':
        renderPosts();
        break;
      case 'read': {
        const n = Number(args[0]);
        if (Number.isInteger(n)) openPost(n);
        else renderPosts();
        break;
      }
      case 'cat': {
        const sub = (args[0] ?? '').toLowerCase();
        if (sub === 'about') renderCatAbout();
        else if (sub === 'works') renderCatWorks();
        else if (sub === 'friends') renderCatFriends();
        else if (sub === 'contact') renderCatContact();
        else if (sub === 'post') {
          const n = Number(args[1]);
          if (Number.isInteger(n)) renderCatPost(n);
          else renderPosts();
        } else if (!sub) {
          renderPosts();
        } else {
          pushLine(`cat: ${sub}: No such file`, 'err');
        }
        break;
      }
      case 'search':
        renderSearch(args.join(' '));
        break;
      case 'stats':
        renderStats();
        break;
      case 'fastfetch':
      case 'neofetch':
      case 'ff':
        renderFastfetch();
        break;
      case 'theme':
        setTheme(args[0]);
        break;
      case 'skin':
        setSkin(args[0]);
        break;
      case 'lang':
        setLang(args[0]);
        break;
      case 'copy':
        doCopy(args[0]);
        break;
      case 'clear':
      case 'cls':
        output.replaceChildren();
        break;
      case 'history':
        renderHistory();
        break;
      case 'date':
        pushLine(new Date().toLocaleString(locale() === 'en' ? 'en-US' : 'zh-CN'));
        break;
      case 'pwd':
        pushLine(window.location.pathname);
        break;
      case 'whoami':
        pushLine(data.user);
        break;
      case 'echo':
        pushLine(args.join(' '));
        break;
      default:
        pushLine(`zsh: ${t.notFound} ${cmd}`, 'err');
        pushLine(t.tryHelp, 'dim');
    }
  };

  const submit = (raw: string) => {
    const cmd = raw.trim();
    input.value = '';
    if (!cmd) {
      pushHTML(`<div class="term-cmdline">${promptHtml()}</div>`);
      scheduleCaret(false);
      return;
    }
    history.push(cmd);
    histIdx = history.length;
    draft = '';
    pushHTML(`<div class="term-cmdline">${promptHtml(cmd)}</div>`);
    runCommand(cmd);
    input.focus({ preventScroll: true });
    scheduleCaret(false);
  };

  // 点击终端任意空白处聚焦输入框
  term.addEventListener('click', (e) => {
    const target = e.target as Element | null;
    if (target?.closest('a, button, input')) return;
    input.focus({ preventScroll: true });
  });

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    submit(input.value);
  });

  input.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (!history.length) return;
      if (histIdx === history.length) draft = input.value;
      histIdx = Math.max(0, histIdx - 1);
      input.value = history[histIdx] ?? '';
      input.setSelectionRange(input.value.length, input.value.length);
      scheduleCaret(false);
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (histIdx >= history.length) return;
      histIdx++;
      input.value = histIdx === history.length ? draft : history[histIdx] ?? '';
      input.setSelectionRange(input.value.length, input.value.length);
      scheduleCaret(false);
    } else if (e.key === 'Tab') {
      e.preventDefault();
      const value = input.value;
      const parts = value.split(/\s+/);
      const cmd = (parts[0] ?? '').toLowerCase();
      let pool: string[] = [];
      if (parts.length === 1) {
        pool = COMMAND_NAMES.filter((name) => name.startsWith(cmd));
      } else if (parts.length === 2) {
        const prefix = (parts[1] ?? '').toLowerCase();
        let candidates: string[] = [];
        if (['open', 'cd', 'goto'].includes(cmd)) {
          candidates = [...pageAliases(), ...data.posts.map((_, i) => String(i + 1))];
        } else if (cmd === 'cat') {
          candidates = ['about', 'works', 'friends', 'contact', 'post'];
        } else if (cmd === 'copy') {
          candidates = ['email', 'qq', 'github', 'bilibili'];
        } else if (cmd === 'theme') {
          candidates = ['dark', 'light'];
        } else if (cmd === 'skin') {
          candidates = ['frosted', 'liquid'];
        } else if (cmd === 'lang') {
          candidates = ['zh', 'en', 'cn'];
        } else if (cmd === 'read') {
          candidates = data.posts.map((_, i) => String(i + 1));
        }
        pool = candidates.filter((c) => c.startsWith(prefix));
      }
      if (!pool.length) return;
      if (pool.length === 1) {
        if (parts.length === 1) input.value = `${pool[0]} `;
        else {
          parts[1] = pool[0]!;
          input.value = `${parts.join(' ')} `;
        }
      } else {
        let common = pool[0]!;
        for (const item of pool.slice(1)) {
          let i = 0;
          while (i < common.length && i < item.length && common[i] === item[i]) i++;
          common = common.slice(0, i);
        }
        if (parts.length === 1 && common) input.value = common;
        else if (parts.length === 2 && common) {
          parts[1] = common;
          input.value = parts.join(' ');
        }
        pushLine(pool.join('   '), 'dim');
      }
      scheduleCaret(false);
    } else if (e.key === 'l' && e.ctrlKey) {
      e.preventDefault();
      output.replaceChildren();
    } else if (e.key === 'c' && e.ctrlKey) {
      if (input.selectionStart === input.selectionEnd) {
        e.preventDefault();
        input.value = '';
        pushHTML(`<div class="term-cmdline">${promptHtml('^C')}</div>`);
        scheduleCaret(false);
      }
    }
  });

  const runFromSuggestion = (cmd: string) => {
    const r = term.getBoundingClientRect();
    if (r.top < 0 || r.bottom > window.innerHeight) {
      window.scrollTo({ top: Math.max(0, window.scrollY + r.top - 96), behavior: 'smooth' });
    }
    submit(cmd);
  };
  document.querySelectorAll<HTMLButtonElement>('.term-chip, .tg-row').forEach((chip) => {
    chip.addEventListener('click', () => {
      const cmd = chip.dataset.cmd;
      if (cmd) runFromSuggestion(cmd);
    });
  });

  input.addEventListener('input', () => scheduleCaret(true));
  input.addEventListener('keyup', () => scheduleCaret(false));
  input.addEventListener('click', () => scheduleCaret(false));
  input.addEventListener('select', () => scheduleCaret(false));
  input.addEventListener('focus', () => scheduleCaret(false));
  input.addEventListener('blur', () => caretEl?.classList.remove('is-on', 'is-typing'));
  input.addEventListener('scroll', () => scheduleCaret(false), { passive: true });
  input.addEventListener('compositionend', () => scheduleCaret(true));
  document.addEventListener(
    'selectionchange',
    () => {
      if (document.activeElement === input) scheduleCaret(false);
    },
    sig,
  );

  const finePointer = window.matchMedia('(hover: hover) and (pointer: fine)').matches;

  const resetTerminal = () => {
    output.replaceChildren();
    history.length = 0;
    histIdx = 0;
    draft = '';
    input.value = '';
    memHistory.length = 0;
    updateWidgets();
    renderFastfetch();
    pushLine('');
    renderHint();
    syncTermInput(input);
    scheduleCaret(false);
    if (finePointer) input.focus({ preventScroll: true });
  };

  // 再次点击当前板块的导航链接：原地重置，不重复导航
  document.addEventListener(
    'click',
    (e) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = (e.target as Element | null)?.closest?.('a[href="/terminal/"]');
      if (!a) return;
      const path = window.location.pathname.replace(/\/$/, '') || '/';
      if (path !== '/terminal') return;
      e.preventDefault();
      e.stopPropagation();
      resetTerminal();
    },
    { capture: true, ...sig },
  );

  window.addEventListener(
    'pageshow',
    (e) => {
      if ((e as PageTransitionEvent).persisted) resetTerminal();
    },
    sig,
  );

  // 高熵信息到达后更新 fastfetch 的系统/内核详细版本
  void enrichClient(currentClient).then((info) => {
    currentClient = info;
    updateFastfetchRows(info);
  });

  // 每次进入板块都从干净状态开始：先跑 fastfetch，再提示 help
  resetTerminal();
}
