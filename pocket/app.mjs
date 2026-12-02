const en = document.documentElement.lang === 'en';
const t = (zh, english) => en ? english : zh;
const save = document.querySelector('#save'), clear = document.querySelector('#clear');
const status = document.querySelector('#status'), size = document.querySelector('#edition-size');
const scope = new URL('/pocket/', location.origin).href;
const number = new Intl.NumberFormat(en ? 'en' : 'zh-CN');
const measured = bytes => number.format(bytes) + t(' 字节',' bytes');
let registration, current;

function show(state) {
  current = state;
  clear.hidden = !state;
  save.textContent = state ? t('检查更新','Check for updates') : t('保存到本机','Save on this device');
  if (state) {
    size.textContent = measured(state.bytes);
    status.textContent = t('已保存在此浏览器，可以断网重开。','Saved in this browser. You can reopen it offline.');
  } else {
    status.textContent = t('此浏览器还没有保存阅读册。','This browser has no saved copy.');
  }
}
function message(worker, type) {
  return new Promise((resolve,reject) => {
    const {port1,port2} = new MessageChannel();
    let timer;
    const stop = () => { clearTimeout(timer); port1.close(); };
    const timeout = () => { clearTimeout(timer); timer = setTimeout(() => {stop();reject(Error('timeout'));}, 35000); };
    timeout();
    port1.onmessage = ({data}) => {
      if (data.progress !== undefined) {
        timeout();
        status.textContent = t('正在保存 ','Saving ') + measured(data.progress) + ' / ' + measured(data.total);
        return;
      }
      stop();
      if (data.ok) resolve(data); else reject(Error(data.reason));
    };
    worker.postMessage({type}, [port2]);
  });
}
async function registerReader() {
  const reader = await navigator.serviceWorker.register('/pocket/sw.js', {scope:'/pocket/', updateViaCache:'none'});
  if (reader.scope !== scope) throw Error('scope');
  const worker = reader.installing || reader.waiting || reader.active;
  if (worker?.state === 'activated') return reader;
  if (!worker) throw Error('worker');
  await new Promise((resolve, reject) => {
    const finish = error => {
      clearTimeout(timer);
      worker.removeEventListener('statechange', changed);
      if (error) reject(error); else resolve();
    };
    const changed = () => {
      if (worker.state === 'activated') finish();
      if (worker.state === 'redundant') finish(Error('worker'));
    };
    const timer = setTimeout(() => finish(Error('timeout')), 30000);
    worker.addEventListener('statechange', changed);
    changed();
  });
  return reader;
}
async function action(type) {
  save.disabled = clear.disabled = true;
  status.textContent = t('正在处理…','Working…');
  try {
    if (!registration || type === 'save') registration = await registerReader();
    const result = await message(registration.active, type);
    show(result.state);
    if (result.same) status.textContent = t('本机已保存最新版本。','The saved copy is up to date.');
    if (type === 'clear') status.textContent = t('已清除本阅读册保存的文件。','This reader’s saved files were removed.');
  } catch (error) {
    const isStorage = error.message === 'quota' || ['SecurityError','QuotaExceededError','NotAllowedError'].includes(error.name);
    const hint = isStorage ? t('浏览器储存不可用或空间不足。','Browser storage is unavailable or full.') :
      t('操作未完成。请检查网络和浏览器的网站储存设置，再试一次。','The operation did not finish. Check the connection and site storage settings, then try again.');
    status.textContent = hint + (current && type === 'save' ? t(' 上一次保存的副本仍在。',' The previous saved copy is still available.') : '');
  } finally { save.disabled = clear.disabled = false; }
}
save.addEventListener('click', () => action('save'));
clear.addEventListener('click', () => action('clear'));
async function start() {
  if (!isSecureContext || !('serviceWorker' in navigator) || !('caches' in window)) {
    status.textContent = t('此浏览器无法保存离线阅读册，可以继续读在线原文。','Offline saving is unavailable in this browser. You can read the online originals.');
    return;
  }
  try {
    const known = await navigator.serviceWorker.getRegistration(scope);
    if (known?.scope === scope && known.active) registration = known;
    show(registration ? (await message(registration.active, 'status')).state : null);
    save.hidden = false;
  } catch {
    status.textContent = t('浏览器未允许访问本机储存。你仍可在线阅读。','The browser did not allow access to local storage. You can still read online.');
    return;
  }
  if (!current) {
    try {
      const response = await fetch('/pocket/edition.json', {cache:'no-store'});
      if (response.ok) size.textContent = measured((await response.json()).bytes);
    } catch { /* The online manifest is optional until the user chooses Save. */ }
  }
}
start();
