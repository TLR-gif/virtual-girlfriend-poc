const assert=(ok,msg)=>{if(!ok)throw Error(msg);};
const equal=(a,b,msg)=>assert(JSON.stringify(a)===JSON.stringify(b),msg);
const rejects=async(fn,code)=>{try{await fn();}catch(e){if(!code||e.code===code)return;throw e;}throw Error("Expected rejection: "+code);};
export function fixture(core){
 const game=core.createGame({player:{id:"player",name:"Alex",age:35,gender:"male"},mode:"story",startAt:"2026-12-31T23:55"});
 game.addCharacter({id:"friend",name:"Jamie",age:30,gender:"female",physical:{hair:"brown"},personality_traits:{trust:3},relationship_id:"strangers"});
 game.startScene({characterId:"friend",channel:"chat",situation:"Talking at home",location:"Home"});
 game.setWardrobe("friend",{top:{item:"sweater",worn:true}},game.getSceneToken());return game;
}
export async function runChecks(core,api,report=()=>{}){
 const dbName="vgapp_save_load_test_"+crypto.randomUUID();
 const db=api.create({core,dbName,storage:{estimate:async()=>({usage:85,quota:100})}});
 const cases=[];
 const test=async(name,fn)=>{try{await fn();cases.push({name,ok:true});}catch(e){cases.push({name,ok:false,error:e.message});}report(cases);};
 const a=fixture(core),b=fixture(core); let imageId,backup;
 try{
 await test("D01 — Game State subscription saves committed revision",async()=>{
   const w=db.watch(a);a.advanceClock(2);await db.flush();w.unsubscribe();equal((await db.latest()).game.getSnapshot(),a.getSnapshot(),"Snapshot differs");
 });
 await test("D02 — Independent slots and exact restore",async()=>{
   await db.save(a,{name:"First",ui:{storyContacts:[{id:"friend"}]}});await db.save(b,{name:"Second"});
   assert((await db.list()).length===2,"Slot count");equal((await db.load(a.getSnapshot().game.id)).game.getSnapshot(),a.getSnapshot(),"State lost");
   equal((await db.load(a.getSnapshot().game.id)).ui.storyContacts,[{id:"friend"}],"UI metadata lost");
 });
 await test("D03 — Aborted IndexedDB transaction retains previous save",async()=>{
   const before=a.getSnapshot();a.advanceClock(5);await rejects(()=>db.save(a,{simulateFailure:true}),"SIMULATED_FAILURE");
   equal((await db.load(before.game.id)).game.getSnapshot(),before,"Write failure replaced committed data");
 });
 await test("D03 — Corrupt current record falls back to previous",async()=>{
   await db.save(a);const r=await new Promise((ok,no)=>{const q=indexedDB.open(dbName);q.onsuccess=()=>ok(q.result);q.onerror=()=>no(q.error);});
   await new Promise((ok,no)=>{const t=r.transaction("slots","readwrite"),s=t.objectStore("slots"),q=s.get(a.getSnapshot().game.id);q.onsuccess=()=>{const v=q.result;v.current.checksum="corrupt";s.put(v,v.id);};t.oncomplete=ok;t.onabort=no;});r.close();
   const recovered=await db.load(a.getSnapshot().game.id);assert(recovered.recovered,"Did not recover previous");assert(recovered.game.getClock().elapsedMinutes===2,"Wrong revision recovered");
 });
 await test("D04 — Independent character retains initial configuration, strips evolved state",async()=>{
   const p={...a.getSnapshot().characters.friend,memories:{x:1},relationship:{id:"friends",label:"Friends",affinity:99},known_for:{id:"about_a_year",label:"About a year",minutes:525600},relationship_id:"friends",relationship_state:{rapport:99},conversations:[1]};
   await db.saveProfile(p);const [saved]=await db.profiles();
   assert(saved.physical.hair==="brown"&&saved.relationship.id==="friends"&&!saved.relationship.affinity&&saved.relationship_id==="friends"&&saved.known_for.id==="about_a_year"&&!saved.relationship_state&&!saved.memories&&!saved.conversations,"Profile mixed with game state");
 });
 await test("D05 — Binary image deduplication and Game State reference",async()=>{
   const blob=new Blob([Uint8Array.from([137,80,78,71,13,10,26,10])],{type:"image/png"});
   imageId=await db.putImage(blob);assert(imageId===await db.putImage(blob),"Duplicate image ID");
   const item=a.beginSceneImage({parameters:{seed:15}});a.finishSceneImage(item.id,{assetRef:imageId});await db.save(a);
   assert((await db.getImage(imageId)).size===blob.size,"Binary lost");
 });
 await test("D06 — Portable export, deletion and import with image",async()=>{
   const id=a.getSnapshot().game.id;backup=await db.exportGame(id);await db.remove(id);await db.cleanup();assert(!(await db.getImage(imageId)),"Orphan not removed");
   const imported=await db.importGame(backup);equal((await db.load(imported)).game.getSnapshot(),a.getSnapshot(),"Imported state differs");assert(await db.getImage(imageId),"Imported image missing");
 });
 await test("D07 — Legacy migration and corrupt/future file rejection",async()=>{
   const id=await db.importGame(b.serialize());equal((await db.load(id)).game.getSnapshot(),b.getSnapshot(),"Legacy migration lost state");
   const count=(await db.list()).length;
   await rejects(()=>db.importGame("{"),"CORRUPT_SAVE");await rejects(()=>db.importGame(JSON.stringify({format:"vg-save",version:99})),"UNSUPPORTED_VERSION");
   const damaged=JSON.parse(backup);damaged.record.payload.state.clock.elapsedMinutes++;await rejects(()=>db.importGame(JSON.stringify(damaged)),"CORRUPT_SAVE");
   assert((await db.list()).length===count,"Invalid imports changed storage");
 });
 await test("D08 — Quota warning and cleanup preserves referenced images",async()=>{
   assert((await db.estimate()).warning,"Missing quota warning");await db.cleanup();assert(await db.getImage(imageId),"Cleanup removed referenced image");
 });
 await test("D09 — Separate database; future active generation blocked",async()=>{
   assert(api.DB!=="vgapp_poc_010_db","Uses diagnostic database");await rejects(()=>db.save(b,{busy:true}),"BUSY");
 });
 await test("D10 — Close/reopen adapter and verify persistent game",async()=>{
   const next=api.create({core,dbName});assert((await next.list()).length>=2,"Reopen lost saves");assert(await next.latest(),"No active save");
 });
 }finally{await new Promise((ok,no)=>{const q=indexedDB.deleteDatabase(dbName);q.onsuccess=ok;q.onerror=()=>no(q.error);q.onblocked=()=>no(Error("Test database blocked"));});}
 return cases;
}
