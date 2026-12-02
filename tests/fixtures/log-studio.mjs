import {mkdtemp,mkdir,writeFile,rm,readFile} from 'node:fs/promises';
import {execFileSync} from 'node:child_process';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {renderLogFeed,renderLogbook} from '../../tools/logbook.mjs';
import {createStudio} from '../../tools/profile-studio.mjs';

export async function studioFixture(fetcher=()=>{throw Error('Unexpected network access');},{legacyFeeds=false}={}){
  const parent=await mkdtemp(join(tmpdir(),'ttkk-log-studio-')),root=join(parent,'TTKK-TK.github.io'),repo=join(parent,'StudioFixture');
  for(const p of [join(root,'data'),join(root,'en'),join(root,'log','en'),join(repo,'tests'),join(repo,'docs')])await mkdir(p,{recursive:true});
  const demo={role:'Local fixture',intro:'Test only',bio:'Isolated profile',bio2:'Temporary file'};
  await writeFile(join(root,'data','profile.json'),JSON.stringify({zh:demo,en:demo}));
  await writeFile(join(root,'index.html'),'<p>Local fixture</p>');await writeFile(join(root,'en','index.html'),'<p>Local fixture</p>');
  await writeFile(join(root,'data','logbook.json'),'[]\n');
  await writeFile(join(root,'log','index.html'),renderLogbook('zh',[]));await writeFile(join(root,'log','en','index.html'),renderLogbook('en',[]));
  if(!legacyFeeds){
    for(const [lang,file] of [['zh','log/feed.xml'],['en','log/en/feed.xml']])await writeFile(join(root,file),renderLogFeed(lang,[]));
  }
  await writeFile(join(repo,'tests','检查 #1.mjs'),'export const fixture = 1;\n');await writeFile(join(repo,'docs','readme.md'),'A disposable QA checkout.\n');
  const env={...process.env,GIT_CONFIG_NOSYSTEM:'1',GIT_CONFIG_GLOBAL:process.platform==='win32'?'NUL':'/dev/null',
    GIT_AUTHOR_NAME:'Studio Fixture Author',GIT_AUTHOR_EMAIL:'author@example.invalid',GIT_AUTHOR_DATE:'2024-05-06T12:30:45-04:00',
    GIT_COMMITTER_NAME:'Studio Fixture Committer',GIT_COMMITTER_EMAIL:'committer@example.invalid',GIT_COMMITTER_DATE:'2025-01-02T00:00:00Z'};
  const git=(...args)=>execFileSync('git',['-C',repo,'-c','core.hooksPath='+join(parent,'empty-hooks'),...args],{env,encoding:'utf8',windowsHide:true}).trim();
  git('init','-q');git('remote','add','origin','https://github.com/TTKK-TK/StudioFixture.git');git('add','--','.');git('commit','-q','--no-gpg-sign','-m','Isolated log editor fixture');
  const sha=git('rev-parse','HEAD'),url='https://github.com/TTKK-TK/StudioFixture/commit/'+sha,server=createStudio(root,{fetcher});
  await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+server.address().port;
  const html=await (await fetch(origin+'/__studio/log/')).text(),config=JSON.parse(html.match(/<script type="application\/json" id="config">([^<]+)<\/script>/)[1]);
  const headers={Origin:origin,'X-Studio-Key':config.key,'Content-Type':'application/json'};
  return {parent,root,repo,sha,url,server,origin,config,headers,git,
    post:(op,payload,h=headers)=>fetch(origin+'/__studio/log/'+op,{method:'POST',headers:h,body:JSON.stringify(payload)}),
    data:async()=>JSON.parse(await readFile(join(root,'data','logbook.json'),'utf8')),
    close:async()=>{await new Promise(r=>server.close(r));await rm(parent,{recursive:true,force:true});}};
}
