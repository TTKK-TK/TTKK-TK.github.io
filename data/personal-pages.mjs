export const field = {
  zh: ['一滴水的旅行', '在首页的山体上选一格，看看一滴水会走哪条路。', '/field/'],
  en: [
    'Follow a raindrop',
    'Pick a point on the homepage terrain and trace the water to an outlet.',
    '/field/en/',
  ],
};
export const routes = {
  zh: ['两点之间', '关闭一条链路，看看从 A 到 G 的消息会换哪条路。', '/routes/'],
  en: ['Between two nodes', 'Close a link and see how a message gets from A to G.', '/routes/en/'],
};
export const labs = [
  {
    page: field,
    image: 'lab-field.webp',
    alt: {
      zh: '从主峰走向北侧出口的白色水路',
      en: 'A white drainage path from the peak to the northern outlet',
    },
    tag: { zh: '地形 · 汇流', en: 'Terrain · Drainage' },
    evidence: {
      revision: 'a5fe2ce4ee60a798dffd0f222cafa9dc7b024457',
      path: 'field/hydrology.test.mjs',
      zh: '水从主峰经过 33 格到达北侧出口，共有 666 格向这个出口汇流。',
      en: 'From the summit, water visits 33 cells. A total of 666 cells share its northern outlet.',
    },
  },
  {
    page: routes,
    image: 'lab-routes.webp',
    alt: {
      zh: '七个节点之间的最短路，沿 A、B、D、E 到 G',
      en: 'The shortest route crosses A, B, D and E to reach G',
    },
    tag: { zh: '网络 · 寻路', en: 'Networks · Routing' },
    evidence: {
      revision: '6937c0fd94049bd84203f418e40f56993de28c29',
      path: 'routes/model.test.mjs',
      zh: '从 A 到 G 默认需 10 毫秒。关闭 D–E 后，有两条同为 12 毫秒的最短路。',
      en: 'A to G takes 10 ms. Closing D–E gives two equally short 12 ms routes.',
    },
  },
  {
    page: {
      zh: ['等高线版画', '选印色、转山体，把等高线印成一张 A4 版画。', '/prints/'],
      en: [
        'Contour Press',
        'Turn the relief and choose an ink to make an A4 contour print.',
        '/prints/en/',
      ],
    },
    image: 'lab-prints.webp',
    alt: {
      zh: '靛蓝色印墨描出倾斜的山体等高线',
      en: 'Indigo contour lines describe the slopes of a relief block',
    },
    tag: { zh: '几何 · 版画', en: 'Geometry · Printmaking' },
    evidence: {
      revision: '72364633080eb3aa1608343c7e4bd1960b6fc3a7',
      path: 'prints/plate.test.mjs',
      zh: '同一张 A4 版画可导出矢量 SVG 和 2480 × 3508 像素、300 dpi 的 PNG。',
      en: 'The same A4 print exports as a vector SVG and a 2,480 × 3,508 PNG at 300 dpi.',
    },
  },
  {
    page: {
      zh: ['迟到的音符', '给同一段旋律多留 60 毫秒，听听有多少音符赶得上。', '/jitter/'],
      en: [
        'Jitter Studio',
        'Give the same melody 60 more milliseconds of buffer and hear which notes arrive in time.',
        '/jitter/en/',
      ],
    },
    image: 'lab-jitter.webp',
    alt: {
      zh: '120 个音频分组的到达延迟，以及两条播放截止线',
      en: 'Arrival delays of 120 audio packets against two playout deadlines',
    },
    tag: { zh: '声音 · 网络', en: 'Sound · Networks' },
    evidence: {
      revision: '9fb419732fe1adbee8006bbe4b0b8936f874c022',
      path: 'jitter/model.test.mjs',
      zh: '默认轨迹的缓冲从 35 增至 95 毫秒，迟到包从 53 个降到 14 个。',
      en: 'On the default trace, moving from 35 to 95 ms of buffer reduces late arrivals from 53 to 14.',
    },
  },
  {
    page: {
      zh: ['山脊谱', '沿同一座山取 16 个高程点，把它们听成四小节旋律。', '/score/'],
      en: [
        'Ridge Score',
        'Hear sixteen heights from one mountain as a four-bar melody.',
        '/score/en/',
      ],
    },
    image: 'lab-score.webp',
    alt: {
      zh: '山体剖面下方，16 个音按地势高低排成四小节',
      en: 'Sixteen notes follow the elevation profile across four bars',
    },
    tag: { zh: '地形 · 作曲', en: 'Terrain · Composition' },
    evidence: {
      revision: '22f3c766cbd6c34cd60222059f9025323cabc870',
      path: 'score/verify_audio.py',
      zh: '默认剖面第十个音是 C6，源自第 35 列、第 26 行相对高度 95.87 的格子。',
      en: 'The tenth note is C6 on the default transect, from column 35, row 26 at a relative height of 95.87.',
    },
  },
  {
    page: {
      zh: ['两只钟之间', '用四个时间戳估计钟差。去程和回程不一样快时，还能确定多少？', '/clocks/'],
      en: [
        'Between Two Clocks',
        'Estimate clock offset from four timestamps when the outward and return trips differ.',
        '/clocks/en/',
      ],
    },
    image: 'lab-clocks.webp',
    alt: {
      zh: '两条时钟时间线上标出消息发出、收到、回复和返回的四个时刻',
      en: 'Two timelines mark the send, receipt, reply and return timestamps',
    },
    tag: { zh: '网络 · 时间', en: 'Networks · Time' },
    evidence: {
      revision: '96f73ce8f930f120e6187a59dbcdbdc6267170e6',
      path: 'clocks/model.test.mjs',
      zh: '四轮交换将钟差收窄到 +10 至 +30 毫秒。实际钟差 +12 毫秒，区间中点仍偏高 8 毫秒。',
      en: 'Four exchanges bound the offset between +10 and +30 ms. The true offset is +12 ms, eight milliseconds below the midpoint.',
    },
  },
];

export const notes = [
  {
    repo: 'BasinSketch',
    metric: '25',
    unit: { zh: '格', en: 'cells' },
    zh: [
      '挖低一格，水就改道了',
      '把垭口从 16 米降到 8 米，两侧的出水口重新分配。',
      '/notes/saddle/',
    ],
    en: [
      'One lower pass. A different outlet.',
      'Lower a saddle from 16 to 8 metres and see where the basin drains.',
      '/notes/en/saddle/',
    ],
  },
  {
    repo: 'ToneWeft',
    metric: '1500',
    unit: { zh: 'Hz', en: 'Hz' },
    zh: ['把一声长哨压低 30 分贝', '用同一段音乐试听滤波前后，再读测量值。', '/notes/whistle/'],
    en: [
      'Turn one long whistle down by 30 dB.',
      'Hear the same passage before and after filtering, then check the measurement.',
      '/notes/en/whistle/',
    ],
  },
  {
    repo: 'SlotMosaic',
    metric: '3',
    unit: { zh: '场', en: 'moves' },
    zh: [
      '教室关一节，三场课得搬',
      '从 16 场活动的原课表出发，核对哪些课程必须移动。',
      '/notes/room/',
    ],
    en: [
      'Close one period. Move three classes.',
      'Start with the 16-session timetable and check which sessions must move.',
      '/notes/en/room/',
    ],
  },
];
