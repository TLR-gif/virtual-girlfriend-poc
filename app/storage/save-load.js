/* Save & Load 0.2 — IndexedDB adapter for VGGameState, no network/AI.
   Adapted from poc/poc.js: open/upgrade, transaction completion, close. */
(function(g){
"use strict";
const VERSION=2, FORMAT="vg-save", DB="vgapp_save_load_v2";
const fail=(msg,code="SAVE_ERROR")=>Object.assign(new Error(msg),{code});
const check=(v,msg,code)=>{if(!v)throw fail(msg,code);};
const copy=v=>JSON.parse(JSON.stringify(v));
const uid=()=>g.crypto.randomUUID();
const bytes=s=>new TextEncoder().encode(s);
async function hash(v){return Array.from(new Uint8Array(await g.crypto.subtle.digest("SHA-256",typeof v==="string"?bytes(v):v)),x=>x.toString(16).padStart(2,"0")).join("");}
const req=r=>new Promise((resolve,reject)=>{r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);});
const STORES=["slots","assets","profiles","meta","originals"];
function create({core=g.VGGameState,sceneController,indexedDB=g.indexedDB,dbName=DB,storage=g.navigator?.storage}={}){
 check(core?.validateSnapshot,"Game State required");
 function open(){
   return new Promise((resolve,reject)=>{
     if(!indexedDB)return reject(fail("IndexedDB unavailable"));
     const r=indexedDB.open(dbName,1);let settled=false;
     const stop=e=>{if(settled)return;settled=true;clearTimeout(timer);reject(e);};
     const timer=setTimeout(()=>stop(fail("IndexedDB open timed out")),10000);
     r.onupgradeneeded=()=>{for(const s of STORES)if(!r.result.objectStoreNames.contains(s))r.result.createObjectStore(s);};
     r.onerror=()=>stop(r.error);r.onblocked=()=>stop(fail("IndexedDB blocked"));
     r.onsuccess=()=>{if(settled){r.result.close();return;}settled=true;clearTimeout(timer);resolve(r.result);};
   });
 }
 async function tx(names,mode,fn){
   const db=await open();
   try{
     const t=db.transaction(names,mode), stores=Object.fromEntries(names.map(n=>[n,t.objectStore(n)]));
     const done=new Promise((resolve,reject)=>{t.oncomplete=resolve;t.onabort=()=>reject(t.error||fail("Transaction aborted"));t.onerror=()=>{};});
     done.catch(()=>{});
     try{const result=await fn(stores,t);await done;return result;}
     catch(e){try{t.abort();}catch{}await done.catch(()=>{});throw e;}
   }finally{db.close();}
 }
 const stateOf=source=>core.validateSnapshot(typeof source?.serialize==="function"?source.serialize():source);
 function assetRefs(value){
   const refs=new Set();
   function walk(v){if(!v||typeof v!=="object")return;
     for(const [k,x] of Object.entries(v)){if(["assetRef","avatarRef","avatarAssetRef"].includes(k)&&typeof x==="string")refs.add(x);else walk(x);}
   }walk(value);return [...refs].sort();
 }
 function noInlineImages(v){
   if(typeof v==="string"){check(!/^data:image\/|^blob:/i.test(v),"Store image bytes separately, not inline","INLINE_IMAGE");return;}
   if(v&&typeof v==="object")Object.values(v).forEach(noInlineImages);
 }
 async function makeRecord(source,name,ui={}){
   const state=stateOf(source); noInlineImages(state);noInlineImages(ui);
   const payload={state,ui:copy(ui),catalogVersions:{core:core.VERSION,chatSchema:core.CHAT_SCHEMA}};
   return {version:VERSION,name:String(name||state.player.name).trim().slice(0,200)||"Game",savedAt:new Date().toISOString(),
     gameAt:new Date(Date.parse(state.clock.startAt+":00Z")+state.clock.elapsedMinutes*60000).toISOString().slice(0,16),
     payload,checksum:await hash(JSON.stringify(payload)),refs:assetRefs(payload)};
 }
 async function verify(r){
   check(r?.version===VERSION&&r.payload&&typeof r.name==="string"&&typeof r.savedAt==="string"&&typeof r.gameAt==="string"&&typeof r.checksum==="string","Unsupported or corrupt save","INVALID_SAVE");
   check(await hash(JSON.stringify(r.payload))===r.checksum,"Save integrity check failed","CORRUPT_SAVE");
   stateOf(r.payload.state);noInlineImages(r.payload);
   check(JSON.stringify(assetRefs(r.payload))===JSON.stringify(r.refs),"Invalid asset manifest","CORRUPT_SAVE");
   return r;
 }
 async function ensureAssets(s,refs){for(const id of refs)check(await req(s.get(id)),"Missing asset: "+id,"MISSING_ASSET");}
 async function save(source,{slotId,name,ui={},busy=false,simulateFailure=false,replace=false}={}){
   const state=stateOf(source);
   check(!busy&&state.game.pendingTurn?.status!=="awaiting","Do not save during an active response","BUSY");
   const key=slotId||state.game.id, record=await makeRecord(state,name,ui);
   await tx(["slots","assets","meta"],"readwrite",async(s,t)=>{
     const old=await req(s.slots.get(key));
     check(!old||old.current.payload.state.game.id===state.game.id,"Slot belongs to another game","SLOT_CONFLICT");
     check(replace||!old||old.current.payload.state.revision<=state.revision,"Newer revision already saved","STALE_SAVE");
     check(replace||!old||old.current.payload.state.revision!==state.revision||JSON.stringify(old.current.payload.state)===JSON.stringify(state),"Conflicting game revision in another tab","STALE_SAVE");
     await ensureAssets(s.assets,record.refs);
     const previous=old?.current?.checksum===record.checksum?(old.previous??null):(old?.current??null);
     await req(s.slots.put({id:key,current:record,previous},key));
     await req(s.meta.put(key,"active"));
     if(simulateFailure){t.abort();throw fail("Simulated write failure","SIMULATED_FAILURE");}
   });
   return {id:key,...summary(record),quota:await estimate().catch(()=>({warning:false}))};
 }
 function summary(r){return {name:r.name,savedAt:r.savedAt,gameAt:r.gameAt,mode:r.payload.state.game.mode,revision:r.payload.state.revision};}
 async function list(){return (await tx(["slots"],"readonly",s=>req(s.slots.getAll()))).map(x=>({id:x.id,...summary(x.current)})).sort((a,b)=>b.savedAt.localeCompare(a.savedAt));}
 async function readSlot(id){
   const slot=await tx(["slots"],"readonly",s=>req(s.slots.get(id)));check(slot,"Save not found","NOT_FOUND");
   let error;
   for(const [r,recovered] of [[slot.current,false],[slot.previous,true]]){
     if(!r)continue;
     try{await verify(r);for(const ref of r.refs){const blob=await getImage(ref);check(blob&&ref==="sha256:"+await hash(await blob.arrayBuffer()),"Missing or corrupt image: "+ref,"CORRUPT_SAVE");}if(recovered){
       // Repair atomically only if no other tab updated this slot meanwhile.
       await tx(["slots","originals"],"readwrite",async s=>{
         const current=await req(s.slots.get(id));
         check(current?.current?.checksum===slot.current?.checksum,"Slot changed; retry load","STALE_SAVE");
         await req(s.originals.put(current.current,"corrupt:"+id+":"+uid()));
         await req(s.slots.put({id,current:r,previous:null},id));
       });
     }return {record:r,recovered};}
     catch(e){error=e;}
   }throw error||fail("No valid save","CORRUPT_SAVE");
 }
 async function load(id){
   const {record:r,recovered}=await readSlot(id);
   const game=core.restoreGame(r.payload.state,{sceneController});
   await tx(["meta"],"readwrite",s=>req(s.meta.put(id,"active")));
   return {id,game,ui:copy(r.payload.ui),name:r.name,recovered};
 }
 async function latest(){const id=await tx(["meta"],"readonly",s=>req(s.meta.get("active")));if(id)return load(id);const [first]=await list();return first?load(first.id):null;}
 async function remove(id){await tx(["slots","meta"],"readwrite",async s=>{await req(s.slots.delete(id));if(await req(s.meta.get("active"))===id)await req(s.meta.delete("active"));});}
 async function putImage(blob){
   check(blob instanceof Blob&&/^image\/(png|jpeg|webp|gif|avif)$/.test(blob.type)&&blob.size>0,"Unsupported image blob");
   const id="sha256:"+await hash(await blob.arrayBuffer());
   await tx(["assets"],"readwrite",async s=>{if(!await req(s.assets.get(id)))await req(s.assets.put({id,blob},id));});
   return id;
 }
 async function getImage(id){return (await tx(["assets"],"readonly",s=>req(s.assets.get(id))))?.blob??null;}
 async function estimate(){const e=await storage?.estimate?.()??{};return {...e,warning:!!e.quota&&e.usage/e.quota>=0.8};}
 async function cleanup(){
   return tx(["slots","profiles","assets"],"readwrite",async s=>{
     const keep=new Set();
     for(const slot of await req(s.slots.getAll()))for(const r of [slot.current,slot.previous])for(const id of r?.refs||[])keep.add(id);
     for(const p of await req(s.profiles.getAll()))for(const id of assetRefs(p))keep.add(id);
     let removed=0,bytes=0;for(const a of await req(s.assets.getAll()))if(!keep.has(a.id)){await req(s.assets.delete(a.id));removed++;bytes+=a.blob.size;}return {removed,bytes};
   });
 }
 // Independent profiles preserve the initial relationship and known-for configuration only.
 // Evolved affinity, relationship state, conversations, calendar and memories stay in the game.
 const fields=["id","profile_type","name","age","gender","bio","physical","appearance","traits","personality_traits","preferences","peculiarity","permanent_seed","avatarRef","avatarAssetRef","outfit","style","creationLog","creation_log","personality","occupation","education","nationality","languages","body","face","interests","loves","hates","kinks","relationship_id","acquaintance_duration_id","general_outfit_style","generation_seed","creation_origin","personality_labels"];
 async function saveProfile(p){
   check(p&&typeof p.id==="string"&&typeof p.name==="string"&&p.name.trim()&&Number.isInteger(p.age)&&p.age>=18,"Invalid adult profile");
   const profile=Object.fromEntries(fields.filter(k=>Object.hasOwn(p,k)).map(k=>[k,copy(p[k])]));
   // The generator objects are catalog configuration; do not copy any session fields nested in them.
   for(const [key,allowed] of [["relationship",["id","label"]],["known_for",["id","label","minutes"]]]){
     if(p[key]&&typeof p[key].id==="string")profile[key]=Object.fromEntries(allowed.filter(k=>Object.hasOwn(p[key],k)).map(k=>[k,copy(p[key][k])]));
   }
   noInlineImages(profile);
   await tx(["profiles","assets"],"readwrite",async s=>{await ensureAssets(s.assets,assetRefs(profile));await req(s.profiles.put(profile,profile.id));});return profile;
 }
 async function profiles(){return tx(["profiles"],"readonly",s=>req(s.profiles.getAll()));}
 async function exportGame(id){
   const {record}=await readSlot(id);const assets=[];
   for(const id of record.refs){const blob=await getImage(id);const buf=new Uint8Array(await blob.arrayBuffer());let str="";for(let i=0;i<buf.length;i+=8192)str+=String.fromCharCode(...buf.subarray(i,i+8192));assets.push({id,type:blob.type,data:btoa(str)});}
   return JSON.stringify({format:FORMAT,version:VERSION,record,assets});
 }
 async function importGame(input){
   const raw=typeof input==="string"?input:await input.text();let data;try{data=JSON.parse(raw);}catch{throw fail("Invalid JSON","CORRUPT_SAVE");}
   let record,assets=[],legacy=false;
   if(data?.schema===core.SCHEMA){legacy=true;record=await makeRecord(data,"Imported game");}
   else{check(data?.format===FORMAT&&data.version===VERSION,"Unsupported backup version","UNSUPPORTED_VERSION");record=await verify(data.record);check(Array.isArray(data.assets),"Missing asset manifest");assets=data.assets;}
   // Validate all contents before any writes. Imported games get independent slot IDs.
   if(!legacy)check(JSON.stringify(assets.map(a=>a.id).sort())===JSON.stringify(record.refs),"Incomplete or duplicate assets");
   const binaries=[];
   for(const a of assets){check(/^image\/(png|jpeg|webp|gif|avif)$/.test(a.type),"Invalid image type");const b=Uint8Array.from(atob(a.data),x=>x.charCodeAt(0));check(a.id==="sha256:"+await hash(b),"Corrupt image");binaries.push({id:a.id,blob:new Blob([b],{type:a.type})});}
   core.restoreGame(record.payload.state,{sceneController});
   const id="import-"+uid();
   await tx(STORES,"readwrite",async s=>{
     for(const b of binaries)await req(s.assets.put(b,b.id));
     await ensureAssets(s.assets,record.refs);
     if(legacy)await req(s.originals.put(raw,id));
     await req(s.slots.put({id,current:record,previous:null},id));await req(s.meta.put(id,"active"));
   });return id;
 }
 // Queue snapshots in order, never capture a live in-flight response. Caller handles errors.
 let queue=Promise.resolve();
 function enqueue(source,options){const snapshot=stateOf(source),opts={...options,ui:copy(options?.ui??{})};const task=queue.catch(()=>{}).then(()=>save(snapshot,opts));queue=task;return task;}
 function watch(game,{getOptions=()=>({}),onError=()=>{}}={}){
   const persist=()=>{const options=getOptions();if(options.busy||game.getPendingTurn()?.status==="awaiting")return;return enqueue(game,options).catch(onError);};
   const unsubscribe=game.subscribe(persist);return {persist,unsubscribe};
 }
 return Object.freeze({save,enqueue,watch,flush:()=>queue,list,load,latest,remove,putImage,getImage,estimate,cleanup,saveProfile,profiles,exportGame,importGame});
}
const api=Object.freeze({VERSION,DB,create});
if(typeof module==="object"&&module.exports)module.exports=api;else g.VGSaveLoad=api;
})(globalThis);
