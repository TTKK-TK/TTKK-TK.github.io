import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {readFile,mkdir} from 'node:fs/promises';
import {join} from 'node:path';
import {studioFixture} from './fixtures/log-studio.mjs';

const engines=createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE||'playwright');
const engine=process.env.STUDIO_ENGINE||'chromium',shots=process.env.STUDIO_SCREENSHOTS;
const fixture=await studioFixture();let browser;
try{
  if(shots)await mkdir(shots,{recursive:true});
  browser=await engines[engine].launch({headless:true,executablePath:process.env.BROWSER_BIN||undefined});
  const context=await browser.newContext({viewport:{width:1250,height:900}}),requests=[],failures=[];
  context.on('request',r=>{if(/^https?:/.test(r.url()))requests.push(r.url());});
  const p=await context.newPage();p.on('pageerror',e=>failures.push(e.message));
  await p.goto(fixture.origin+'/__studio/');await p.getByRole('link',{name:'写制作日志'}).click();
  await p.locator('#commit-url').fill(fixture.url);await p.locator('#local').click();
  await p.locator('#picker').waitFor();assert.match(await p.locator('#metadata').innerText(),/Studio Fixture Author.*2024-05-07 00:30:45/);
  await p.locator('#folders').selectOption('tests');await p.locator('#files option[value="tests/检查 #1.mjs"]').waitFor({state:'attached'});
  await p.locator('#files').selectOption('tests/检查 #1.mjs');
  for(const [id,value] of [['zh-title','浏览器临时日志'],['zh-body','核对 A < B 与固定文件。'],['en-title','Temporary browser entry'],['en-body','Recorded locally against the exact Git file.']])await p.locator('#'+id).fill(value);
  await p.waitForFunction(()=>!document.querySelector('#save').disabled);
  await p.frameLocator('#preview').getByRole('heading',{name:'浏览器临时日志'}).waitFor();
  await p.locator('#language').selectOption('en');await p.frameLocator('#preview').getByRole('heading',{name:'Temporary browser entry'}).waitFor();
  assert.deepEqual(await fixture.data(),[]);
  await p.locator('#save').click();await p.waitForFunction(()=>document.querySelector('#status').textContent.includes('已保存到本机'));
  const initial=(await fixture.data())[0];assert.equal(initial.sha,fixture.sha);assert.equal(initial.author,'Studio Fixture Author');
  const feeds=async()=>{
    const current=(await fixture.data())[0];
    for(const [lang,path] of [['zh','/log/feed.xml'],['en','/log/en/feed.xml']]){
      const link=p.locator('a[href="'+path+'"]');assert.equal(await link.count(),1);
      const result=await p.evaluate(async href=>{
        const response=await fetch(href),xml=new DOMParser().parseFromString(await response.text(),'application/xml');
        const ns='http://www.w3.org/2005/Atom',entry=xml.getElementsByTagNameNS(ns,'entry')[0];
        const value=tag=>entry.getElementsByTagNameNS(ns,tag)[0].textContent;
        return {status:response.status,type:response.headers.get('content-type'),title:value('title'),body:value('summary'),updated:value('updated'),id:value('id')};
      },await link.getAttribute('href'));
      assert.equal(result.status,200);assert.match(result.type,/^application\/atom\+xml/);
      assert.deepEqual([result.title,result.body,result.updated],[...current[lang],current.updated]);assert.ok(result.id.endsWith('#entry-'+current.sha));
    }
  };
  await feeds();
  const other=await context.newPage();await other.goto(fixture.origin+'/__studio/log/');await other.locator('#entry').selectOption(fixture.sha);
  await p.locator('#zh-body').fill('第一扇窗口保留的草稿。');await p.waitForFunction(()=>!document.querySelector('#save').disabled);
  await other.locator('#zh-body').fill('第二扇窗口先保存的版本。');await other.waitForFunction(()=>!document.querySelector('#save').disabled);
  await other.locator('#save').click();await other.waitForFunction(()=>document.querySelector('#status').textContent.includes('已保存到本机'));
  await p.locator('#save').click();await p.locator('#conflict').waitFor();
  assert.equal(await p.locator('#zh-body').inputValue(),'第一扇窗口保留的草稿。');
  assert.match(await p.locator('#disk-version').innerText(),/第二扇窗口先保存的版本/);
  assert.equal((await fixture.data())[0].zh[1],'第二扇窗口先保存的版本。');assert.ok(await p.locator('#save').isDisabled());
  await p.locator('#resolve').click();await p.waitForFunction(()=>!document.querySelector('#save').disabled);
  await p.locator('#save').click();await p.waitForFunction(()=>document.querySelector('#status').textContent.includes('已保存到本机'));
  assert.equal((await fixture.data())[0].zh[1],'第一扇窗口保留的草稿。');
  const localPage=await context.newPage();await localPage.goto(fixture.origin+'/log/');assert.ok(await localPage.getByText('第一扇窗口保留的草稿。').isVisible());
  const rendered=await readFile(join(fixture.root,'log','en','index.html'),'utf8');assert.match(rendered,/Temporary browser entry/);
  await feeds();
  await p.setViewportSize({width:320,height:690});assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  if(shots)await p.screenshot({path:join(shots,'studio-log-mobile.png'),fullPage:true});
  assert.ok(requests.every(url=>new URL(url).origin===fixture.origin));assert.deepEqual(failures,[]);
  console.log(engine+' verified launcher navigation, local Git proof, bilingual preview/save and disk-vs-draft conflict resolution inside a disposable checkout.');
}finally{await browser?.close();await fixture.close();}
