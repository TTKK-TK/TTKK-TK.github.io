import {mkdtemp,mkdir,copyFile,writeFile,readFile,rm} from 'node:fs/promises';
import {join,dirname} from 'node:path';
import {tmpdir} from 'node:os';
import {createStudio} from '../../tools/profile-studio.mjs';
import {ownerPaths,renderOwnerPages} from '../../tools/studio/project-files.mjs';

export const fixtureProject={source:'https://github.com/Example-Team/Temporary-Example',demo:null,verification:null,cover:null,
  zh:{title:'临时样例项目',desc:'只用于隔离验收的个人项目。',tags:['JavaScript','测试'],imageAlt:''},
  en:{title:'Temporary example project',desc:'A disposable integration-test project.',tags:['JavaScript','Testing'],imageAlt:''}};
export async function ownerFixture(fetcher=()=>{throw Error('Unexpected external request');}){
  const root=await mkdtemp(join(tmpdir(),'owner-project-studio-'));
  for(const path of [...ownerPaths,'index.html','en/index.html','data/profile.json','assets/owner-projects/project-cover.png'])await mkdir(dirname(join(root,path)),{recursive:true});
  const profile={role:'Temporary',intro:'Test profile',bio:'Only for testing',bio2:'Local fixture'};
  await writeFile(join(root,'data/profile.json'),JSON.stringify({zh:profile,en:profile}));
  for(const path of ['index.html','en/index.html'])await writeFile(join(root,path),'<p>Isolated fixture</p>');
  const pages=['[]\n',...renderOwnerPages([])];
  await Promise.all(ownerPaths.map((p,i)=>writeFile(join(root,p),pages[i])));
  await copyFile(new URL('../../assets/owner-projects/project-cover.png',import.meta.url),join(root,'assets/owner-projects/project-cover.png'));
  const server=createStudio(root,{fetcher});await new Promise(r=>server.listen(0,'127.0.0.1',r));
  const origin='http://127.0.0.1:'+server.address().port,text=await (await fetch(origin+'/__studio/projects/')).text();
  const config=JSON.parse(text.match(/<script type="application\/json" id="config">([^<]*)<\/script>/)[1]);
  const headers={Origin:origin,'X-Studio-Key':config.key,'Content-Type':'application/json'};
  return {root,server,origin,config,headers,
    post:(operation,payload,h=headers)=>fetch(origin+'/__studio/projects/'+operation,{method:'POST',headers:h,body:JSON.stringify(payload)}),
    upload:(bytes,h={...headers,'Content-Type':'image/png'})=>fetch(origin+'/__studio/projects/upload',{method:'POST',headers:h,body:bytes}),
    records:async()=>JSON.parse(await readFile(join(root,ownerPaths[0]),'utf8')),
    close:async()=>{await new Promise(r=>server.close(r));await rm(root,{recursive:true,force:true});}};
}
