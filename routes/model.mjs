// The fixed, fictional topology uses positive one-way costs in milliseconds.
// Each listed edge can be traversed in either direction at that cost.
export const nodes = Object.freeze([
  {id:'A',x:55,y:150},{id:'B',x:180,y:58},{id:'C',x:180,y:242},
  {id:'D',x:304,y:150},{id:'E',x:428,y:58},{id:'F',x:428,y:242},{id:'G',x:553,y:150},
].map(Object.freeze));
export const links = Object.freeze([
  ['AB',3],['AC',4],['BD',2],['BE',6],['CD',3],
  ['CF',6],['DE',2],['DF',4],['EG',3],['FG',3],
].map(([id,cost])=>Object.freeze({id,cost,a:id[0],b:id[1]})));
export const nodeIds=Object.freeze(nodes.map(n=>n.id));
const linkIds=new Set(links.map(l=>l.id));
const edgeCosts=new Map(links.map(l=>[l.id,l.cost]));
export const presets = Object.freeze({
  open:[], detour:['EG'], tie:['DE'], cut:['EG','FG'],
});
export function normalize({from='A',to='G',closed=[]}={}) {
  return {from:nodeIds.includes(from)?from:'A',to:nodeIds.includes(to)?to:'G',
    closed:[...new Set(closed.filter(id=>linkIds.has(id)))].sort()};
}
export function readConditions(query) {
  const p=new URLSearchParams(query);
  return normalize({from:p.get('from'),to:p.get('to'),closed:(p.get('off')||'').split(',')});
}
export function writeConditions(conditions) {
  const {from,to,closed}=normalize(conditions), p=new URLSearchParams();
  if(from!=='A')p.set('from',from);
  if(to!=='G')p.set('to',to);
  if(closed.length)p.set('off',closed.join(','));
  return p;
}
export function edgeId(a,b) {return a<b?a+b:b+a;}
export function legCosts(path) {return path.slice(1).map((node,i)=>edgeCosts.get(edgeId(path[i],node)));}

export function solve(conditions) {
  const {from,to,closed}=normalize(conditions);
  const off=new Set(closed),adj=Object.fromEntries(nodeIds.map(n=>[n,[]]));
  for(const l of links)if(!off.has(l.id)){adj[l.a].push([l.b,l.cost]);adj[l.b].push([l.a,l.cost]);}
  const distance=Object.fromEntries(nodeIds.map(n=>[n,Infinity]));
  const parents=Object.fromEntries(nodeIds.map(n=>[n,[]]));
  const settled=new Set(),steps=[];
  distance[from]=0;
  function snapshot(node,updates){steps.push({node,updates,distance:{...distance},settled:[...settled]});}
  snapshot(null,[]);
  for(;;){
    // A linear scan is sufficient for seven nodes. Iteration order breaks equal-distance ties.
    let current=null,best=Infinity;
    for(const node of nodeIds)if(!settled.has(node)&&distance[node]<best){best=distance[node];current=node;}
    if(current===null)break;
    settled.add(current);
    const updates=[];
    if(current!==to){
      for(const [next,cost] of adj[current]){
        if(settled.has(next))continue;
        const old=distance[next],candidate=best+cost;
        if(candidate<old){distance[next]=candidate;parents[next]=[current];}
        else if(candidate===old)parents[next].push(current);
        updates.push({next,cost,old,candidate,kind:candidate<old?'shorter':candidate===old?'equal':'keep'});
      }
    }
    snapshot(current,updates);
    if(current===to)break;
  }
  const paths=[];
  if(Number.isFinite(distance[to])){
    // Positive weights strictly decrease along predecessors. Depth is bounded by seven.
    const pending=[[to]];
    while(pending.length){
      const reversed=pending.pop(),last=reversed.at(-1);
      if(last===from)paths.push(reversed.reverse());
      else for(const p of parents[last])pending.push([...reversed,p]);
    }
    paths.sort((a,b)=>a.join('')<b.join('')?-1:a.join('')>b.join('')?1:0);
  }
  return {from,to,closed,cost:distance[to],paths,steps};
}
