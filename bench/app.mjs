import {ids,defaults,sources,edgeIds,terrainFixture,cleanInput,importInputs,exportRecord} from './cases.mjs';
import {readSharedCase,caseURL} from './share.mjs';
import {benchLabels} from './labels.mjs';
import {renderBenchReport} from './report.mjs';

const $=id=>document.getElementById(id),en=document.documentElement.lang==='en',t=(zh,english)=>en?english:zh;
const base=new URL('../',import.meta.url);
const {meta,rowNames,labels}=benchLabels(en?'en':'zh');
const fields=$('fields'),saved={},inputs=structuredClone(defaults),status=Object.fromEntries(ids.map(id=>[id,'idle']));
let selected='water',ready=false,busy=false,token=0,job=[],phase='',active=null,lastURL='';
const linked=readSharedCase(location.search);
if(linked){selected=linked.id;inputs[selected]=linked.input;}
function independentDelays(c){
  return {forward:c.mode==='zero'?defaults.clocks.forward:c.forward,
    reverse:['zero','sym'].includes(c.mode)?defaults.clocks.reverse:c.reverse};
}
let clockDelays=independentDelays(inputs.clocks);
const make=(tag,content,klass)=>{const el=document.createElement(tag);if(content!==undefined)el.textContent=content;if(klass)el.className=klass;return el;};
function configure(key,value){
  const restoreDelays=selected==='clocks'&&key==='mode'?clockDelays:{};
  try{inputs[selected]=cleanInput(selected,{...inputs[selected],...restoreDelays,[key]:value});}
  catch{return;}
  if(selected==='clocks'&&['forward','reverse'].includes(key))clockDelays[key]=value;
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
    range('forward',t('首轮去程 A → B','First outbound trip A → B'),0,80,1,' ms');
    range('reverse',t('首轮回程 B → A','First return trip B → A'),0,80,1,' ms');
    range('work',t('首轮 B 处理','First peer turnaround'),0,24,1,' ms');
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
  if(id==='audio')dest.search=new URLSearchParams({net:c.profile,a:c.buffer,p:c.packet});
  if(id==='print')dest.search=new URLSearchParams({a:c.angle,gap:c.gap,ink:c.ink});
  if(id==='score')dest.search=new URLSearchParams({line:c.line,scale:c.scale,bpm:c.bpm});
  if(id==='clocks'){
    dest.search=new URLSearchParams({mode:c.mode,f:c.forward,r:c.reverse,p:c.work,n:c.count,z:c.offset});
    for(const key of ['forward','reverse']){
      const control=$('input-'+key);control.value=c[key];$('value-'+key).textContent=c[key]+' ms';
      control.disabled=c.mode==='zero'||(key==='reverse'&&c.mode==='sym');
    }
  }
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
  $('download-record').disabled=busy||!ids.some(id=>saved[id]||status[id]==='canceled');
}
function idleSummary(){const completed=Object.keys(saved).length;return completed?t('已完成 ','Completed ')+completed+' / '+ids.length:t('等待你开始。','Ready when you are.');}
let worker;
function fail(message){
  if(busy)for(const id of job)if(!saved[id]){
    if(id===active){status[id]='error';saved[id]={caseId:id,input:structuredClone(inputs[id]),status:'error',message,sources:sources[id]};}
    else status[id]='canceled';
  }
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
$('download-record').addEventListener('click',()=>{
  const lang=en?'en':'zh',html=renderBenchReport(lang,exportRecord(inputs,saved),status);
  const url=URL.createObjectURL(new Blob([html],{type:'text/html;charset=utf-8'}));
  const a=make('a');a.href=url;a.download='reproduction-bench-'+lang+'.html';a.click();
  if(lastURL)URL.revokeObjectURL(lastURL);lastURL=url;
  $('file-status').textContent=t('实验记录已生成，下载后可离线阅读或打印。','Record generated. Open the download to read offline or print.');
});
$('load').addEventListener('click',()=>$('file').click());
function restore(contents){
  if(new TextEncoder().encode(contents).length>512*1024)throw Error('Record too large');
  const loaded=importInputs(JSON.parse(contents));if(busy)return;
  for(const id of ids){inputs[id]=loaded[id];status[id]='idle';delete saved[id];}
  clockDelays=independentDelays(inputs.clocks);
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
