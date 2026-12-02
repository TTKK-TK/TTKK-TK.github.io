const en = document.documentElement.lang === 'en';
const say = (zh, english) => (en ? english : zh);
const get = (id) => document.getElementById(id);
let active = null,
  serial = 0,
  downloadURL = '';

function element(tag, text) {
  const node = document.createElement(tag);
  node.textContent = text;
  return node;
}
function finish() {
  active?.terminate();
  active = null;
  get('run').disabled = false;
  get('pairs').disabled = false;
  get('cancel').hidden = true;
}
function display(result) {
  const root = get('result');
  const { median, geometry, samples } = result;
  root.replaceChildren(element('h3', say('本机测量结果', 'Your measurements')));
  root.append(
    element(
      'p',
      say('中位数（改动前 → 改动后）', 'Median (before → after)') +
        ' · ' +
        median.beforeMs.toFixed(3) +
        ' → ' +
        median.afterMs.toFixed(3) +
        ' ms',
    ),
  );
  const text = geometry.equal
    ? say(
        '两种实现得到相同的有序坐标和完整模型。',
        'The ordered coordinates and complete models match.',
      )
    : say(
        '两种实现的几何校验不同，请对照下面的摘要。',
        'The geometry checks differ. Compare the fingerprints below.',
      );
  root.append(element('p', text));
  const info = document.createElement('details');
  info.append(
    element(
      'summary',
      say('查看每一对用时和几何摘要', 'View every timing pair and geometry fingerprint'),
    ),
  );
  const table = document.createElement('table'),
    head = table.createTHead(),
    row = head.insertRow();
  for (const name of [
    say('序号', 'Pair'),
    say('先测', 'First'),
    say('改动前 / ms', 'Before / ms'),
    say('改动后 / ms', 'After / ms'),
  ]) {
    const cell = element('th', name);
    cell.scope = 'col';
    row.append(cell);
  }
  const body = table.createTBody();
  samples.forEach((sample, i) => {
    const line = body.insertRow(),
      label = element('th', String(i + 1));
    label.scope = 'row';
    line.append(label);
    for (const value of [
      sample.order[0] === 'before' ? say('改动前', 'Before') : say('改动后', 'After'),
      sample.beforeMs.toFixed(3),
      sample.afterMs.toFixed(3),
    ])
      line.append(element('td', value));
  });
  info.append(table);
  for (const [key, label] of [
    ['before', say('改动前', 'Before')],
    ['after', say('改动后', 'After')],
  ]) {
    const g = geometry[key];
    info.append(
      element(
        'p',
        label +
          ' · ' +
          g.layers +
          say(' 层', ' layers') +
          ' · ' +
          g.rings +
          say(' 个环', ' rings') +
          ' · ' +
          g.vertices +
          say(' 个顶点', ' vertices'),
      ),
      element('code', 'SHA-256 · ' + g.ringSHA256),
    );
  }
  root.append(info);
  downloadURL = URL.createObjectURL(
    new Blob([JSON.stringify(result, null, 2) + '\n'], { type: 'application/json' }),
  );
  const link = element('a', say('下载本次读数 JSON', 'Download this run (JSON)'));
  link.className = 'save-data';
  link.href = downloadURL;
  link.download = 'ttkk-terrain-measurement.json';
  root.append(link);
  root.hidden = false;
}
if (typeof Worker === 'function' && globalThis.crypto?.subtle) {
  get('controls').hidden = false;
  get('run').addEventListener('click', () => {
    if (active) return;
    if (downloadURL) {
      URL.revokeObjectURL(downloadURL);
      downloadURL = '';
    }
    get('result').replaceChildren();
    get('result').hidden = true;
    get('run').disabled = true;
    get('pairs').disabled = true;
    get('cancel').hidden = false;
    get('status').textContent = say('正在加载本机计算…', 'Loading the local comparison…');
    const id = ++serial;
    try {
      const worker = new Worker(new URL('./worker.mjs', import.meta.url), { type: 'module' });
      active = worker;
      worker.addEventListener('error', () => {
        if (active !== worker) return;
        finish();
        get('status').textContent = say(
          '浏览器未能完成测量，可以重新运行。',
          'The browser could not finish the run. You can try again.',
        );
      });
      worker.addEventListener('message', ({ data }) => {
        if (active !== worker || data.runId !== id) return;
        if (data.type === 'progress') {
          const label = {
            warmup: say('预热', 'Warming up'),
            measure: say('正式测量', 'Measuring pairs'),
            verify: say('核对几何', 'Checking geometry'),
          }[data.phase];
          get('status').textContent = label + ' · ' + data.done + '/' + data.total;
        } else if (data.type === 'result') {
          finish();
          display(data.result);
          get('status').textContent = say('测量完成。', 'Measurement complete.');
        } else if (data.type === 'error' || data.type === 'canceled') {
          finish();
          get('status').textContent =
            data.type === 'canceled'
              ? say('已停止。', 'Stopped.')
              : say('当前测量失败，可重新运行。', 'The run failed. You can try again.');
        }
      });
      worker.postMessage({ type: 'start', runId: id, pairs: Number(get('pairs').value) });
    } catch {
      finish();
      get('status').textContent = say(
        '浏览器未能启动后台线程。',
        'The browser could not start a worker.',
      );
    }
  });
  get('cancel').addEventListener('click', () => {
    finish();
    get('status').textContent = say(
      '已停止，本次未保存读数。',
      'Stopped. No readings saved for this run.',
    );
    get('run').focus();
  });
} else
  get('status').textContent = say(
    '此浏览器无法运行本地测量。上方保留了原始记录。',
    'Local measurement is unavailable in this browser. The original observations are shown above.',
  );
window.addEventListener('pagehide', () => {
  if (active) {
    finish();
    get('status').textContent = say('已停止。', 'Stopped.');
  }
});
