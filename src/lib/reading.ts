// 文章页阅读增强：顶部进度条、目录高亮、代码块语言标签与复制按钮。
// 纯原生实现；页面切换时通过 AbortController 统一回收监听。

import { getT, type Locale } from '../i18n/ui';

const LANG_LABELS: Record<string, string> = {
  cpp: 'C++',
  cxx: 'C++',
  c: 'C',
  h: 'C/C++',
  py: 'PYTHON',
  python: 'PYTHON',
  ts: 'TS',
  typescript: 'TS',
  js: 'JS',
  javascript: 'JS',
  text: 'TEXT',
  plaintext: 'TEXT',
  bash: 'BASH',
  sh: 'SHELL',
  shell: 'SHELL',
  json: 'JSON',
  yaml: 'YAML',
  yml: 'YAML',
  html: 'HTML',
  css: 'CSS',
  scss: 'SCSS',
  rust: 'RUST',
  rs: 'RUST',
  go: 'GO',
  sql: 'SQL',
  md: 'MARKDOWN',
  markdown: 'MARKDOWN',
};

let cleanup: (() => void) | null = null;

function currentT() {
  let locale: Locale = 'zh';
  try {
    locale = (localStorage.getItem('woju-lang') as Locale) || 'zh';
  } catch {
    /* 存储不可用时用默认语言 */
  }
  return getT(locale);
}

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
}

async function copyText(text: string) {
  try {
    await navigator.clipboard.writeText(text);
  } catch {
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
}

const COPY_ICON =
  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V6a2 2 0 0 1 2-2h9"/></svg>';
const CHECK_ICON =
  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m5 12 4 4 10-10"/></svg>';

function initCodeCopy(prose: HTMLElement, signal: AbortSignal) {
  const t = currentT();
  prose.querySelectorAll<HTMLPreElement>('pre').forEach((pre) => {
    if (pre.parentElement?.classList.contains('code-wrap')) return;
    const wrap = document.createElement('div');
    wrap.className = 'code-wrap';
    pre.parentNode?.insertBefore(wrap, pre);
    wrap.appendChild(pre);

    const raw = (
      pre.dataset.language ||
      pre.className.match(/language-([\w-]+)/)?.[1] ||
      ''
    ).toLowerCase();
    const lang = LANG_LABELS[raw] ?? (raw ? raw.toUpperCase() : 'CODE');

    const bar = document.createElement('div');
    bar.className = 'code-bar';
    bar.innerHTML =
      `<span class="code-lang">${escapeHtml(lang)}</span>` +
      `<button type="button" class="code-copy" aria-label="${escapeHtml(t.blog.copyCode)}" data-i18n-attr="aria-label:blog.copyCode">` +
      `${COPY_ICON}<span data-i18n="blog.codeCopy">${escapeHtml(t.blog.codeCopy)}</span></button>`;
    wrap.appendChild(bar);

    const btn = bar.querySelector<HTMLButtonElement>('.code-copy');
    if (!btn) return;
    btn.addEventListener(
      'click',
      async () => {
        const code = pre.querySelector('code')?.innerText ?? pre.innerText;
        await copyText(code);
        const tt = currentT();
        btn.classList.add('is-copied');
        btn.setAttribute('aria-label', tt.blog.codeCopied);
        const label = btn.querySelector('span');
        const icon = btn.querySelector('svg');
        if (label) label.textContent = tt.blog.codeCopied;
        if (icon) icon.outerHTML = CHECK_ICON;
        window.setTimeout(() => {
          if (!btn.isConnected) return;
          const now = currentT();
          btn.classList.remove('is-copied');
          btn.setAttribute('aria-label', now.blog.copyCode);
          const l = btn.querySelector('span');
          const i = btn.querySelector('svg');
          if (l) l.textContent = now.blog.codeCopy;
          if (i) i.outerHTML = COPY_ICON;
        }, 1500);
      },
      { signal },
    );
  });
}

function initProgressAndToc(article: HTMLElement, prose: HTMLElement, signal: AbortSignal) {
  const readbar = document.querySelector<HTMLElement>('.read-progress');
  const readfill = readbar?.querySelector<HTMLElement>('.read-progress-fill');
  const card = article.querySelector<HTMLElement>('.prose-card');
  if (!card) return;

  const headings = Array.from(prose.querySelectorAll<HTMLElement>('h2[id], h3[id]'));
  const links = Array.from(article.querySelectorAll<HTMLAnchorElement>('.toc-link'));
  const pctEl = article.querySelector<HTMLElement>('[data-toc-pct]');
  const fillEl = article.querySelector<HTMLElement>('.toc-fill');
  const navH = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--nav-h')) || 64;

  let ticking = false;
  const update = () => {
    ticking = false;
    const rect = card.getBoundingClientRect();
    const top = rect.top + window.scrollY;
    const bottom = top + card.offsetHeight;
    const vh = window.innerHeight;
    const start = top - navH - 20;
    const end = Math.max(start + 1, bottom - vh);
    const p = Math.min(1, Math.max(0, (window.scrollY - start) / (end - start)));

    if (readfill) readfill.style.transform = `scaleX(${p})`;
    readbar?.classList.toggle('is-on', p > 0.001 && window.scrollY < bottom);
    if (pctEl) pctEl.textContent = `${Math.round(p * 100)}%`;
    if (fillEl) fillEl.style.transform = `scaleX(${p})`;

    if (links.length && headings.length) {
      let activeId = '';
      const threshold = navH + 130;
      for (const h of headings) {
        if (h.getBoundingClientRect().top <= threshold) activeId = h.id;
        else break;
      }
      if (!activeId && p > 0.001) activeId = headings[0]?.id ?? '';
      links.forEach((a) => a.classList.toggle('is-active', a.dataset.target === activeId));
    }
  };

  const onScroll = () => {
    if (ticking) return;
    ticking = true;
    requestAnimationFrame(update);
  };

  window.addEventListener('scroll', onScroll, { passive: true, signal });
  window.addEventListener('resize', onScroll, { signal });
  links.forEach((a) =>
    a.addEventListener(
      'click',
      () => {
        const d = a.closest('details');
        if (d) d.removeAttribute('open');
      },
      { signal },
    ),
  );
  update();
}

export function initReading() {
  cleanup?.();
  const article = document.querySelector<HTMLElement>('article.post-article');
  const prose = article?.querySelector<HTMLElement>('.prose');
  if (!article || !prose) return;

  const ac = new AbortController();
  cleanup = () => ac.abort();
  initCodeCopy(prose, ac.signal);
  initProgressAndToc(article, prose, ac.signal);
}
