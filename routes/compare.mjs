import { reconnections, toggleForecast } from './recovery.mjs';

const byId = (id) => document.getElementById(id);
function cell(tag, text) {
  const element = document.createElement(tag);
  element.textContent = text;
  return element;
}
const segment = (id) => id[0] + '–' + id[1];

export function renderComparison(state, result, apply, en) {
  const t = (zh, english) => (en ? english : zh);
  const disconnected = !Number.isFinite(result.cost);
  const repair = byId('recovery');
  repair.hidden = !disconnected;
  if (disconnected) {
    const { minimum, delay, plans } = reconnections(state);
    byId('repair-summary').textContent = t(
      '从 ' +
        state.from +
        ' 到 ' +
        state.to +
        ' 至少要恢复 ' +
        minimum +
        ' 条链路。在这个条数下，最快可以走 ' +
        delay +
        ' ms。',
      state.from +
        ' to ' +
        state.to +
        ' needs at least ' +
        minimum +
        (minimum === 1 ? ' link' : ' links') +
        ' reopened. At that count, the lowest delay is ' +
        delay +
        ' ms.',
    );
    byId('repair-plans').replaceChildren(
      ...plans.map((plan) => {
        const li = document.createElement('li');
        const paths = plan.paths.map((path) => path.join(' → ')).join(' / ');
        const edges = plan.edges.map(segment).join(en ? ', ' : '、');
        const label = cell('span', paths);
        const button = cell('button', t('恢复 ', 'Reopen ') + edges);
        button.type = 'button';
        button.addEventListener('click', () => {
          apply({ ...state, closed: state.closed.filter((id) => !plan.edges.includes(id)) });
          byId('result-title').focus();
        });
        li.append(button, label);
        return li;
      }),
    );
  }
  const number = (value) => (Number.isFinite(value) ? value + ' ms' : '∞');
  const rows = toggleForecast(state).map((row) => {
    const tr = document.createElement('tr');
    const head = cell('th', segment(row.id));
    head.scope = 'row';
    const verb = row.reopening ? t('恢复', 'Reopen') : t('关闭', 'Close');
    let difference = t('仍断开', 'No route');
    if (Number.isFinite(result.cost) && Number.isFinite(row.cost)) {
      const delta = row.cost - result.cost;
      difference =
        delta === 0 ? t('不变', 'No change') : (delta > 0 ? '+' : '−') + Math.abs(delta) + ' ms';
    } else if (Number.isFinite(row.cost)) difference = t('重新连通', 'Restored');
    else if (Number.isFinite(result.cost)) difference = t('失去路线', 'Route lost');
    const action = cell('button', verb);
    action.type = 'button';
    action.setAttribute('aria-label', verb + ' ' + segment(row.id));
    action.addEventListener('click', () => {
      apply({
        ...state,
        closed: row.reopening
          ? state.closed.filter((id) => id !== row.id)
          : [...state.closed, row.id],
      });
      byId('forecast-body')
        .querySelector('[data-edge="' + row.id + '"] button')
        ?.focus();
    });
    const control = document.createElement('td');
    control.append(action);
    tr.dataset.edge = row.id;
    tr.append(head, cell('td', number(row.cost)), cell('td', difference), control);
    return tr;
  });
  byId('forecast-body').replaceChildren(...rows);
}
