"use strict";
const {test}=require("node:test");
const assert=require("node:assert/strict");
const core=require("../core/game-state.js");
const api=require("../storage/save-load.js");
// Minimal transaction test double: async requests, atomic commit/abort, cloned data.
// This is NOT a browser IndexedDB implementation; run tools/save-load in a browser too.
function fakeIDB(){
 const dbs=new Map();
 function request(fn){const r={};setImmediate(()=>{try{r.result=fn();r.onsuccess?.();}catch(e){r.error=e;r.onerror?.();}});return r;}
 return {
   open(name){const r={};setImmediate(()=>{
     const fresh=!dbs.has(name);if(fresh)dbs.set(name,new Map());const stores=dbs.get(name);
     r.result={objectStoreNames:{contains:k=>stores.has(k)},createObjectStore:k=>stores.set(k,new Map()),close(){},
       transaction(names,mode){
         const data=new Map((typeof names==="string"?[names]:names).map(k=>[k,new Map([...stores.get(k)].map(([key,v])=>[key,structuredClone(v)]))]));
         let timer,aborted=false,pending=0;const t={error:null};
         function settle(){clearImmediate(timer);if(!pending&&!aborted)timer=setImmediate(()=>{if(aborted)return;if(mode==="readwrite")for(const [k,v] of data)stores.set(k,v);t.oncomplete?.();});}
         function run(fn){clearImmediate(timer);pending++;const r={};setImmediate(()=>{if(aborted)return;try{r.result=fn();r.onsuccess?.();}catch(e){r.error=e;r.onerror?.();t.error=e;t.abort();}finally{pending--;settle();}});return r;}
         t.objectStore=k=>{const m=data.get(k);return {get:key=>run(()=>structuredClone(m.get(key))),getAll:()=>run(()=>[...m.values()].map(v=>structuredClone(v))),put:(value,key)=>run(()=>m.set(key,structuredClone(value))),delete:key=>run(()=>m.delete(key))};};
         t.abort=()=>{if(aborted)return;aborted=true;clearImmediate(timer);setImmediate(()=>t.onabort?.());};settle();return t;
       }};
     if(fresh)r.onupgradeneeded?.();r.onsuccess?.();
   });return r;},
   deleteDatabase:name=>request(()=>dbs.delete(name))
 };
}
test("Save & Load Lab scenarios against simulated IndexedDB",async()=>{
 globalThis.indexedDB=fakeIDB();
 const {runChecks}=await import("../../tools/save-load/checks.mjs");
 const results=await runChecks(core,api);
 assert.equal(results.length,11);assert.deepEqual(results.filter(x=>!x.ok),[]);
});
test("Actual Game State integrated scene, world, relationship, calendar and transcript round trip",async()=>{
 const fs=require("node:fs"),path=require("node:path");
 const {createSceneIntegration}=await import("../scene/integration.mjs");
 const read=p=>JSON.parse(fs.readFileSync(path.resolve(__dirname,"../../tools",p),"utf8"));
 const sceneController=createSceneIntegration({scheduleRules:read("character-engine/schedule-rules.json"),catalog:read("character-engine/catalogs.json"),wardrobeData:read("appearance-engine/wardrobe-data.json")});
 const db=api.create({core,sceneController,indexedDB:fakeIDB()});
 const game=core.createGame({player:{id:"p",name:"Alex",age:35,gender:"male"},mode:"story",startAt:"2026-12-31T23:55",sceneController});
 game.addCharacter({id:"a",name:"Jamie",age:30,gender:"female",relationship_id:"strangers",acquaintance_duration_id:"just_met"});
 game.startScene({characterId:"a",channel:"chat",situation:"Talking remotely",location:"Remote"});
 const engineApi=require("../chat/chat-engine.js");
 const coordinator=require("../chat/chat-coordinator.js").create({engineApi,rng:()=>0.42,generateText:async()=>JSON.stringify({character_response:"Hello!",rapport_events:[],affinity_events:[]})});
 game.sceneEvent({type:"world_ready"});await coordinator.send(game,"Hi!");game.sceneEvent({type:"suspend"});game.recordMemory("a",{kind:"fact",topic:"favorite drink",content:"Alex likes tea",importance:3,private:true},{eventId:"memory-fixture"});
 const {createCalendar,appointmentEvent,gameMinute}=await import("../../tools/character-engine/appointments.mjs");
 const city=game.getSnapshot().sceneRuntime.world.cities[0],venue=city.places.find(x=>x.type==="cafe");
 const now=gameMinute(game.getClock().now),env={now,rules:read("character-engine/schedule-rules.json"),actors:{p:{},a:{}},routeFeasible:()=>true};
 const terms={start:now+60,end:now+90,location:{cityId:city.id,placeId:venue.id,label:venue.name},travel:{p:{before:0,after:0},a:{before:0,after:0}}};
 let event={id:"propose",type:"propose",appointmentId:"next-meeting",actorId:"p",participants:["p","a"],terms};
 let result=appointmentEvent(createCalendar(),event,env);game.commitCalendar(result.calendar,game.getSnapshot().revision,event.id);
 event={id:"accept",type:"accept",appointmentId:"next-meeting",actorId:"a"};result=appointmentEvent(result.calendar,event,env);game.commitCalendar(result.calendar,game.getSnapshot().revision,event.id);
 await db.save(game);const loaded=await db.latest();
 assert.deepEqual(loaded.game.getSnapshot(),game.getSnapshot());
 assert.equal(loaded.game.getSnapshot().scene.status,"suspended");assert.ok(loaded.game.getSnapshot().sceneRuntime.world);
 assert.equal(loaded.game.getConversation("a").transcript.length,1);assert.equal(loaded.game.getMemories("a")[0].content,"Alex likes tea");assert.equal(loaded.game.getSnapshot().calendar.appointments["next-meeting"].status,"confirmed");
});
test("No checkpoint saved while a real coordinator is generating; successful result saved exactly once",async()=>{
 const db=api.create({core,indexedDB:fakeIDB()});
 const game=core.createGame({player:{id:"p",name:"Alex",age:35,gender:"male"},mode:"quick",startAt:"2026-12-31T23:55"});
 game.addCharacter({id:"a",name:"Jamie",age:30,gender:"female",relationship_id:"strangers",acquaintance_duration_id:"just_met"});
 game.startScene({characterId:"a",channel:"chat",situation:"Hello"});
 let release;const c=require("../chat/chat-coordinator.js").create({engineApi:require("../chat/chat-engine.js"),rng:()=>0.42,generateText:()=>new Promise(r=>release=r)});
 await db.save(game);const w=db.watch(game);const task=c.send(game,"Hello!");
 while(!release)await new Promise(r=>setImmediate(r));
 await db.flush();assert.equal((await db.latest()).game.getPendingTurn(),null);
 release(JSON.stringify({character_response:"Hello!",rapport_events:[],affinity_events:[]}));await task;await db.flush();w.unsubscribe();
 assert.equal((await db.latest()).game.getConversation("a").transcript.length,1);
});
