export async function verifyFile(file, files) {
  const sizes = files.filter((info) => info.bytes === file.size);
  if (!sizes.length) return { state: 'size', bytes: file.size };
  const bytes = await file.arrayBuffer();
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  const sha256 = Array.from(new Uint8Array(digest), (byte) =>
    byte.toString(16).padStart(2, '0'),
  ).join('');
  const match = sizes.find((info) => info.sha256 === sha256);
  return {
    state: match ? (match.current === false ? 'previous' : 'match') : 'different',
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
    releaseLink = document.querySelector('#matched-release');
  const replacements = document.querySelector('#replacement-files');
  const name = document.querySelector('#chosen-archive');
  const releaseBase = 'https://github.com/TTKK-TK/TTKK-TK.github.io/releases/';
  pick.hidden = false;
  let generation = 0;
  function recoveryChoices(size) {
    if (!replacements) return;
    const possible = files.filter(
      (item) =>
        item.bytes === size &&
        /^\d+\.\d+\.\d+$/.test(item.version) &&
        ['windows-x64', 'linux-x64', 'macos-arm64'].includes(item.platform),
    );
    if (!possible.length) return;
    const help = document.createElement('p');
    help.textContent = en
      ? 'These official ZIPs have the same file size. Download the one you intended and check it again.'
      : '以下正式 ZIP 的文件大小相同。可按你需要的版本重新下载，再核对一次。';
    const list = document.createElement('ul');
    for (const item of possible) {
      const li = document.createElement('li'),
        a = document.createElement('a');
      a.href =
        releaseBase +
        'download/personal-v' +
        item.version +
        '/TTKK-Site-Demo-' +
        item.platform +
        '.zip';
      a.textContent = 'v' + item.version + ' · ' + item.platform;
      li.append(a);
      list.append(li);
    }
    replacements.replaceChildren(help, list);
    replacements.hidden = false;
  }
  async function inspect(selection) {
    const id = ++generation,
      file = selection[0];
    delete status.dataset.result;
    if (releaseLink) {
      releaseLink.hidden = true;
      releaseLink.removeAttribute('href');
    }
    if (replacements) {
      replacements.hidden = true;
      replacements.replaceChildren();
    }
    if (name) {
      name.textContent = selection.length === 1 ? file.name : '';
      name.hidden = selection.length !== 1;
    }
    if (selection.length > 1) {
      status.dataset.result = 'multiple';
      status.textContent = en ? 'Choose one ZIP at a time.' : '请一次选择一个 ZIP。';
      return;
    }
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
      if (result.state === 'match' || result.state === 'previous') {
        const label =
          result.state === 'previous'
            ? en
              ? 'Verified earlier release'
              : '早期发行版核对通过'
            : en
              ? 'Verified'
              : '核对通过';
        const version = result.version ? 'v' + result.version + ' · ' : '';
        status.textContent = en
          ? `${label} · ${version}${result.platform} · ${size}. The SHA-256 matches the release.`
          : `${label} · ${version}${result.platform} · ${size}。SHA-256 与发行版一致。`;
        if (releaseLink && /^\d+\.\d+\.\d+$/.test(result.version)) {
          releaseLink.href =
            'https://github.com/TTKK-TK/TTKK-TK.github.io/releases/tag/personal-v' + result.version;
          releaseLink.textContent = en
            ? 'Open the release record for v' + result.version
            : '查看 v' + result.version + ' 的正式发行记录';
          releaseLink.hidden = false;
        }
      } else if (result.state === 'size')
        status.textContent = en
          ? `Size differs · ${size}. This size does not match a listed site ZIP.`
          : `大小不同 · ${size}。这个文件的大小与已收录的整站 ZIP 均不相符。`;
      else {
        status.textContent =
          (en
            ? 'The size matches, but the SHA-256 differs. Calculated digest: '
            : '大小相同，SHA-256 不同。本机算出的值为 ') + result.sha256;
        recoveryChoices(result.bytes);
      }
    } catch {
      if (id === generation) {
        status.dataset.result = 'error';
        status.textContent = en
          ? 'The browser could not read this file. Try the system command below.'
          : '浏览器未能读取这个文件，可用下方系统命令核对。';
      }
    }
  }
  input.addEventListener('change', () => inspect(Array.from(input.files || [])));
  const hasFiles = (event) =>
    event.dataTransfer &&
    (Array.from(event.dataTransfer.types || []).includes('Files') ||
      event.dataTransfer.files?.length);
  pick.addEventListener('dragover', (event) => {
    if (!hasFiles(event)) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = 'copy';
    pick.classList.add('drag-over');
  });
  pick.addEventListener('dragleave', (event) => {
    if (!(event.relatedTarget instanceof Node) || !pick.contains(event.relatedTarget))
      pick.classList.remove('drag-over');
  });
  pick.addEventListener('drop', (event) => {
    if (!hasFiles(event)) return;
    event.preventDefault();
    pick.classList.remove('drag-over');
    const dropped = event.dataTransfer.files;
    if (dropped.length === 1) {
      try {
        input.files = dropped;
      } catch {
        input.value = '';
      }
    } else input.value = '';
    inspect(Array.from(dropped));
  });
}
