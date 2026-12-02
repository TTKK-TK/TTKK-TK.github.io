import {ids,sources,cleanInput} from './cases.mjs';
import {benchLabels} from './labels.mjs';
import {caseURL} from './share.mjs';

const escape=value=>String(value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
const raw=value=>escape(JSON.stringify(value));
const inputNames={
  gate:['东侧门槛高度','East sill height'],from:['起点','From'],to:['终点','To'],closed:['关闭的链路','Closed links'],
  profile:['到达轨迹','Arrival trace'],buffer:['缓冲 / ms','Playout buffer / ms'],packet:['包号','Packet number'],
  angle:['方位角 / °','Azimuth / °'],gap:['等高线层间隔','Contour layer interval'],ink:['印色','Ink'],
  line:['取样剖面','Transect'],scale:['音阶','Scale'],bpm:['速度 / BPM','Tempo / BPM'],
  mode:['往返条件','Exchange mode'],count:['交换轮数','Exchanges'],offset:['模拟钟差 / ms','Simulated offset / ms'],
  forward:['首轮去程 / ms','First outbound trip / ms'],reverse:['首轮回程 / ms','First return trip / ms'],work:['首轮对端处理 / ms','First peer turnaround / ms']
};
const css=`
*{box-sizing:border-box}html{color:#1f342b;background:#eaf0e8;font:16px/1.54 system-ui,"Microsoft YaHei",sans-serif}
body{max-width:58rem;margin:2rem auto;background:#fffef8;padding:clamp(1rem,5vw,3.5rem);overflow-wrap:anywhere}
h1,h2,h3,p,dl,ul{margin:0}h1,h2{letter-spacing:-.035em;line-height:1.17}h1{font-size:clamp(2rem,7vw,3.7rem);margin:.65rem 0 .9rem}
h2{font-size:1.65rem;margin-bottom:.65rem}h3{font-size:1.08rem;margin:1.1rem 0 .45rem}a{color:#236142;text-underline-offset:.16em}p+p{margin-top:.65rem}
header{border-top:5px solid #365d45;padding-top:.85rem}header small,.scope,.stamp{color:#42584b}.stamp{font-size:.87rem;margin-top:.9rem}
.counts{font-weight:750;border-block:1px solid #9cae98;padding:.85rem 0;margin:1.2rem 0}
ol{padding-left:1.55rem}.index li{padding:.28rem 0}.index a{font-weight:650}.index span{margin-left:.65rem}
article{margin-top:2.4rem;border-top:2px solid #47634f;padding-top:1rem}
.badge{display:inline-block;margin-bottom:.4rem;font-size:.82rem;font-weight:730;border:1px solid #8da38f;border-radius:.2rem;padding:.1rem .38rem}
.difference,.error{color:#752e24;border-color:#aa6a59}.scope,.method{line-height:1.52}
dl{display:grid;grid-template-columns:minmax(8.5rem,32%) minmax(0,1fr);gap:.32rem .8rem}
dt{color:#435b4b}dd{margin:0}code{font: .93em/1.45 ui-monospace,Consolas,"Microsoft YaHei",monospace;white-space:pre-wrap;overflow-wrap:anywhere}
table{width:100%;border-collapse:collapse;table-layout:fixed;text-align:left}th,td{vertical-align:top;border-bottom:1px solid #b6c6b2;padding:.45rem .4rem;overflow-wrap:anywhere}
thead th{font-size:.86rem;background:#e7efe3}.observations th:first-child{width:33%}.observations th[scope=row]{font-weight:600}.row-state{display:block;font-size:.8rem;color:#405b46}
[data-match=false] .row-state{color:#812f20;font-weight:750}.datum{padding:.35rem 0;border-bottom:1px solid #d4ded0}.datum h4{margin:.1rem 0;font-size:.91rem}
.values{padding-left:1.6rem;margin:.15rem 0}.values li{padding:.02rem 0}footer{margin-top:2rem;border-top:1px solid #9fae99;padding-top:.75rem;font-size:.85rem}
@media(max-width:450px){body{margin:0}dl{display:block}dd{margin-bottom:.4rem}.observations thead{display:none}.observations,.observations tbody,.observations tr,.observations td,.observations th[scope=row]{display:block;width:100%}.observations tr{border-bottom:1px solid #9eaf99;padding:.45rem 0}.observations td,.observations th[scope=row]{padding:.2rem 0;border:0}.observations td::before{content:attr(data-label);display:block;color:#435b4b;font-size:.8rem}}
@page{size:A4 portrait;margin:15mm 16mm}
@media print{html,body{background:white;color:#162d20;font-size:10pt}body{max-width:none;margin:0;padding:0}header{padding-top:3mm}h1{font-size:28pt}h2{font-size:18pt}.badge,h2,h3,h4,thead{break-after:avoid}article{margin:6mm 0 0;padding-top:3mm}
tr,.values li,.datum:not(.series),.index li{break-inside:avoid}thead{display:table-header-group}p{orphans:2;widows:2}.row-state{font-size:8pt}a{color:#204731}
article:is([data-state=idle],[data-state=canceled],[data-state=queued],[data-state=running]){break-before:auto;break-inside:avoid;margin-top:7mm}
}
`;

// Store raw JSON tokens for numeric comparisons, including null, booleans and array boundaries.
function details(evidence){
  return Object.entries(evidence||{}).map(([key,value])=>{
    const series=Array.isArray(value)&&value.length>0&&typeof value[0]==='object'&&value[0]!==null;
    const contents=series?'<ol class="values">'+value.map(v=>'<li><code>'+raw(v)+'</code></li>').join('')+'</ol>'
      :'<code>'+raw(value)+'</code>';
    return '<div class="datum'+(series?' series':'')+'"><h4>'+escape(key)+'</h4>'+contents+'</div>';
  }).join('');
}
function caseResult(id,record,states,expectedRows){
  const result=record.cases.find(r=>r.caseId===id);
  if(!result)return {state:['canceled','running','queued'].includes(states[id])?states[id]:'idle',rows:[]};
  if(result.status==='error')return {state:'error',message:result.message,rows:[]};
  const rows=result.comparisons;
  if(!Array.isArray(rows)||rows.length!==expectedRows.length||expectedRows.some((key,i)=>
    rows[i].key!==key||typeof rows[i].match!=='boolean'||!Object.hasOwn(rows[i],'actual')||!Object.hasOwn(rows[i],'expected')))
    throw Error('Incomplete case comparisons');
  return {state:rows.every(r=>r.match)?'pass':'difference',rows,evidence:result.evidence};
}
export function renderBenchReport(lang,record,states={},exportedAt=new Date().toISOString()){
  if(!['zh','en'].includes(lang)||record?.format!=='ttkk-reproduction-bench'||!Array.isArray(record.cases))throw Error('Invalid computation record');
  const en=lang==='en',t=(zh,english)=>en?english:zh;
  const {meta,rowNames,labels}=benchLabels(lang),title=t('本次实验记录','Experiment record');
  const cases=ids.map(id=>{
    const input=cleanInput(id,record.inputs[id]),result=record.cases.find(r=>r.caseId===id);
    if(result&&JSON.stringify(cleanInput(id,result.input))!==JSON.stringify(input))throw Error('Result belongs to other conditions');
    return {id,input,url:caseURL(lang,id,input).href,...caseResult(id,record,states,meta[id].rows)};
  });
  const compared=cases.filter(c=>c.rows.length),checks=compared.flatMap(c=>c.rows),matches=checks.filter(c=>c.match).length;
  const errors=cases.filter(c=>c.state==='error').length;
  const counts=t('已得出比较结果 '+compared.length+' / '+ids.length+' 组。'+checks.length+' 项中，'+matches+' 项一致，'+(checks.length-matches)+' 项有差异。另有 '+errors+' 组计算失败。',
    compared.length+' of '+ids.length+' cases returned comparisons. '+matches+' of '+checks.length+' checks matched; '+(checks.length-matches)+' differed. '+errors+' cases ended in error.');
  const contents=cases.map(c=>'<li><a href="#case-'+c.id+'">'+escape(meta[c.id].name)+'</a><span>'+escape(labels[c.state])+'</span></li>').join('');
  function section(c){
    const m=meta[c.id],values=Object.entries(c.input).map(([key,value])=>'<dt>'+escape(inputNames[key][en?1:0])+'</dt><dd><code>'+raw(value)+'</code></dd>').join('');
    const observed=t('实际观察','Observed'),reference=t('独立复算','Reference');
    const opening='<article id="case-'+c.id+'" data-state="'+c.state+'"><span class="badge '+c.state+'">'+escape(labels[c.state])+'</span><h2>'+escape(m.name)+'</h2>';
    const inputs='<h3>'+t('复现条件','Reproduction conditions')+'</h3><dl>'+values+'</dl><p><a class="replay" href="'+escape(c.url)+'">'+escape(c.url)+'</a></p>';
    if(!c.rows.length&&c.state!=='error')return opening+'<p>'+t('本次没有得到这组输入的比较结果。','This session returned no comparisons for these inputs.')+'</p>'+inputs+'</article>';
    let result='';
    if(c.rows.length){
      const rows=c.rows.map(r=>'<tr data-check="'+escape(r.key)+'" data-match="'+r.match+'"><th scope="row">'+escape(rowNames[r.key])+'<span class="row-state">'+(r.match?t('一致','Match'):t('差异','Difference'))+'</span></th><td data-label="'+observed+'"><code>'+raw(r.actual)+'</code></td><td data-label="'+reference+'"><code>'+raw(r.expected)+'</code></td></tr>').join('');
      result='<h3>'+t('逐项比较','Measured comparisons')+'</h3><table class="observations"><thead><tr><th>'+t('核对项','Check')+'</th><th>'+observed+'</th><th>'+reference+'</th></tr></thead><tbody>'+rows+'</tbody></table>'
        +'<h3>'+t('原始计算明细','Computation details')+'</h3>'+details(c.evidence);
    }else result='<p class="notice">'+(c.state==='error'?t('错误信息：','Error message: ')+escape(c.message||''):t('本次没有得到这组输入的比较结果。','This session returned no comparisons for these inputs.'))+'</p>';
    return opening+'<p class="method">'+escape(m.method)+'</p><p class="scope">'+escape(m.scope)+'</p>'+inputs+result
      +'<h3>'+t('计算源码','Calculation source files')+'</h3><ul>'+sources[c.id].map(path=>'<li><a href="https://ttkk-tk.github.io/'+escape(path)+'">'+escape(path)+'</a></li>').join('')+'</ul></article>';
  }
  return '<!doctype html><html lang="'+(en?'en':'zh-CN')+'"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="referrer" content="no-referrer"><meta http-equiv="Content-Security-Policy" content="default-src \'none\'; style-src \'unsafe-inline\'; base-uri \'none\'; form-action \'none\'"><title>'+title+' · TTKK-TK</title><style>'+css+'</style></head><body><header><small>TTKK-TK · '+t('亲手复算','Reproduction Bench')+'</small><h1>'+title+'</h1><p>'+t('这份文件保存了本页当前条件下实际返回的计算结果。打开一组公开链接，可以用相同输入重新运行。','This file records the calculations returned for the current inputs. Open a public case link to run the same conditions again.')+'</p><p class="stamp">'+t('导出时间（UTC）','Exported (UTC)')+' <time>'+escape(exportedAt)+'</time></p></header><main><p class="counts">'+counts+'</p><ol class="index">'+contents+'</ol>'+cases.map(section).join('')+'</main><footer>'+t('记录到此结束 · 亲手复算','End of record · Reproduction Bench')+'</footer></body></html>\n';
}
