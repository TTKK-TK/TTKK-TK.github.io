export async function verifyFile(file, files) {
  const sizes = files.filter((info) => info.bytes === file.size);
  if (!sizes.length) return { state: 'size', bytes: file.size };
  const bytes = await file.arrayBuffer();
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  const sha256 = Array.from(new Uint8Array(digest), (byte) =>
    byte.toString(16).padStart(2, '0')
  ).join('');
  const match = sizes.find((info) => info.sha256 === sha256);
  return {
    state: match ? (match.current===false?'previous':'match') : 'different',
    sha256,
    platform: match?.platform,
    version: match?.version,
    bytes: file.size,
  };
}
if (typeof document !== 'undefined' && globalThis.crypto?.subtle) {
  const en = document.documentElement.lang === 'en';
  const files = JSON.parse(document.querySelector('#release-files').textContent);
  const pick = document.querySelector('#pick'),
    input = document.querySelector('#archive-file'),
    status = document.querySelector('#file-status'),
    releaseLink=document.querySelector('#matched-release');
  pick.hidden = false;
  let generation = 0;
  input.addEventListener('change', async () => {
    const id = ++generation,
      file = input.files[0];
    delete status.dataset.result;
    if(releaseLink){releaseLink.hidden=true;releaseLink.removeAttribute('href');}
    if (!file) {
      status.textContent = '';
      return;
    }
    status.textContent = en ? 'Checking the file on this device…' : '正在本机核对文件…';
    try {
      const result = await verifyFile(file, files);
      if (id !== generation) return;
      const size = result.bytes.toLocaleString(en ? 'en-US' : 'zh-CN') + ' bytes';
      status.dataset.result = result.state;
      if (result.state === 'match' || result.state==='previous') {
        const label=result.state==='previous'?(en?'Verified earlier release':'早期发行版核对通过'):(en?'Verified':'核对通过');
        const version=result.version?'v'+result.version+' · ':'';
        status.textContent = en
          ? `${label} · ${version}${result.platform} · ${size}. The SHA-256 matches the release.`
          : `${label} · ${version}${result.platform} · ${size}。SHA-256 与发行版一致。`;
        if(releaseLink&&/^\d+\.\d+\.\d+$/.test(result.version)){
          releaseLink.href='https://github.com/TTKK-TK/TTKK-TK.github.io/releases/tag/personal-v'+result.version;
          releaseLink.textContent=en?'Open the release record for v'+result.version:'查看 v'+result.version+' 的正式发行记录';
          releaseLink.hidden=false;
        }
      } else if (result.state === 'size')
        status.textContent = en
          ? `Size differs · ${size}. This size does not match a listed site ZIP.`
          : `大小不同 · ${size}。这个文件的大小与已收录的整站 ZIP 均不相符。`;
      else
        status.textContent =
          (en
            ? 'The size matches, but the SHA-256 differs. Calculated digest: '
            : '大小相同，SHA-256 不同。本机算出的值为 ') + result.sha256;
    } catch {
      if (id === generation) {
        status.dataset.result='error';
        status.textContent = en
          ? 'The browser could not read this file. Try the system command below.'
          : '浏览器未能读取这个文件，可用下方系统命令核对。';
      }
    }
  });
}
