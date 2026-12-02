import {ids,defaults,sources,edgeIds,terrainFixture,cleanInput,importInputs,exportRecord} from './cases.mjs';
import {readSharedCase,caseURL} from './share.mjs';

const $=id=>document.getElementById(id),en=document.documentElement.lang==='en',t=(zh,english)=>en?english:zh;
const base=new URL('../',import.meta.url);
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
const fields=$('fields'),saved={},inputs=structuredClone(defaults),status=Object.fromEntries(ids.map(id=>[id,'idle']));
let selected='water',ready=false,busy=false,token=0,job=[],phase='',active=null,lastURL='';
const linked=readSharedCase(location.search);
if(linked){selected=linked.id;inputs[selected]=linked.input;}
const make=(tag,content,klass)=>{const el=document.createElement(tag);if(content!==undefined)el.textContent=content;if(klass)el.className=klass;return el;};
function configure(key,value){
  try{inputs[selected]=cleanInput(selected,{...inputs[selected],[key]:value});}
  catch{return;}
  delete saved[selected];status[selected]='idle';$('file-status').textContent='';
  $('activity').textContent=t('条件已变，可以重新运行。','Inputs changed. Ready to rerun.');preview();refresh();
}
function row(labelText,el){const wrap=make('div',undefined,'row'),label=make('label',labelText);label.htmlFor=el.id;wrap.append(label,el);fields.append(wrap);}
function select(key,name,choices){
  const control=make('select');control.id='input-'+key;
  for(const [value,label] of choices)control.add(new Option(label,String(value)));
  control.value=String(inputs[selected][key]);control.addEventListener('change',()=>configure(key,typeof inputs[selected][key]==='number'?Number(control.value):control.value));row(name,control);
}
function range(key,label,min,max,step,suffix=''){
  const input=make('input');input.type='range';input.id='input-'+key;input.min=min;input.max=max;input.step=step;input.value=inputs[selected][key];input.className='range';
  const out=make('output',input.value+suffix);out.id='value-'+key;out.setAttribute('for',input.id);
  const wrap=make('div',undefined,'row'),l=make('label',label);l.htmlFor=input.id;wrap.append(l,out);fields.append(wrap,input);
  input.addEventListener('input',()=>{out.textContent=input.value+suffix;configure(key,Number(input.value));});
}
function conditionFields(){
  fields.replaceChildren();const id=selected,m=meta[id];$('title').textContent=m.name;$('method').textContent=m.method;
  $('original').textContent=t('打开原作','Open tool')+' ↗';
  if(id==='water')range('gate',t('东侧门槛高度','East sill height'),0,9,1);
  if(id==='routes'){
    const nodes=[...'ABCDEFG'].map(v=>[v,v]);select('from',t('起点','From'),nodes);select('to',t('终点','To'),nodes);
    fields.append(make('p',t('勾选要关闭的链路','Check links to close'),'small'));
    const links=make('div',undefined,'edges');
    for(const id of edgeIds){
      const l=make('label'),c=make('input');c.type='checkbox';c.value=id;c.checked=inputs.routes.closed.includes(id);
      c.addEventListener('change',()=>configure('closed',Array.from(links.querySelectorAll(':checked'),el=>el.value)));
      l.append(c,document.createTextNode(id));links.append(l);
    }fields.append(links);
  }
  if(id==='audio'){
    select('profile',t('到达轨迹','Arrival trace'),[['pulse',t('突发','Delay bursts')],['steady',t('平稳','Mild jitter')]]);
    range('buffer',t('播放缓冲','Playout buffer'),15,150,5,' ms');range('packet',t('包号','Packet'),1,120,1);
  }
  if(id==='print'){
    range('angle',t('观察方位','Azimuth'),0,345,15,'°');
    select('gap',t('取线间隔','Contour interval'),[[1,t('每一层','Every contour')],[2,t('每两层','Every second')],[3,t('每三层','Every third')]]);
    select('ink',t('印色','Ink'),[['moss',t('苔绿','Moss')],['indigo',t('靛蓝','Indigo')],['clay',t('陶红','Clay')]]);
  }
  if(id==='score'){
    select('line',t('取样剖面','Transect'),[['ridge',t('横剖面','Across the ridge')],['meridian',t('纵剖面','Meridian')],['ascent',t('左下到右上','Lower left to upper right')],['descent',t('左上到右下','Upper left to lower right')]]);
    select('scale',t('音阶','Scale'),[['major',t('大调','Major')],['minor',t('小调','Minor')]]);
    range('bpm',t('每分钟拍数','Beats per minute'),60,144,1);
  }
  if(id==='clocks'){
    select('mode',t('链路条件','Link conditions'),[['asym',t('往返不同速','Asymmetric')],['sym',t('往返同速','Symmetric')],['zero',t('零延迟','Zero delay')],['fault',t('第 4 轮时间戳偏移','Shifted fourth exchange')]]);
    range('count',t('交换轮数','Exchanges'),1,4,1);
    range('offset',t('模拟钟差','Simulated offset'),-60,60,1,' ms');
  }
  const links=$('source-links');links.replaceChildren(...sources[id].map(path=>{const a=make('a',path);a.href=new URL(path,base).href;return a;}));
  preview();
}
function preview(){
  const id=selected,c=inputs[id],dest=new URL(meta[id].tool+'/'+(en?'en/':''),base);
  const shared=caseURL(en?'en':'zh',id,c);
  $('case-address').href=shared.href;
  const alternate=document.querySelector('header .lang');
  const localized=new URL(alternate.href);
  localized.search=shared.search;
  alternate.href=localized.href;
  $('share-status').textContent='';
  $('case-copy-fallback').hidden=true;
  if(id==='routes')dest.search=new URLSearchParams({from:c.from,to:c.to,off:c.closed.join(',')});
  if(id==='audio')dest.search=new URLSearchParams({net:c.profile,a:c.buffer});
  if(id==='print')dest.search=new URLSearchParams({a:c.angle,gap:c.gap,ink:c.ink});
  if(id==='score')dest.search=new URLSearchParams({line:c.line,scale:c.scale,bpm:c.bpm});
  if(id==='clocks')dest.search=new URLSearchParams({mode:c.mode,n:c.count,z:c.offset});
  $('original').href=dest.href;
  const area=$('preview');area.replaceChildren();if(selected!=='water')return;
  const grid=terrainFixture(inputs.water.gate);
  const sheet=make('div',undefined,'terrain');sheet.setAttribute('role','img');sheet.setAttribute('aria-label',t('5×5 原始高度，逐行：','5 by 5 original heights, row-major: ')+grid.join(', '));
  grid.forEach((v,i)=>{const cell=make('span',String(v),i===12?'start':i===14?'gate':undefined);cell.style.backgroundColor='hsl(94 21% '+(89-v*2.8)+'%)';sheet.append(cell);});
  area.append(sheet,make('p',t('方框标出中心落点和东侧门槛。','Outlined cells mark the center drop and the east sill.'),'small'));
}
function display(value,key){
  const interval=x=>x?'['+x.join(', ')+']':t('空集','Empty');
  if(key==='clockRounds'||key==='clockPrefixes')return value.map((v,i)=>(i+1)+'. '+interval(v)).join('\n');
  if(key==='clockJoint')return interval(value);
  if(key==='clockMiddle'&&value===null)return t('无可行区间','No interval');
  if(['midiPitch','midiStarts','clockWire'].includes(key))return value.join(', ');
  if(key==='midiHeader')return value.join(' / ');
  if(value===null)return t('不可达','Unreachable');
  if(typeof value==='boolean')return value?t('是','Yes'):t('否','No');
  if(Array.isArray(value)){
    if(key==='filled')return [0,5,10,15,20].map(i=>value.slice(i,i+5).join('  ')).join('\n');
    return value.length?value.join(key==='routeList'?'\n':' × '):t('无','None');
  }
  if(key==='packetState')return {onTime:t('按时','On time'),late:t('迟到','Late'),lost:t('丢失','Lost')}[value]||value;
  return String(value);
}
function record(){
  const id=selected,r=saved[id],area=$('record');area.replaceChildren();
  $('outcome').textContent=labels[status[id]]+(r?.comparisons?' · '+r.comparisons.filter(c=>c.match).length+'/'+r.comparisons.length:'');
  if(r?.status==='error')area.append(make('p',r.message,'blank'));
  const table=make('table',undefined,'record-table'),head=make('thead'),hr=make('tr');
  for(const v of [t('核对项','Check'),t('作品结果','Product'),t('独立复算','Reference')])hr.append(make('th',v));
  head.append(hr);const body=make('tbody');
  for(const key of meta[id].rows){
    const c=r?.comparisons?.find(v=>v.key===key),tr=make('tr'),th=make('th');th.scope='row';
    if(c){const mark=make('span',c.match?'✓':'≠','mark');mark.setAttribute('aria-label',labels[c.match?'pass':'difference']);th.append(mark);if(!c.match)tr.className='bad';}
    th.append(document.createTextNode(rowNames[key]));
    tr.append(th,make('td',c?display(c.actual,key):'—','value'),make('td',c?display(c.expected,key):'—','value'));body.append(tr);
  }
  table.append(head,body);area.append(table);
  if(r?.evidence){
    const e=r.evidence;let line;
    if(id==='water')line=t('中心水路：','Center route: ')+e.routeIndices.map(i=>'('+(i%5+1)+','+(Math.floor(i/5)+1)+')').join(' → ');
    if(id==='routes')line=t('枚举到的简单路径：','Simple paths enumerated: ')+e.simplePathsEnumerated+' · '+t('已定节点 ','Settled ')+e.settled.join(' → ');
    if(id==='audio')line='#'+e.sequence+' · '+t('发送 ','sent ')+e.sendMs+' ms · '+(e.arrivalMs===null?t('未到达','never arrived'):t('到达 ','arrived ')+e.arrivalMs+' ms');
    if(id==='print')line=e.vertices+' '+t('个顶点 · SVG SHA-256 ','vertices · SVG SHA-256 ')+e.sha256;
    if(id==='score')line=e.notes.length+' '+t('个音符','notes')+' · '+e.bytes+' bytes · MIDI SHA-256 '+e.midiSha256;
    if(id==='clocks'){
      line=t('逐个检查了 ','Tried ')+e.offsetsExamined+t(' 个整数毫秒的钟差。',' integer-millisecond clock offsets.');
      const joint=r.comparisons.find(c=>c.key==='clockJoint');
      if(joint.match&&joint.actual===null)line+=t(' 两种方法都得到了空集，没有一个钟差能同时解释这些观测。',' Both methods found an empty intersection. No single offset explains all observations.');
    }
    area.append(make('p',line,'computed'));
  }
  area.append(make('p',meta[id].scope,'scope'));
  if(r?.evidence){const details=make('details',undefined,'evidence'),summary=make('summary',t('查看计算明细和输入','Inspect evidence and input'));
    details.append(summary,make('pre',JSON.stringify({input:r.input,...r.evidence},null,2)));area.append(details);}
}
function refresh(){
  ids.forEach(id=>{$('state-'+id).textContent=labels[status[id]];document.querySelector('[data-case='+id+']').setAttribute('aria-pressed',String(id===selected));});
  $('inputs').disabled=busy;$('one').disabled=!ready||busy;$('all').disabled=!ready||busy;
  $('cancel').hidden=!busy;$('load').disabled=busy;$('restore').disabled=busy;$('download').disabled=busy||!Object.keys(saved).length;record();
}
function idleSummary(){const completed=Object.keys(saved).length;return completed?t('已完成 ','Completed ')+completed+' / '+ids.length:t('等待你开始。','Ready when you are.');}
let worker;
function fail(message){
  if(busy)for(const id of job)if(!saved[id]){status[id]='error';saved[id]={caseId:id,input:structuredClone(inputs[id]),status:'error',message,sources:sources[id]};}
  busy=false;ready=false;$('activity').textContent=message;refresh();
}
try{
  worker=new Worker(new URL('worker.mjs',import.meta.url),{type:'module'});
  worker.addEventListener('message',({data})=>{
    if(data.type==='ready'){ready=true;$('activity').textContent=idleSummary();refresh();return;}
    if(data.token!==token)return;
    if(data.type==='case'){active=data.id;status[active]='running';}
    if(data.type==='phase'){phase=data.phase;$('activity').textContent=meta[data.id].name+' · '+(phase==='product'?t('正在运行作品','Running product'):t('正在独立复算','Computing reference'));}
    if(data.type==='result'){saved[data.id]=data.result;status[data.id]=data.result.status;}
    if(data.type==='failure'){status[data.id]='error';saved[data.id]={caseId:data.id,input:structuredClone(inputs[data.id]),status:'error',message:data.message,sources:sources[data.id]};}
    if(data.type==='done'||data.type==='canceled'){
      busy=false;active=null;for(const id of job)if(['running','queued'].includes(status[id]))status[id]='canceled';
      $('activity').textContent=(data.type==='canceled'?t('已停止。','Canceled. '):'')+idleSummary();
    }
    refresh();
  });
  worker.addEventListener('error',()=>fail(t('本地计算模块加载失败。请刷新重试。','The local computation module could not load. Refresh to retry.')));
}catch{fail(t('当前浏览器无法启动模块 Worker。','This browser could not start a module worker.'));}
function start(items){
  if(!ready||busy)return;job=items;busy=true;active=null;token++;
  for(const id of items){delete saved[id];status[id]='queued';}
  $('file-status').textContent='';$('activity').textContent=t('任务已排队。','Checks queued.');refresh();
  worker.postMessage({type:'start',token,ids:items,inputs});
}
$('all').addEventListener('click',()=>start(ids));$('one').addEventListener('click',()=>start([selected]));
$('copy-case').addEventListener('click',async()=>{
  const url=$('case-address').href;
  try{
    await navigator.clipboard.writeText(url);
    $('share-status').textContent=t('已复制这组输入的公开链接。','Copied the public link to these inputs.');
  }catch{
    const field=$('case-copy-fallback');field.value=url;field.hidden=false;field.focus();field.select();
    $('share-status').textContent=t('已选中网址，可以复制。','The address is selected for copying.');
  }
});
$('cancel').addEventListener('click',()=>{worker.postMessage({type:'cancel',token});$('activity').textContent=t('正在停止…','Canceling…');});
document.querySelectorAll('[data-case]').forEach(b=>b.addEventListener('click',()=>{selected=b.dataset.case;conditionFields();refresh();}));
$('download').addEventListener('click',()=>{
  const report=exportRecord(inputs,saved),url=URL.createObjectURL(new Blob([JSON.stringify(report,null,2)+'\n'],{type:'application/json'}));
  const a=make('a');a.href=url;a.download='reproduction-bench.json';a.click();if(lastURL)URL.revokeObjectURL(lastURL);lastURL=url;
});
$('load').addEventListener('click',()=>$('file').click());
function restore(contents){
  if(new TextEncoder().encode(contents).length>512*1024)throw Error('Record too large');
  const loaded=importInputs(JSON.parse(contents));if(busy)return;
  for(const id of ids){inputs[id]=loaded[id];status[id]='idle';delete saved[id];}
  conditionFields();refresh();$('activity').textContent=idleSummary();$('file-status').textContent=t('条件已载入，等待重新运行。','Inputs loaded. Run again to compute fresh results.');
}
$('restore').addEventListener('click',()=>{
  try{restore($('pasted').value);$('pasted').value='';}
  catch{$('file-status').textContent=t('JSON 无法载入，请检查格式和输入范围。','JSON not loaded. Check the format and input ranges.');}
});
$('file').addEventListener('change',async e=>{
  const file=e.target.files[0];if(!file||busy)return;
  try{
    if(file.size>512*1024)throw Error();
    const contents=await new Promise((resolve,reject)=>{
      const reader=new FileReader();reader.onload=()=>resolve(reader.result);reader.onerror=()=>reject(reader.error);reader.readAsText(file);
    });
    restore(contents);
  }catch{$('file-status').textContent=t('文件无法载入。可粘贴导出的 JSON，大小上限 512 KiB。','File not loaded. You can paste the exported JSON, up to 512 KiB.');}
  finally{e.target.value='';}
});
conditionFields();refresh();$('actions').hidden=false;$('lab').hidden=false;
