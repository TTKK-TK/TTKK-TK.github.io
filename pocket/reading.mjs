const key='ttkk-reading-v1';
const english=document.documentElement.lang==='en';
const t=english?{
  settings:'Reading settings',theme:'Appearance',themes:['Use device setting','Light paper','Dark paper'],
  size:'Text size',sizes:['Standard','Large'],saved:'Saved notes',save:'Save this note',remove:'Remove from saved notes',
  all:'Show all notes',none:'No saved notes in this collection.',local:'Saved on this device',temporary:'Saved for this page only',
}:{
  settings:'阅读设置',theme:'纸色',themes:['跟随设备','浅色','深色'],
  size:'正文字号',sizes:['标准','大字'],saved:'只看收藏',save:'收藏这篇',remove:'取消收藏',
  all:'显示全部手记',none:'这个目录里暂时没有已收藏的手记。',local:'已记在这台设备上',temporary:'仅在本页暂存',
};
const root=document.documentElement;
const dark=matchMedia('(prefers-color-scheme: dark)');
const validSlugs=new Set(['saddle','whistle','room','beats','reflog','self-time','figures','shift']);
const slug=url=>new URL(url,location.href).pathname.split('/').filter(Boolean).at(-1);
const current=slug(location.href);
let state=read(), savedOnly=false;
function read(){
  let data={};
  try{data=JSON.parse(localStorage.getItem(key))??{};}catch{}
  return {
    theme:['auto','light','dark'].includes(data.theme)?data.theme:'auto',
    size:data.size==='large'?'large':'normal',
    saved:Array.isArray(data.saved)?[...new Set(data.saved.filter(item=>validSlugs.has(item)))]:[],
  };
}
function write(){
  try{localStorage.setItem(key,JSON.stringify(state));return true;}catch{return false;}
}
function apply(){
  root.dataset.readingTheme=state.theme==='auto'?(dark.matches?'dark':'light'):state.theme;
  root.dataset.readingSize=state.size;
}
apply();dark.addEventListener('change',apply);
const host=document.querySelector('.article-intro, .index-intro');
if(host) install(host);

function install(host){
  const wrap=document.createElement('div');wrap.className='reading-bar';
  const settings=document.createElement('details');
  const summary=document.createElement('summary');summary.textContent=t.settings;settings.append(summary);
  const panel=document.createElement('div');panel.className='reading-panel';settings.append(panel);
  function select(title,values,labels,property){
    const label=document.createElement('label');label.textContent=title;
    const input=document.createElement('select');
    values.forEach((value,i)=>{const opt=document.createElement('option');opt.value=value;opt.textContent=labels[i];input.append(opt);});
    input.value=state[property];
    input.addEventListener('change',()=>{state[property]=input.value;write();apply();});
    label.append(input);panel.append(label);return input;
  }
  const appearance=select(t.theme,['auto','light','dark'],t.themes,'theme');
  const text=select(t.size,['normal','large'],t.sizes,'size');
  const action=document.createElement('button');action.type='button';action.className='reading-action';
  const feedback=document.createElement('span');feedback.setAttribute('role','status');feedback.className='reading-feedback';
  const cards=[...document.querySelectorAll('a.note-card')];
  const isArticle=validSlugs.has(current);
  function update(){
    if(isArticle){
      const marked=state.saved.includes(current);action.textContent=marked?t.remove:t.save;
      action.setAttribute('aria-pressed',String(marked));return;
    }
    const count=cards.filter(card=>state.saved.includes(slug(card.href))).length;
    action.textContent=savedOnly?t.all:t.saved+' ('+count+')';action.setAttribute('aria-pressed',String(savedOnly));
    cards.forEach(card=>{card.hidden=savedOnly&&!state.saved.includes(slug(card.href));});
    feedback.textContent=savedOnly&&count===0?t.none:'';
  }
  action.addEventListener('click',()=>{
    if(isArticle){
      state.saved=state.saved.includes(current)?state.saved.filter(value=>value!==current):[...state.saved,current];
      feedback.textContent=write()?t.local:t.temporary;
    }else savedOnly=!savedOnly;
    update();
  });
  window.addEventListener('storage',event=>{
    if(event.key!==key&&event.key!==null)return;
    state=read();apply();appearance.value=state.theme;text.value=state.size;update();
  });
  settings.addEventListener('keydown',event=>{if(event.key==='Escape'&&settings.open){settings.open=false;summary.focus();}});
  wrap.append(settings,action,feedback);host.append(wrap);update();
}
