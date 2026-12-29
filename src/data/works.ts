// 精选作品数据：描述取自各仓库 README / GitHub 简介，可随时修改补充
// repo: GitHub 仓库名；repos: 多仓库聚合（如插件合集，star 数取总和）；
// plugins: 合集作品的分仓库清单，每项带展示名与一句短说明，卡片里可分别点进仓库；
// homepage: 有独立官网/在线版的作品才填，卡片底部会多一个入口
// icon 已按无 emoji 要求移除
export interface WorkPlugin {
  repo: string;
  name: string;
  desc: string;
  descEn: string;
}

export interface Work {
  repo: string;
  name: string;
  desc: string;
  descEn: string;
  tags: string[];
  repos?: string[];
  plugins?: WorkPlugin[];
  homepage?: string;
  featured?: boolean;
}

export const works: Work[] = [
  {
    repo: 'GitSync',
    name: 'GitSync',
    desc: '交互式 Git 历史浏览器，在 git 之上加入更多便捷功能：可视化提交图、Diff、Blame 等等。',
    descEn:
      'An interactive Git history browser with extra conveniences on top of git: visual commit graph, Diff, Blame and more.',
    tags: ['TypeScript', 'Git', 'Desktop'],
    featured: true,
  },
  {
    repo: 'woGAer',
    name: 'woGAer',
    desc: '高性能本地桌面工具，用于自动化 GitHub Actions 打包流程。',
    descEn:
      'A high-performance local desktop tool for automating GitHub Actions packaging.',
    tags: ['JavaScript', 'Automation', 'Desktop'],
    featured: true,
  },
  {
    repo: 'media-downloader',
    name: 'media-downloader',
    desc: '多语言实现的 bilibili 视频 / 音频 / 封面下载器。',
    descEn:
      'Multi-language downloader for bilibili videos, audio and covers.',
    tags: ['Go', 'Python', 'CLI'],
    featured: true,
  },
  {
    repo: 'api-debugger',
    name: 'api-debugger',
    desc: '轻量级的本地优先 API 调试工具，Python × Rust，多线程并发，代理速度接近原生 HTTP 库。',
    descEn:
      'A lightweight local-first API debugging tool in Python × Rust with multithreaded concurrency.',
    tags: ['Rust', 'Python', 'Tooling'],
    featured: true,
  },
  {
    repo: 'error-translator',
    name: 'error-translator',
    desc: '多语言错误信息翻译器：粘贴一段报错，得到人话解释。',
    descEn: 'Paste an error, get a plain-language explanation — in multiple languages.',
    tags: ['HTML', 'i18n'],
    featured: true,
  },
  {
    repo: 'frp-manager',
    name: 'frp-manager',
    desc: '本地服务穿透内网自动生成公网地址，不需要公网 IP。',
    descEn: 'Expose local services through NAT and get a public URL — no public IP needed.',
    tags: ['Python', 'Network'],
    featured: true,
  },
  {
    repo: 'Arisu-Shrine',
    name: 'Arisu-Shrine',
    desc: '有栖神社论坛的开源版，安卓 App 与网页版双端，支持 Markdown 发帖、收藏夹、社务箱。',
    descEn:
      'The open-source build of the Arisu Shrine forum, for Android and web, with Markdown posting, collections and an inbox.',
    tags: ['Kotlin', 'Android', 'Web'],
    homepage: 'https://arisushrine.com',
    featured: true,
  },
  {
    repo: 'nonebot-plugin-group-heat',
    name: 'NoneBot 插件系列',
    desc: '群热度统计、话痨榜、消息神权撤回、B 站查询与下载……一组 NoneBot2 QQ 群机器人插件（group-heat / group-historian / helper-recall / bili-query / bilidownloader）。',
    descEn:
      'A family of NoneBot2 plugins for QQ groups: group heat stats, chatter rankings, recall helper, bilibili query & download.',
    tags: ['Python', 'NoneBot2', 'QQ Bot'],
    plugins: [
      {
        repo: 'nonebot-plugin-group-heat',
        name: 'group-heat',
        desc: '群热度统计',
        descEn: 'Group heat stats',
      },
      {
        repo: 'nonebot-plugin-group-historian',
        name: 'group-historian',
        desc: '话痨榜',
        descEn: 'Chatter ranking',
      },
      {
        repo: 'nonebot-plugin-helper-recall',
        name: 'helper-recall',
        desc: '消息撤回',
        descEn: 'Recall helper',
      },
      {
        repo: 'nonebot-plugin-bili-query',
        name: 'bili-query',
        desc: 'B 站查询',
        descEn: 'Bilibili query',
      },
      {
        repo: 'nonebot-plugin-bilidownloader-woju',
        name: 'bilidownloader',
        desc: 'B 站下载',
        descEn: 'Bilibili downloader',
      },
    ],
  },
];
