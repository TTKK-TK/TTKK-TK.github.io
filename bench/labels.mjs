export function benchLabels(lang){
  const t=(zh,en)=>lang==='en'?en:zh;
  const meta={
    score:{name:t('读回十六个音符','Read back the sixteen notes'),tool:'score',
      method:t('打开实际导出的 MIDI 文件，读出音高、起拍和速度。再从山体的原始高程取十六个点，独立换算音高。','Decode the exported MIDI file, then sample sixteen positions on the source terrain and independently convert their heights to pitches.'),
      scope:t('读数来自 MIDI 事件。MIDI 音高 60 表示中央 C，四分音符占 480 个时钟单位。','The numbers come from MIDI events. MIDI note 60 is middle C, and each quarter note occupies 480 ticks.'),
      rows:['midiHeader','midiPitch','midiStarts','midiGates','midiTempo','midiTicks']},
    clocks:{name:t('哪些钟差还能成立？','Which clock offsets still fit?'),tool:'clocks',
      method:t('把对端收发时刻换回本地时钟，逐个试整数毫秒的钟差。保留每轮中发出、到达、回复、返回顺序都成立的候选值。','Try each possible integer offset. Translate the peer timestamps to local time and keep candidates for which send, receive, reply and return occur in order.'),
      scope:t('这组模拟时间戳精确到整数毫秒。中点是可行区间的中点，可能与设置的真实钟差不同。','These simulated timestamps use integer milliseconds. The midpoint of the feasible interval can differ from the simulated clock offset.'),
      rows:['clockRounds','clockWire','clockPrefixes','clockJoint','clockMiddle']},
    water:{name:t('小格点的溢出高度','Spill levels on a small grid'),tool:'field',method:t('给同一张 5 × 5 高程图逐级涨水。找出每一格首次连到边界的水位，再对照作品的优先级洪泛结果。','Raise water through every distinct grid height. Compare the first edge-connected level of each cell against the tool’s priority flood.'),scope:t('格子可以向八个方向连接。同一水位可能通向多个出口；这里只要求实际路线通往其中之一。','Eight-direction connectivity is allowed. Several outlets may share a spill level; any admissible outlet is accepted.'),rows:['spill','increase','filled','validRoute']},
    routes:{name:t('换路以后还有多远','Shortest routes after closures'),tool:'routes',method:t('穷举起点到终点的所有简单路径，每条路独立加总毫秒数，再对照 Dijkstra 找到的全部最短路。','Enumerate every simple path between the endpoints, total its milliseconds, and compare all minimum-cost paths against Dijkstra.'),scope:t('图中七个节点均为虚构；只核对当前选中的端点和关线组合。','Checks the selected endpoints and closures in the fictional seven-node topology.'),rows:['routeCost','numberRoutes','routeList']},
    audio:{name:t('听不见的这 40 毫秒','Forty milliseconds of PCM'),tool:'jitter',method:t('把到达与截止事件重新排序，再打开实际生成的 WAV。每一个采样都与原曲或应有的零值逐个相减。','Sort arrival and playout events independently, then open the generated WAV. Compare every sample with its original value or scheduled silence.'),scope:t('原曲和到达时间是双方共享的输入。这里核对截止策略和输出采样，不评价音质。','The checks share the original score and arrival trace. They verify deadlines and output samples, without a listening-quality rating.'),rows:['deadline','packetState','packetDifferences','chosenNonzero','silentPackets','pcmLength','pcmDifferences']},
    print:{name:t('这张版画的矢量轮廓','Vector geometry of the print'),tool:'prints',method:t('从原始等高线另算投影，然后逐顶点核对导出的 SVG 顶面路径，检查画幅和内部引用。','Project the original contour rings independently. Check each exported cap vertex, physical dimensions, and internal references.'),scope:t('SVG 坐标保留两位小数，每轴容许误差 0.00501。侧壁和字形只查引用；这项检查不评估屏幕外观或纸上颜色。','SVG coordinates have two decimals; tolerance is 0.00501 per axis. Walls and glyphs receive reference checks only. Appearance and printed colors are outside this check.'),rows:['paperSize','viewBox','capPaths','ringDifferences','paintedCaps','wrongVertices','badLinks','vectorOnly']},
  };
  const rowNames={
    midiHeader:t('格式 / 轨数 / 每拍单位','Format / tracks / ticks per beat'),midiPitch:t('十六个 MIDI 音高','Sixteen MIDI pitches'),
    midiStarts:t('音符起点 / tick','Note onsets / ticks'),midiGates:t('音符按时结束且互不叠加','Notes finish in order without overlap'),
    midiTempo:t('每拍微秒数','Microseconds per beat'),midiTicks:t('结束位置 / tick','End of track / ticks'),
    clockRounds:t('每轮可行钟差 / ms','Offsets for each exchange / ms'),clockWire:t('各轮往返传输 / ms','Transit round trips / ms'),
    clockPrefixes:t('截至每轮的交集 / ms','Cumulative intersections / ms'),clockJoint:t('共同可行钟差 / ms','Joint offset interval / ms'),
    clockMiddle:t('区间中点 / ms','Interval midpoint / ms'),
    spill:t('中心溢出水位','Center spill level'),increase:t('25 格填高之和','Total fill, 25 cells'),filled:t('各格的填后高度','Filled height in each cell'),validRoute:t('水路抵达可达出口','Route reaches an admissible outlet'),
    routeCost:t('最短延迟 / ms','Shortest delay / ms'),numberRoutes:t('最短路线条数','Number of shortest routes'),routeList:t('全部最短路','All shortest routes'),
    deadline:t('所选包截止 / ms','Selected deadline / ms'),packetState:t('所选包状态','Selected packet state'),packetDifferences:t('分类或截止不符的包','Incorrect packet decisions'),chosenNonzero:t('所选包非零采样数','Nonzero samples in packet'),silentPackets:t('整包为零的段数','All-zero packet spans'),pcmLength:t('WAV 采样总数','WAV sample count'),pcmDifferences:t('不一致的采样数','Mismatching samples'),
    paperSize:t('实体画幅','Physical page size'),viewBox:'SVG viewBox',capPaths:t('顶面路径数（含底座）','Cap paths, including base'),ringDifferences:t('环结构有差异的路径','Paths with ring differences'),paintedCaps:t('顶面绘制次数有差异','Incorrect cap paint counts'),wrongVertices:t('超容差的顶点','Vertices beyond tolerance'),badLinks:t('缺失或外部引用','Missing or external references'),vectorOnly:t('仅有内置矢量绘制','Self-contained vector drawing'),
  };
  const labels={idle:t('尚未运行','Not run'),queued:t('已排队','Queued'),running:t('计算中','Running'),pass:t('通过','Pass'),difference:t('发现差异','Difference'),error:t('计算失败','Error'),canceled:t('已停止','Canceled')};
  return {meta,rowNames,labels};
}
