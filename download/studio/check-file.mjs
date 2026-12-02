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
    state: match ? 'match' : 'different',
    sha256,
    platform: match?.platform,
    bytes: file.size,
  };
}
if (typeof document !== 'undefined' && globalThis.crypto?.subtle) {
  const en = document.documentElement.lang === 'en';
  const files = JSON.parse(document.querySelector('#release-files').textContent);
  const pick = document.querySelector('#pick'),
    input = document.querySelector('#archive-file'),
    status = document.querySelector('#file-status');
  pick.hidden = false;
  let generation = 0;
  input.addEventListener('change', async () => {
    const id = ++generation,
      file = input.files[0];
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
      if (result.state === 'match')
        status.textContent = en
          ? `Verified · ${result.platform} · ${size}. The SHA-256 matches the release.`
          : `核对通过 · ${result.platform} · ${size}。SHA-256 与发行版一致。`;
      else if (result.state === 'size')
        status.textContent = en
          ? `Size differs · ${size}. None of the three published ZIPs has this size.`
          : `大小不同 · ${size}。三份正式 ZIP 都不是这个大小。`;
      else
        status.textContent =
          (en
            ? 'The size matches, but the SHA-256 differs. Calculated digest: '
            : '大小相同，SHA-256 不同。本机算出的值为 ') + result.sha256;
    } catch {
      if (id === generation)
        status.textContent = en
          ? 'The browser could not read this file. Try the system command below.'
          : '浏览器未能读取这个文件，可用下方系统命令核对。';
    }
  });
}
