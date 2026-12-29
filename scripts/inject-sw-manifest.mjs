// 构建最后一步：扫描 dist 生成 Service Worker 预缓存清单并注入 dist/sw.js
// 预缓存内容：全部页面 + 带哈希的 CSS/JS + 星空底图 / 图标 / 指针（小文件）
// 字体分片按需预缓存：只收录站内文字实际用到的 unicode-range 分片（约 20 个 / 1.4MB，
//   而不是全部 101 个 / 5.9MB）——被墙或离线时页面和正文衬线字体都能从缓存出
// 刻意不预缓存：打赏码、友链底图（体积大、非首屏必需，运行时按需缓存）
import { readdir, readFile, writeFile } from 'node:fs/promises';
import { join, relative } from 'node:path';

const dist = join(process.cwd(), 'dist');
const swPath = join(dist, 'sw.js');

async function walk(dir) {
  const entries = await readdir(dir, { withFileTypes: true });
  const files = await Promise.all(entries.map((e) => {
    const p = join(dir, e.name);
    return e.isDirectory() ? walk(p) : Promise.resolve([p]);
  }));
  return files.flat();
}

function urlOf(file) {
  const rel = relative(dist, file).split(/[\\/]/).join('/');
  if (rel === 'index.html') return '/';
  if (rel.endsWith('.html')) {
    if (rel === '404.html') return '/404.html';
    return '/' + rel.replace(/index\.html$/, '').replace(/\.html$/, '');
  }
  return '/' + rel;
}

const files = await walk(dist);
const all = files.filter((f) => {
  const rel = relative(dist, f).split(/[\\/]/).join('/');
  if (rel === 'sw.js') return false;
  if (rel.endsWith('.map')) return false;
  if (rel.startsWith('donate/') || rel.startsWith('friends/shots/')) return false; // 大图运行时按需缓存
  return /\.(html|css|js|webp|png|jpg|cur)$/.test(rel);
});

// ---- 字体分片：按站内实际文字挑选需要的 unicode-range 分片 ----
async function pickFontSlices() {
  try {
    const cssPath = join(dist, 'fonts', 'noto-serif-sc-cjk.css');
    const css = await readFile(cssPath, 'utf8');
    const faces = [...css.matchAll(/src: url\(([^)]+)\)[^}]*unicode-range: ([^;]+);/g)].map((m) => ({
      url: m[1],
      ranges: m[2],
    }));
    if (!faces.length) return [];

    // 站内文字用的码点（只关心 CJK 及更宽的字符；拉丁等由系统字体兜底）
    const chars = new Set();
    for (const f of files.filter((p) => p.endsWith('.html'))) {
      const text = (await readFile(f, 'utf8'))
        .replace(/<script[\s\S]*?<\/script>/g, '')
        .replace(/<style[\s\S]*?<\/style>/g, '')
        .replace(/<[^>]+>/g, '');
      for (const ch of text) {
        const cp = ch.codePointAt(0);
        if (cp > 0x7f) chars.add(cp); // 非 ASCII 都收：中文、标点、花体符号（拉丁字母由系统字体兜底）
      }
    }

    const parseRanges = (str) => str.split(',').map((s) => s.trim()).map((s) => {
      const m = s.match(/U\+([0-9a-f]+)(?:-([0-9a-f]+))?/i);
      if (!m) return null;
      return [parseInt(m[1], 16), parseInt(m[2] || m[1], 16)];
    }).filter(Boolean);

    const need = new Set();
    for (const face of faces) {
      for (const [a, b] of parseRanges(face.ranges)) {
        let hit = false;
        for (let cp = a; cp <= b; cp++) {
          if (chars.has(cp)) { hit = true; break; }
        }
        if (hit) { need.add(face.url); break; }
      }
    }
    return [...need];
  } catch (err) {
    console.warn(`字体分片清单生成失败（跳过）：${err.message}`);
    return [];
  }
}

const fontUrls = await pickFontSlices();
const urls = [...new Set([...all.map(urlOf), ...fontUrls])].sort();
let sw = await readFile(swPath, 'utf8');
if (!sw.includes('self.__WOJU_PRECACHE = [];')) {
  console.error('sw.js 中找不到预缓存占位符，未注入清单');
  process.exit(1);
}
sw = sw.replace('self.__WOJU_PRECACHE = [];', `self.__WOJU_PRECACHE = ${JSON.stringify(urls)};`);
await writeFile(swPath, sw);
console.log(`SW 预缓存清单：${urls.length} 项（含字体分片 ${fontUrls.length} 个）`);
