// 「贡献」板块配置：贡献过的高星仓库（100+ star）
// 每个仓库的 PR 由 contributions.astro 调用 GitHub 搜索接口按仓库分别抓取；
// fallbackPrs 为搜索接口限流时的静态兜底（真实 PR，实时数据可用时会被覆盖）
// plugins 为生态插件列表（star 数实时拉取）
export const contributions = {
  repos: [
    {
      repo: 'python/cpython',
      note: 'Python 官方解释器仓库',
      noteEn: 'The official Python interpreter repository',
      fallbackPrs: [
        {
          number: 153263,
          title: 'gh-152798: update sys.thread_info.lock documentation to match implementation',
          url: 'https://github.com/python/cpython/pull/153263',
          merged: true,
        },
        {
          number: 152994,
          title: "gh-152798: Revert sys.thread_info.lock to 'semaphore'/None for consistency",
          url: 'https://github.com/python/cpython/pull/152994',
          merged: false,
          state: 'closed',
        },
        {
          number: 152970,
          title: 'gh-152959: Fix IndexError when <key> appears outside <dict>',
          url: 'https://github.com/python/cpython/pull/152970',
          merged: false,
          state: 'closed',
        },
      ],
    },
    {
      repo: 'fastfetch-cli/fastfetch',
      note: '高性能系统信息工具',
      noteEn: 'A fast, feature-rich system information tool',
      fallbackPrs: [
        {
          number: 2791,
          title: 'Base64: fixes misaligned 32-bit load',
          url: 'https://github.com/fastfetch-cli/fastfetch/pull/2791',
          merged: true,
        },
      ],
    },
    {
      repo: 'nonebot/nonebot2',
      note: 'NoneBot2 跨平台机器人框架',
      noteEn: 'Cross-platform bot framework for NoneBot2',
      plugins: [
        'nonebot-plugin-group-heat',
        'nonebot-plugin-group-historian',
        'nonebot-plugin-helper-recall',
        'nonebot-plugin-bili-query',
        'nonebot-plugin-bilidownloader-woju',
      ],
    },
  ],
} as const;
