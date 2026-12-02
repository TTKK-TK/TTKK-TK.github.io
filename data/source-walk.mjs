// Lines refer to immutable Git objects, not the current working copies.
export const sourceWalk=[
  {
    id:'water',language:'C',repo:'BasinSketch',revision:'a859e129c8687128ffc8ff86b5e801ce69ca4a3f',
    demo:'/BasinSketch/',code:['core/basin.c',115,126,122],test:['tests/core_test.c',164,175,173],
    zh:['洼地的水要涨到多高才能流出？','从边界向内处理邻格。如果邻格比当前溢水高度低，便沿用当前高度。这样可以恢复洼地通向出口的最低水位。','450 张小地形里混入平地、凹地和缺测格。测试逐格与另一种算法对照。'],
    en:['How high must a depression fill before it drains?','Work inward from the boundary. If a neighbouring cell is lower than the current spill level, carry that level forward.','The test generates 450 small terrains, including flats and missing cells, and compares every grid with a separate reference.'],
  },
  {
    id:'schedule',language:'C++20',repo:'SlotMosaic',revision:'8d1b570dbed819f607910326279f6351d3dcd7a8',
    demo:'/SlotMosaic/',code:['core/solver.cpp',185,197,189],test:['tests/core_test.cpp',16,21,19],
    zh:['什么时候可以说这张课表已经最优？','搜索得到一张能用的课表后，程序还要检查搜索是否结束，或现有下界能否排除更好的解。输出里同时留下当前解与下界。','同一组输入分别给足搜索预算、只许查几个节点、只许做一次检验。测试要求返回不同的状态。'],
    en:['When is a timetable actually optimal?','After finding a feasible timetable, the solver checks whether the search finished or the bound rules out improvement. It returns the witness and the bound.','The same fixture runs with a full budget, a small node budget and one allowed check. The expected status differs in all three cases.'],
  },
  {
    id:'shifts',language:'Go',repo:'QueueWeave',revision:'bc401e8e96f303095fa7b13b6608f4ac6b8d346c',
    demo:'/QueueWeave/shifts/',code:['queue/shifts.go',73,83,80],test:['queue/shifts_test.go',156,164,161],
    zh:['已经下班的柜台，怎样记在办时间？','在相邻事件之间直接累计时长。柜台已经停止接单、手里仍有工单时，这段时长计入收尾时间。','独立的参照模型每毫秒检查一次柜台状态。两种计算方式对照，可以查出换班边界少算的一毫秒。'],
    en:['How do you count service after a desk closes?','Accumulate time between adjacent events. When a closed desk still holds a job, that interval also counts as draining time.','The reference advances one millisecond at a time and inspects each desk. Comparing the totals exposes mistakes at a shift boundary.'],
  },
  {
    id:'links',language:'Python',repo:'FolioDelta',revision:'98c726362c6baa8f2f445c31173a00e04a6f5c99',
    demo:'/FolioDelta/links.html',code:['foliodelta/links.py',82,89,85],test:['tests/test_links.py',49,58,55],
    zh:['文字相同，Word 链接还是原来那个吗？','工具逐项比较链接文字、目标和位置。整段文字相同时，它还会检查链接覆盖的字符范围。','样稿中四个链接发生变化，只有一个改了文字。断言分别核对了“下载观测表”的目标地址与文档内书签。'],
    en:['Can a Word link change without changing its label?','The comparison checks each link’s label, target and document location. When paragraph text stays unchanged it also checks the covered character range.','Four links change in the fixture. Only one changes its visible text. The checks inspect a download destination and an internal bookmark separately.'],
  },
  {
    id:'routes',language:'JavaScript',repo:'TTKK-TK.github.io',revision:'6937c0fd94049bd84203f418e40f56993de28c29',
    demo:'/routes/?off=DE',code:['routes/model.mjs',52,60,57],test:['routes/model.test.mjs',47,55,50],
    zh:['两条路一样快，会漏掉一条吗？','发现更短的路时更新距离和前驱。代价相同时，把另一个前驱也留下，之后就能还原两条同长的路。','十条链路共有 1,024 种通断组合，每组检查 49 对起终点。独立程序直接枚举简单路径。'],
    en:['What if two routes take exactly the same time?','A shorter path replaces the distance and predecessor. An equal cost adds another predecessor, so both routes can be reconstructed.','Ten links give 1,024 open/closed configurations. A separate enumeration of simple paths checks all 49 ordered endpoint pairs in each one.'],
  },
];
