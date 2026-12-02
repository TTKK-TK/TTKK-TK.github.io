export const field = {
  zh:['一滴水的旅行','在首页的山体上选一格，看看一滴水会走哪条路。','/field/'],
  en:['Follow a raindrop','Pick a point on the homepage terrain and trace the water to an outlet.','/field/en/'],
};
export const routes = {
  zh:['两点之间','关闭一条链路，看看从 A 到 G 的消息会换哪条路。','/routes/'],
  en:['Between two nodes','Close a link and see how a message gets from A to G.','/routes/en/'],
};
export const labs = [
  {page:field,image:'lab-field.webp',alt:{zh:'从主峰走向北侧出口的白色水路',en:'A white drainage path from the peak to the northern outlet'},tag:{zh:'地形 · 汇流',en:'Terrain · Drainage'}},
  {page:routes,image:'lab-routes.webp',alt:{zh:'七个节点之间的最短路，沿 A、B、D、E 到 G',en:'The shortest route crosses A, B, D and E to reach G'},tag:{zh:'网络 · 寻路',en:'Networks · Routing'}},
  {page:{
    zh:['等高线版画','选印色、转山体，把等高线印成一张 A4 版画。','/prints/'],
    en:['Contour Press','Turn the relief and choose an ink to make an A4 contour print.','/prints/en/'],
  },image:'lab-prints.webp',alt:{zh:'靛蓝色印墨描出倾斜的山体等高线',en:'Indigo contour lines describe the slopes of a relief block'},tag:{zh:'几何 · 版画',en:'Geometry · Printmaking'}},
  {page:{
    zh:['迟到的音符','给同一段旋律多留 60 毫秒，听听有多少音符赶得上。','/jitter/'],
    en:['Jitter Studio','Give the same melody 60 more milliseconds of buffer and hear which notes arrive in time.','/jitter/en/'],
  },image:'lab-jitter.webp',alt:{zh:'120 个音频分组的到达延迟，以及两条播放截止线',en:'Arrival delays of 120 audio packets against two playout deadlines'},tag:{zh:'声音 · 网络',en:'Sound · Networks'}},
];

export const notes = [
  {repo:'BasinSketch',metric:'25',unit:{zh:'格',en:'cells'},
    zh:['挖低一格，水就改道了','把垭口从 16 米降到 8 米，两侧的出水口重新分配。','/notes/saddle/'],
    en:['One lower pass. A different outlet.','Lower a saddle from 16 to 8 metres and see where the basin drains.','/notes/en/saddle/']},
  {repo:'ToneWeft',metric:'1500',unit:{zh:'Hz',en:'Hz'},
    zh:['把一声长哨压低 30 分贝','用同一段音乐试听滤波前后，再读测量值。','/notes/whistle/'],
    en:['Turn one long whistle down by 30 dB.','Hear the same passage before and after filtering, then check the measurement.','/notes/en/whistle/']},
  {repo:'SlotMosaic',metric:'3',unit:{zh:'场',en:'moves'},
    zh:['教室关一节，三场课得搬','从 16 场活动的原课表出发，核对哪些课程必须移动。','/notes/room/'],
    en:['Close one period. Move three classes.','Start with the 16-session timetable and check which sessions must move.','/notes/en/room/']},
];
