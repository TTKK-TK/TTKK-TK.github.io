import { links, nodeIds, normalize, solve } from './model.mjs';

const graph = new Map(nodeIds.map((id) => [id, []]));
for (const edge of links) {
  graph.get(edge.a).push({ id: edge.id, to: edge.b, cost: edge.cost });
  graph.get(edge.b).push({ id: edge.id, to: edge.a, cost: edge.cost });
}

// Seven nodes bound the search. Every cheapest walk is simple because all
// edge delays are positive and revisiting a node can never reduce repairs.
export function reconnections(input) {
  const { from, to, closed } = normalize(input),
    off = new Set(closed);
  let minimum = Infinity,
    delay = Infinity;
  const plans = new Map();
  function visit(node, nodes, reopen, cost) {
    if (reopen.length > minimum || (reopen.length === minimum && cost > delay)) return;
    if (node === to) {
      if (reopen.length < minimum || cost < delay) {
        minimum = reopen.length;
        delay = cost;
        plans.clear();
      }
      const edges = [...reopen].sort(),
        key = edges.join(',');
      if (!plans.has(key)) plans.set(key, { edges, paths: [] });
      plans.get(key).paths.push(nodes);
      return;
    }
    for (const edge of graph.get(node)) {
      if (nodes.includes(edge.to)) continue;
      visit(
        edge.to,
        [...nodes, edge.to],
        off.has(edge.id) ? [...reopen, edge.id] : reopen,
        cost + edge.cost,
      );
    }
  }
  visit(from, [from], [], 0);
  for (const plan of plans.values())
    plan.paths.sort((a, b) => a.join('').localeCompare(b.join(''), 'en'));
  return {
    minimum,
    delay,
    plans: [...plans.entries()]
      .sort(([a], [b]) => a.localeCompare(b, 'en'))
      .map(([, plan]) => plan),
  };
}

export function toggleForecast(input) {
  const state = normalize(input),
    off = new Set(state.closed);
  return links.map((edge) => {
    const reopening = off.has(edge.id);
    const closed = reopening
      ? state.closed.filter((id) => id !== edge.id)
      : [...state.closed, edge.id];
    const { cost, paths } = solve({ ...state, closed });
    return { id: edge.id, reopening, cost, count: paths.length };
  });
}
