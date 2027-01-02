/* Developer-only, observational trace buffer. No storage, provider or game mutations. */
(function(g){
"use strict";
const VERSION="0.1.0", MODES=new Set(["off","deferred","live"]);
const CATEGORIES={ "chat":"Chat coordinator", "dice":"Dice", "provider":"Text provider", "relationship":"Relationship / affinity", "state":"Game State" };
const safeKey=k=>/^[a-zA-Z0-9:_-]{1,120}$/.test(k||"");
const scalar=v=>v===null||typeof v==="boolean"||typeof v==="number"&&Number.isFinite(v)||typeof v==="string"&&safeKey(v);
function plain(data,depth=0){
 if(scalar(data))return data;
 if(depth>=5)return null;
 if(Array.isArray(data))return data.slice(0,40).map(x=>plain(x,depth+1));
 if(data&&typeof data==="object")return Object.fromEntries(Object.entries(data).slice(0,40).filter(([k])=>safeKey(k)&&!["__proto__","constructor","prototype"].includes(k)).map(([k,v])=>[k,plain(v,depth+1)]));
 return null;
}
function create({capacity=500,now=()=>Date.now(),source="game"}={}){
 if(!Number.isInteger(capacity)||capacity<1||capacity>5000)throw new RangeError("Trace capacity must be 1–5000");
 if(!["game","fixture"].includes(source))throw new Error("Invalid trace source");
 let mode="off",sequence=0,events=[],dropped=0,unsubscribe=null,store=null;const listeners=new Set();
 const emit=()=>{for(const fn of [...listeners])try{fn();}catch(_){}};
 function record(event){
  if(mode==="off")return false;
  try{
   if(!event||!safeKey(event.module)||!safeKey(event.event))return false;
   const entry={sequence:++sequence,wallTime:new Date(now()).toISOString(),source,module:event.module,event:event.event,turnId:safeKey(String(event.turnId??""))?String(event.turnId):null,characterId:safeKey(event.characterId)?event.characterId:null,details:plain(event.details??{})};
   if(events.length===capacity){events.shift();dropped++;}
   events.push(entry);if(mode==="live")emit();return true;
  }catch(_){return false;}
 }
 function connect(){
  if(unsubscribe||!store||mode==="off")return;
  unsubscribe=store.subscribe((snapshot,type)=>record({module:"state",event:type,characterId:snapshot.scene?.participants?.[1],turnId:snapshot.game?.pendingTurn?.id,details:{revision:snapshot.revision,elapsedMinutes:snapshot.clock?.elapsedMinutes,sceneId:snapshot.scene?.id??null,sceneRevision:snapshot.scene?.revision??null,pendingStatus:snapshot.game?.pendingTurn?.status??null}}));
 }
 function disconnect(){if(unsubscribe){unsubscribe();unsubscribe=null;}}
 function attachStore(next){if(next===store)return;disconnect();store=next||null;connect();}
 function setMode(next){if(!MODES.has(next))throw new Error("Unknown trace mode");if(next===mode)return;mode=next;if(mode==="off")disconnect();else connect();emit();}
 function snapshot(){return JSON.parse(JSON.stringify({version:VERSION,source,mode,capacity,dropped,events}));}
 function clear(){events=[];dropped=0;emit();}
 return Object.freeze({get mode(){return mode;},get enabled(){return mode!=="off";},record,setMode,attachStore,snapshot,clear,subscribe(fn){listeners.add(fn);return()=>listeners.delete(fn);},destroy(){setMode("off");attachStore(null);listeners.clear();clear();}});
}
function mountPanel(monitor,{document:doc=g.document}={}){
 if(!doc)throw new Error("A browser document is required");
 const el=(tag,text)=>{const x=doc.createElement(tag);if(text!==undefined)x.textContent=text;return x;};
 const root=el("section");root.className="vg-logic-panel";root.setAttribute("aria-label","Live logic monitor");
 const css=el("style");css.textContent=`
 .vg-logic-panel{position:fixed;right:12px;bottom:12px;width:min(540px,calc(100vw - 24px));max-height:70vh;z-index:2147483646;background:#172031;color:#e9eef8;border:1px solid #53627a;border-radius:12px;box-shadow:0 12px 40px #0008;font:13px/1.4 system-ui,sans-serif;display:flex;flex-direction:column;overflow:hidden;text-align:left}
 .vg-logic-panel[hidden]{display:none!important}.vg-logic-panel *{box-sizing:border-box}.vg-logic-panel header{padding:10px 12px;display:flex;justify-content:space-between;align-items:center;background:#243047}.vg-logic-panel strong{font-size:15px}.vg-logic-panel button,.vg-logic-panel select{background:#293950;color:#fff;border:1px solid #62738c;border-radius:6px;padding:6px 9px;font:inherit;cursor:pointer}.vg-logic-panel button:focus-visible,.vg-logic-panel select:focus-visible{outline:2px solid #a8c9ff}.vg-logic-controls{padding:8px;display:flex;gap:6px;flex-wrap:wrap;align-items:center}.vg-logic-count{padding:0 10px 8px;color:#c2ccdc}.vg-logic-list{overflow:auto;min-height:80px;padding:0 10px 8px;overscroll-behavior:contain}.vg-logic-list details{border-top:1px solid #46566b;padding:7px 0}.vg-logic-list summary{cursor:pointer;overflow-wrap:anywhere}.vg-logic-list pre{white-space:pre-wrap;overflow-wrap:anywhere;color:#bcd5ef;margin:6px 0 0}.vg-logic-empty{color:#c2ccdc;padding:12px}.vg-logic-panel button:hover{background:#3e5070}
 `;
 const head=el("header"),title=el("strong","Live logic monitor"),close=el("button","Close");close.type="button";head.append(title,close);
 const bar=el("div");bar.className="vg-logic-controls";const filter=el("select");filter.setAttribute("aria-label","Filter by module");
 for(const [key,label] of [["all","All modules"],...Object.entries(CATEGORIES)]){const o=el("option",label);o.value=key;filter.append(o);}
 const refresh=el("button","Refresh"),download=el("button","Export JSON"),clear=el("button","Clear");for(const b of [refresh,download,clear])b.type="button";bar.append(filter,refresh,download,clear);
 const count=el("div");count.className="vg-logic-count";const list=el("div");list.className="vg-logic-list";
 root.append(css,head,bar,count,list);root.hidden=true;doc.body.append(root);
 let queued=false,disposed=false;
 function render(){if(disposed||root.hidden)return;const snap=monitor.snapshot();const rows=snap.events.filter(e=>filter.value==="all"||e.module===filter.value);
 count.textContent=snap.source.toUpperCase()+" · "+snap.mode+" · "+rows.length+" / "+snap.events.length+" events · "+snap.dropped+" dropped";
 list.replaceChildren();if(!rows.length){const p=el("p","No captured events.");p.className="vg-logic-empty";list.append(p);}
 for(const e of rows.slice().reverse()){const d=el("details"),s=el("summary",("#"+e.sequence+" · "+e.wallTime.slice(11,23)+" · "+(CATEGORIES[e.module]||e.module)+" → "+e.event+(e.turnId?" · "+e.turnId:"")));d.append(s,el("pre",JSON.stringify(e.details,null,2)));list.append(d);}
 }
 // At most one paint per animation frame, not one DOM rebuild per event.
 function schedule(){if(disposed||root.hidden||queued)return;queued=true;(g.requestAnimationFrame||((f)=>setTimeout(f,16)))(()=>{queued=false;render();});}
 const unsubscribe=monitor.subscribe(schedule);
 function show(){root.hidden=false;render();}
 function hide(){root.hidden=true;if(monitor.mode==="live")monitor.setMode("deferred");}
 close.addEventListener("click",hide);filter.addEventListener("change",render);refresh.addEventListener("click",render);clear.addEventListener("click",()=>{monitor.clear();render();});
 download.addEventListener("click",()=>{const url=URL.createObjectURL(new Blob([JSON.stringify(monitor.snapshot(),null,2)],{type:"application/json"})),a=el("a");a.href=url;a.download="VG-logic-trace.json";doc.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),2000);});
 return Object.freeze({show,hide,destroy(){disposed=true;unsubscribe();root.remove();}});
}
const api=Object.freeze({VERSION,create,mountPanel});if(typeof module==="object"&&module.exports)module.exports=api;else g.VGLiveLogicMonitor=api;
})(globalThis);
