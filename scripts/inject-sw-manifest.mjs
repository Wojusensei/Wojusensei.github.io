// 构建最后一步：扫描 dist 生成 Service Worker 预缓存清单并注入 dist/sw.js
// 只预缓存核心壳：HTML 页面 + CSS + 入口/页面 JS + 小图标/指针 + 小图（<=64KB）
// 字体分片、文章封面、友链头像等大资源不进安装预缓存，改由运行时按需请求并写入缓存，
// 避免首次访问时 SW 安装和页面加载抢带宽（此前的清单约 4.2MB）
import { readdir, readFile, writeFile, stat } from 'node:fs/promises';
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
const sizes = new Map();
for (const f of files) {
  try { sizes.set(f, (await stat(f)).size); } catch { /* 忽略 */ }
}

const all = files.filter((f) => {
  const rel = relative(dist, f).split(/[\\/]/).join('/');
  if (rel === 'sw.js' || rel.endsWith('.map')) return false;
  if (rel.startsWith('fonts/ns2/')) return false; // 字体分片运行时按需缓存
  const size = sizes.get(f) ?? 0;
  if (rel.startsWith('donate/')) return size <= 400 * 1024; // 赞赏码必须离线可用
  if (rel.startsWith('friends/')) {
    // 友链头像体积大不预缓存；卡片背景图较小，一起预缓存避免首次切换回友链页重复请求
    return rel.startsWith('friends/shots/') && size <= 150 * 1024;
  }
  if (rel.endsWith('.html')) return true;
  if (rel.endsWith('.css')) return true;
  if (rel.endsWith('.js')) return size <= 200 * 1024; // 排除懒加载的点击特效大块
  if (rel.startsWith('cursors/')) return true;
  if (rel === 'favicon.png' || rel === 'apple-touch-icon.png') return true;
  if (rel.startsWith('images/')) return size <= 64 * 1024; // 只留小图，大封面/背景运行时缓存
  return false;
});

const urls = [...new Set(all.map(urlOf))].sort();
let sw = await readFile(swPath, 'utf8');
if (!sw.includes('self.__WOJU_PRECACHE = [];')) {
  console.error('sw.js 中找不到预缓存占位符，未注入清单');
  process.exit(1);
}
sw = sw.replace('self.__WOJU_PRECACHE = [];', `self.__WOJU_PRECACHE = ${JSON.stringify(urls)};`);
await writeFile(swPath, sw);
console.log(`SW 预缓存清单：${urls.length} 项（核心壳）`);
