import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';

const require=createRequire(import.meta.url);
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const root=fileURLToPath(new URL('../../',import.meta.url));
const server=spawn(process.execPath,['tools/serve.mjs'],{cwd:root,env:{...process.env,PORT:'0'},windowsHide:true,stdio:['ignore','pipe','inherit']});
let browser;
try {
  const [line]=await once(server.stdout,'data',{signal:AbortSignal.timeout(10000)});
  const base=String(line).match(/http:\/\/[^\s]+/)[0];
  browser=await chromium.launch({executablePath:process.env.BROWSER_BIN||undefined});
  const context=await browser.newContext({colorScheme:'dark',viewport:{width:320,height:790},reducedMotion:'reduce'});
  const page=await context.newPage();
  const visit=async path=>{
    await page.goto(base+path);
    await page.locator('.reading-action').waitFor();
  };
  await visit('/notes/');
  assert.equal(await page.locator('html').getAttribute('data-reading-theme'),'dark');
  await page.locator('.reading-action').click();
  assert.equal(await page.locator('a.note-card:visible').count(),0);
  await page.locator('.reading-action').click();
  assert.equal(await page.locator('a.note-card:visible').count(),8);
  await visit('/notes/saddle/');
  await page.locator('.reading-action').click();
  await page.locator('.reading-bar summary').click();
  await page.locator('.reading-panel select').nth(1).selectOption('large');
  assert.ok(await page.locator('.story p').first().evaluate(el=>parseFloat(getComputedStyle(el).fontSize)>=20));
  await visit('/notes/en/');
  await page.locator('.reading-action').click();
  assert.equal(await page.locator('a.note-card:visible').count(),1);
  assert.ok((await page.locator('a.note-card:visible').getAttribute('href')).endsWith('/saddle/'));
  await visit('/pocket/en/saddle/');
  assert.equal(await page.locator('.reading-action').getAttribute('aria-pressed'),'true');
  await page.locator('.reading-action').click();
  await visit('/notes/en/saddle/');
  assert.equal(await page.locator('.reading-action').getAttribute('aria-pressed'),'false');
  await page.locator('.reading-bar summary').click();
  await page.locator('.reading-panel select').first().selectOption('light');
  await page.reload();
  assert.equal(await page.locator('html').getAttribute('data-reading-theme'),'light');
  assert.equal(await page.locator('html').getAttribute('data-reading-size'),'large');
  await page.locator('.reading-bar summary').click();
  await page.locator('.reading-panel select').first().selectOption('dark');
  const audit=process.env.READING_AXE_FILE;
  const violations=[];
  for(const slug of ['','saddle/','whistle/','room/','beats/','reflog/','self-time/','figures/','shift/']){
    await visit('/notes/'+slug);
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'overflow '+slug);
    if(audit){
      await page.addScriptTag({path:audit});
      const failures=await page.evaluate(async()=>{
        const result=await axe.run(document,{runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa']}});
        return result.violations.map(v=>({id:v.id,nodes:v.nodes.slice(0,5).map(n=>[n.target,n.failureSummary])}));
      });
      if(failures.length) violations.push([slug,failures]);
    }
  }
  assert.deepEqual(violations,[],JSON.stringify(violations));
  console.log('Bookmarks, dark/light appearance, enlarged text and shared offline-reader preferences passed.');
}finally{await browser?.close();server.kill();}
