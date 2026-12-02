import test from 'node:test';
import assert from 'node:assert/strict';
import {defaults,ids,exportRecord,importInputs} from './cases.mjs';
import {caseURL} from './share.mjs';
import {compareRoutes,runCase} from './checks.mjs';
import {solve} from '../routes/model.mjs';
import {renderBenchReport} from './report.mjs';

const extreme={water:{gate:9},routes:{from:'G',to:'A',closed:['AB','AC','BD','BE','CD','CF','DE','DF','EG','FG']},
  audio:{profile:'steady',buffer:150,packet:120},print:{angle:345,gap:1,ink:'clay'},
  score:{line:'descent',scale:'minor',bpm:144},clocks:{mode:'fault',count:4,offset:-60,forward:0,reverse:80,work:24}};
const when='2030-01-02T03:04:05.000Z';
test('six boundary inputs preserve all 33 computed pairs, artifact hashes and high-density details',async()=>{
  const saved=Object.fromEntries(await Promise.all(ids.map(async id=>[id,await runCase(id,extreme[id])])));
  const record=exportRecord(extreme,saved);
  for(const lang of ['zh','en']){
    const html=renderBenchReport(lang,record,{},when);
    assert.equal((html.match(/data-match="true"/g)||[]).length,33);
    assert.equal((html.match(/data-state="pass"/g)||[]).length,6);
    for(const id of ids){
      assert.ok(html.includes(caseURL(lang,id,extreme[id]).href.replaceAll('&','&amp;')));
      for(const {key} of saved[id].comparisons)assert.ok(html.includes('data-check="'+key+'"'));
    }
    assert.ok(html.includes(saved.print.evidence.sha256)&&html.includes(saved.audio.evidence.renderedWavSha256)&&html.includes(saved.score.evidence.midiSha256));
    assert.ok(html.includes(JSON.stringify(saved.audio.evidence.arrivalMsByPacket)));
    assert.ok(html.includes('&quot;id&quot;:&quot;c39&quot;'));
    assert.equal(saved.print.evidence.perPath.length,40);
    assert.doesNotMatch(html,/<script\b|<img\b|<link\b|@import|url\(/i);
  }
});
test('an independently enumerated one-millisecond discrepancy shows 13 and 12; failed and canceled cases have no fabricated comparisons',()=>{
  const actual=solve(defaults.routes);actual.cost+=1;
  const routes=compareRoutes(defaults.routes,actual);
  const audio={caseId:'audio',status:'error',input:defaults.audio,message:'WAV sample <bad> <script>alert(1)</script>'};
  const record=exportRecord(defaults,{routes,audio});
  const html=renderBenchReport('en',record,{water:'canceled',print:'pass',score:'queued'},when);
  assert.match(html,/id="case-routes" data-state="difference"/);
  assert.match(html,/data-check="routeCost" data-match="false"[\s\S]*?<code>13<\/code>[\s\S]*?<code>12<\/code>/);
  assert.match(html,/1 of 6 cases returned comparisons\. 2 of 3 checks matched/);
  assert.match(html,/WAV sample &lt;bad&gt; &lt;script&gt;/);
  for(const [id,state] of [['audio','error'],['water','canceled'],['print','idle'],['score','queued']])assert.ok(html.includes('id="case-'+id+'" data-state="'+state+'"'));
  assert.equal((html.match(/data-check=/g)||[]).length,3);
  const loaded=importInputs({...record,cases:[{status:'pass',comparisons:[{actual:'forged'}]}]});
  const replay=renderBenchReport('en',exportRecord(loaded,{}),{},when);
  assert.equal((replay.match(/data-state="idle"/g)||[]).length,6);assert.doesNotMatch(replay,/forged|data-check=/);
  assert.throws(()=>renderBenchReport('en',{...record,inputs:{...record.inputs,routes:{...defaults.routes,to:'B'}}},{},when),/other conditions/);
});
