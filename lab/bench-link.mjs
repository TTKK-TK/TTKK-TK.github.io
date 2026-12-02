import {caseURL} from '../bench/share.mjs';

// A downloaded site stays on its loopback origin when someone follows this link.
export function localBenchPath(id,input,lang=document.documentElement.lang){
  const target=caseURL(lang==='en'?'en':'zh',id,input);
  return target.pathname+target.search;
}
