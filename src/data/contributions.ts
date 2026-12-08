// 贡献页配置
// 高星仓库自动收录：站长提过 PR 且仓库 star ≥ 1000 的会由构建时的 GitHub 抓取自动上榜，
//   无需在这里登记（新增仓库只要提过 PR 就会自己出现，按 star 降序排列）
// notes：给已知仓库补一句简介（可选；没登记的仓库不显示简介行）
// manual：不按 PR 展示、而是展示生态插件列表的仓库（如 nonebot2），手动维护
export const contributions = {
  notes: {
    'python/cpython': {
      zh: 'Python 官方解释器仓库',
      en: 'The official Python interpreter repository',
    },
    'fastfetch-cli/fastfetch': {
      zh: '高性能系统信息工具',
      en: 'A fast, feature-rich system information tool',
    },
  } as Record<string, { zh: string; en: string }>,

  manual: [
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

// 手动卡片占用的仓库不参与自动收录，避免同一仓库出现两张卡
export const manualRepos: readonly string[] = contributions.manual.map((m) => m.repo);
