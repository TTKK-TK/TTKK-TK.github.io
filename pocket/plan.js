// The page, classic service worker and Node generator share one resource graph.
(() => {
  const starter = Object.freeze(["saddle", "whistle", "room"]);
  const shared = Object.freeze([
    "index.html", "en/index.html", "select.mjs", "plan.js", "style.css", "note.css", "reading.mjs",
    "assets/mark.svg", "assets/bricolage-latin.woff2", "assets/bricolage-LICENSE.txt",
  ]);
  const extras = {
    saddle: ["note.mjs", "assets/saddle.json"],
    whistle: ["note.mjs", ...["original", "filtered"].flatMap(k=>["wav","webp"].map(e=>"assets/whistle-"+k+"."+e))],
    room: ["note.mjs"],
    beats: ["assets/horizons.webp"],
    reflog: [],
    "self-time": [],
    figures: ["assets/figure-before.png","assets/figure-after.png"],
    shift: [],
  };
  const slugs=Object.freeze(Object.keys(extras));
  function normalize(input){
    if(!Array.isArray(input)||input.length<1||input.length>slugs.length||new Set(input).size!==input.length||input.some(s=>!slugs.includes(s)))throw Error("selection");
    return slugs.filter(s=>input.includes(s));
  }
  function paths(input){
    const set=new Set(shared);
    for(const slug of normalize(input)){
      set.add(slug+"/index.html");set.add("en/"+slug+"/index.html");
      for(const f of extras[slug])set.add(f);
    }
    return Array.from(set).sort();
  }
  const all=new Set(paths(slugs));
  const sha=async bytes=>Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",bytes)),b=>b.toString(16).padStart(2,"0")).join("");
  async function validate(edition){
    if(edition?.format!==2||!Array.isArray(edition.files)||edition.files.length!==all.size)throw Error("manifest");
    const seen=new Set();let bytes=0;
    for(const f of edition.files){
      if(!all.has(f.path)||seen.has(f.path)||!Number.isSafeInteger(f.bytes)||f.bytes<1||f.bytes>4*1024**2||!/^[0-9a-f]{64}$/.test(f.sha256))throw Error("manifest");
      seen.add(f.path);bytes+=f.bytes;
    }
    if(bytes!==edition.bytes||bytes>12*1024**2||await sha(new TextEncoder().encode(JSON.stringify(edition.files)))!==edition.version)throw Error("manifest");
    return edition;
  }
  function select(edition,input){
    const needed=new Set(paths(input));const files=edition.files.filter(f=>needed.has(f.path));
    if(files.length!==needed.size)throw Error("manifest");
    return {slugs:normalize(input),files,bytes:files.reduce((n,f)=>n+f.bytes,0)};
  }
  globalThis.PocketPlan=Object.freeze({starter,slugs,shared,all,paths,normalize,select,validate,sha});
})();
