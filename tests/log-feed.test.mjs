import test from 'node:test';
import assert from 'node:assert/strict';
import {renderLogFeed,renderLogbook} from '../tools/logbook.mjs';

const original={
  repo:'Repo',sha:'abcdef0'+'a'.repeat(33),file:'src/测量 #1.mjs',date:'2026-01-01T00:20:00+08:00',
  zh:['边界 <1>','A & B'],en:['Bounds <1>','A & B'],
};
const later={...original,sha:'abcdef0'+'b'.repeat(33),date:'2026-02-01T00:20:00+08:00'};
test('the bilingual build feeds keep full immutable IDs, old bookmarks and actual update ordering',()=>{
  for(const lang of ['zh','en']){
    const base='https://ttkk-tk.github.io/log/'+(lang==='en'?'en/':'');
    const records=[later,original];
    const xml=renderLogFeed(lang,records),page=renderLogbook(lang,records);
    assert.ok(xml.includes('<id>'+base+'feed.xml</id>'));
    assert.equal((page.match(/id="entry-abcdef0"/g)||[]).length,1);
    for(const entry of records){
      assert.ok(xml.includes('<id>'+base+'#entry-'+entry.sha+'</id>'));
      assert.ok(page.includes('id="entry-'+entry.sha+'"'));
    }
    assert.ok(xml.indexOf(later.sha)<xml.indexOf(original.sha));
    assert.match(xml,/A &amp; B/);assert.match(xml,/&lt;1&gt;/);
    assert.match(xml,/%E6%B5%8B%E9%87%8F%20%231\.mjs/);
    const changed={...original,updated:'2026-03-02T05:10:00.000Z'};
    const refreshed=renderLogFeed(lang,[later,changed]);
    assert.ok(refreshed.indexOf(original.sha)<refreshed.indexOf(later.sha));
    assert.ok(refreshed.includes('<updated>'+changed.updated+'</updated>'));
    assert.ok(!renderLogFeed(lang,[]).includes('<entry>'));
  }
  assert.throws(()=>renderLogFeed('zh',[{...original,updated:'some day'}]));
});
