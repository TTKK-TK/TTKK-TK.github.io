import {readFile,mkdir,writeFile} from 'node:fs/promises';
const record=JSON.parse(await readFile(new URL('../data/downloads.json',import.meta.url),'utf8'));
const releaseBase='https://github.com/TTKK-TK/TTKK-TK.github.io/releases/';
const chars=s=>s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const labels={
  zh:{title:'下载离线作品集',other:'English',otherPath:'en/',source:'GitHub 发布页 ↗',intro:n=>'把 '+n+' 个工具一次下载到电脑。完整解压 ZIP，双击启动器，就会在浏览器打开本机作品集。',
    more:'校验文件',copy:'复制 SHA-256',copied:'已复制',failed:'请选中校验值手动复制',checksum:'下载总校验清单',run:'打开方式',home:'返回作品集',zip:'下载 ZIP ↓',privacy:'首次运行可以断网。工具从本机读取样例和选中的文件，GitHub 源码及在线核验入口需要联网。'},
  en:{title:'Download the offline portfolio',other:'中文',otherPath:'../',source:'GitHub release ↗',intro:n=>'Download all '+n+' tools in one ZIP. Extract the whole archive and start the launcher to open the portfolio in your browser.',
    more:'Verify this file',copy:'Copy SHA-256',copied:'Copied',failed:'Select and copy the checksum manually',checksum:'Download the checksum list',run:'How to start',home:'Back to portfolio',zip:'Download ZIP ↓',privacy:'The first launch works offline. The tools read local samples and files you choose. External source links and live verification require an internet connection.'}
};
const platforms={
  'windows-x64':{name:'Windows x64',exec:'Portfolio.exe',zh:'适用于常见的 Intel 或 AMD 64 位 Windows 电脑。',en:'For 64-bit Windows PCs with Intel or AMD processors.'},
  'linux-x64':{name:'Linux x64',exec:'./Portfolio',zh:'适用于 64 位 Intel 或 AMD Linux 电脑。',en:'For Linux computers with 64-bit Intel or AMD processors.'},
  'macos-arm64':{name:'macOS · Apple Silicon',exec:'Portfolio',zh:'适用于 M 系列芯片的 Mac。',en:'For Mac computers with an Apple M-series chip.'}
};
function validate(r){
  if(!/^\d+\.\d+\.\d+$/.test(r.version)||!Number.isInteger(r.projectCount)||r.projectCount<1)throw Error('Invalid release record.');
  const set=new Set();
  for(const item of r.files){
    if(!Object.hasOwn(platforms,item.platform)||set.has(item.platform)||!Number.isSafeInteger(item.bytes)||
      item.bytes<=0||! /^[0-9a-f]{64}$/.test(item.sha256))throw Error('Invalid package details.');
    set.add(item.platform);
  }
  if(set.size!==3)throw Error('All three published packages are required.');
}
export function renderDownload(lang,r=record){
  validate(r);const x=labels[lang],root=lang==='zh'?'../':'../../',gallery=lang==='zh'?'../':'../../en/';
  const tag='offline-v'+r.version,site=releaseBase+'tag/'+tag,assets=releaseBase+'download/'+tag+'/';
  const cards=r.files.map(f=>{
    const p=platforms[f.platform],name='TTKK-Portfolio-'+f.platform+'.zip';
    return '<article class="download-card" id="'+f.platform+'"><h2>'+p.name+'</h2><p>'+p[lang]+'</p><a class="cta" href="'+assets+name+'">'+x.zip+'</a><span class="size">'+(f.bytes/1e6).toFixed(2)+' MB</span>'+
      '<p class="launch">'+x.run+' <code>'+p.exec+'</code></p><details><summary>'+x.more+'</summary><p>'+f.bytes.toLocaleString('en-US')+' bytes</p><code class="digest">'+f.sha256+'</code> '+
      '<button class="copy" hidden data-value="'+f.sha256+'">'+x.copy+'</button></details></article>';
  }).join('\n');
  return '<!doctype html><html lang="'+(lang==='en'?'en':'zh-CN')+'"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">'+
    '<link rel="canonical" href="https://ttkk-tk.github.io/download/'+(lang==='en'?'en/':'')+'"><link rel="alternate" hreflang="zh-CN" href="https://ttkk-tk.github.io/download/"><link rel="alternate" hreflang="en" href="https://ttkk-tk.github.io/download/en/">'+
    '<meta name="theme-color" content="#f6f5ee"><title>'+x.title+' · TTKK-TK</title><link rel="icon" href="'+root+'mark.svg"><link rel="stylesheet" href="'+root+'style.css"><link rel="stylesheet" href="'+root+'download/style.css"></head>'+
    '<body><header><div class="inner nav"><a class="brand" href="'+gallery+'"><img src="'+root+'mark.svg" alt="">TTKK-TK</a><nav><a href="'+x.otherPath+'">'+x.other+'</a><a href="'+site+'">'+x.source+'</a></nav></div></header>'+
    '<main class="inner" data-copied="'+chars(x.copied)+'" data-failed="'+chars(x.failed)+'"><section class="download-intro"><h1>'+x.title+'</h1><p>'+x.intro(r.projectCount)+'</p><span>v'+r.version+'</span></section>'+
    '<aside class="site-kit"><strong>'+(lang==='en'?'Looking for the entire personal site?':'想把整个个人网站一起带走？')+'</strong><p>'+(lang==='en'?'The site edition includes the bilingual homepage, interactive labs, both films and all eight tools.':'整站版收录中英文首页、互动实验、两部录像和八个工具。')+'</p><a href="/download/studio/'+(lang==='en'?'en/':'')+'">'+(lang==='en'?'Download the offline site':'下载整站演示版')+'</a></aside>'+
    '<section class="download-grid">'+cards+'</section><p class="download-note">'+x.privacy+'</p><p><a href="'+assets+'SHA256SUMS">'+x.checksum+' ↗</a></p><p id="copyStatus" role="status"></p><footer><a href="'+gallery+'">← '+x.home+'</a></footer></main>'+
    '<script type="module" src="'+root+'download/copy.mjs"></script></body></html>\n';
}
export async function buildDownloads(check=false){
  for(const lang of ['zh','en']){
    const dir=new URL(lang==='zh'?'../download/':'../download/en/',import.meta.url),path=new URL('index.html',dir);
    const html=renderDownload(lang);
    if(check){if(await readFile(path,'utf8')!==html)throw Error('Regenerate the download pages.');}
    else{await mkdir(dir,{recursive:true});await writeFile(path,html);}
  }
}
