import {fixture,runChecks} from "./checks.mjs";
const $=id=>document.getElementById(id),core=globalThis.VGGameState,api=globalThis.VGSaveLoad;
const db=api.create({core,dbName:"vgapp_save_load_lab_v2"});let game=null,slot=null;
const status=t=>$("status").textContent=t;
async function refresh(){
 $("slots").replaceChildren();
 for(const x of await db.list()){
   const row=document.createElement("article"),p=document.createElement("p");p.textContent=x.name+" · "+x.gameAt+" · rev "+x.revision;row.append(p);
   for(const [label,fn] of [["Load",async()=>{const r=await db.load(x.id);game=r.game;slot=r.id;status("Loaded "+r.name+(r.recovered?" (recovered previous)":""));}],["Export",async()=>{const a=document.createElement("a");a.href=URL.createObjectURL(new Blob([await db.exportGame(x.id)],{type:"application/json"}));a.download=x.id+".json";a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);}],["Delete",async()=>{await db.remove(x.id);if(slot===x.id){slot=null;game=null;}}]]){
     const b=document.createElement("button");b.textContent=label;b.onclick=async()=>{try{await fn();await refresh();}catch(e){status(e.message);}};row.append(b);
   }$("slots").append(row);
 }
}
function bind(id,fn){$(id).onclick=async()=>{try{$(id).disabled=true;await fn();await refresh();}catch(e){status(e.message);}finally{$(id).disabled=false;}};}
bind("run",async()=>{const results=await runChecks(core,api,rows=>{$("results").textContent=rows.map(x=>(x.ok?"PASS ":"FAIL ")+x.name+(x.error?": "+x.error:"")).join("\n");});$("results").dataset.done="true";$("results").dataset.passed=String(results.filter(x=>x.ok).length);});
bind("reload",()=>location.reload());
bind("continue",async()=>{const r=await db.latest();if(!r)throw Error("No saved fixture");game=r.game;slot=r.id;status("Recovered "+r.name+" · "+game.getClock().now);});
bind("create",async()=>{game=fixture(core);slot=(await db.save(game,{name:$("name").value})).id;status("Fixture saved");});
bind("advance",async()=>{if(!game)throw Error("Load or create a fixture");game.advanceClock(5);await db.save(game,{slotId:slot,name:$("name").value});status("Saved "+game.getClock().now);});
bind("fail",async()=>{if(!game)throw Error("Load or create a fixture");const previous=(await db.load(slot)).game.serialize();game.advanceClock(5);try{await db.save(game,{slotId:slot,simulateFailure:true});}catch(e){if(e.code!=="SIMULATED_FAILURE")throw e;}const r=await db.load(slot);if(r.game.serialize()!==previous)throw Error("Recovery failed");game=r.game;status("Aborted write; previous state recovered");});
bind("cleanup",async()=>{const r=await db.cleanup();status("Removed "+r.removed+" unreferenced images");});
$("import").onchange=async()=>{try{if($("import").files[0]){await db.importGame($("import").files[0]);await refresh();status("Imported new slot");}}catch(e){status(e.message);}};
refresh().catch(e=>status(e.message));
