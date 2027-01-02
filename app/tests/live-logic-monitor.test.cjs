const test=require("node:test"),assert=require("node:assert/strict");
const monitorApi=require("../dev/live-logic-monitor.js"),core=require("../core/game-state.js"),engine=require("../chat/chat-engine.js"),coordinator=require("../chat/chat-coordinator.js");
function fixture(){
 const game=core.createGame({player:{id:"p",name:"Alex",age:35,gender:"male"},mode:"quick",startAt:"2026-12-31T23:55"});
 game.addCharacter({id:"c",name:"Jamie",age:30,gender:"female",relationship_id:"strangers",acquaintance_duration_id:"just_met",personality_traits:{sociability:4,trust:2},preferences:{interests:["music"]}});
 game.startScene({characterId:"c",channel:"chat",situation:"Two adults meet online."});return game;
}
const response=()=>JSON.stringify({character_response:"Hello!",rapport_events:[],affinity_events:[]});
function create(monitor,generateText=response,rng=()=>0.42){return coordinator.create({engineApi:engine,monitor,generateText,rng,maxAttempts:2});}
test("default off, no notification, no capture or provider duplication",async()=>{
 const m=monitorApi.create(),game=fixture();let calls=0,updates=0;m.subscribe(()=>updates++);m.attachStore(game);
 await create(m,()=>{calls++;return response();}).send(game,"Hello!");
 assert.equal(calls,1);assert.equal(updates,0);assert.equal(m.snapshot().events.length,0);assert.equal(game.getConversation("c").transcript.length,1);
});
test("deferred capture includes real dice, provider validation, candidate and central commit",async()=>{
 const m=monitorApi.create({source:"fixture"}),game=fixture();m.attachStore(game);m.setMode("deferred");let updates=0;m.subscribe(()=>updates++);
 await create(m).send(game,"Hello!");
 const {events}=m.snapshot(),keys=events.map(x=>x.module+":"+x.event);
 assert.equal(updates,0);for(const key of ["chat:begin","dice:rolled","chat:checkpointed","provider:request","provider:received","provider:validated","relationship:validated","state:turn:commit","chat:committed"])assert.ok(keys.includes(key),key);
 assert.ok(keys.indexOf("relationship:validated")<keys.indexOf("state:turn:commit"));
 const roll=events.find(e=>e.module==="dice").details.rolls.find(x=>x.trait==="sociability");assert.equal(roll.roll,43);
 const candidate=events.find(e=>e.module==="relationship").details.candidate;assert.equal(candidate.rapport,game.getRelationship("c").rapport);
 assert.ok(events.every(e=>e.source==="fixture"));
 assert.ok(!JSON.stringify(events).includes("Hello!"));assert.ok(!JSON.stringify(events).includes("instruction"));
});
test("live failure and retry reuse exact rolls without a premature commit",async()=>{
 const m=monitorApi.create(),game=fixture();m.attachStore(game);m.setMode("live");let calls=0,rolls=0,failed=true,updates=0;m.subscribe(()=>updates++);
 const c=create(m,()=>{calls++;if(failed)throw Error("offline");return response();},()=>{rolls++;return .42;});
 await assert.rejects(c.send(game,"Hello!"),/offline/);
 assert.equal(calls,2);assert.equal(game.getConversation("c").transcript.length,0);assert.ok(game.getPendingTurn());
 const before=rolls;failed=false;await c.retry(game);
 assert.equal(rolls,before);assert.equal(calls,3);assert.equal(game.getConversation("c").transcript.length,1);
 const es=m.snapshot().events;assert.equal(es.filter(e=>e.module==="provider"&&e.event==="failed").length,2);
 assert.deepEqual(es.find(e=>e.event==="rolled").details.rolls,es.find(e=>e.event==="reused").details.rolls);
 assert.equal(es.filter(e=>e.event==="committed").length,1);assert.ok(updates>0);
});
test("capacity, observer isolation, defensive snapshots and off detaches state",async()=>{
 const m=monitorApi.create({capacity:3}),game=fixture();m.attachStore(game);m.setMode("live");m.subscribe(()=>{throw Error("observer broke");});
 await create(m).send(game,"Hello!");
 const snap=m.snapshot();assert.equal(snap.events.length,3);assert.ok(snap.dropped>0);
 snap.events.length=0;assert.equal(m.snapshot().events.length,3);
 m.setMode("off");const old=m.snapshot();await create(m).send(game,"Hello again!");
 assert.deepEqual(m.snapshot(),old);m.clear();assert.equal(m.snapshot().dropped,0);
 m.destroy();assert.equal(m.mode,"off");
});
test("switching stores detaches old observer and destroy is safe",()=>{
 const a=fixture(),b=fixture(),m=monitorApi.create();m.setMode("deferred");m.attachStore(a);m.attachStore(b);
 a.addCharacter({id:"old",name:"Old",age:30,gender:"female"});assert.equal(m.snapshot().events.length,0);
 b.addCharacter({id:"new",name:"New",age:30,gender:"female"});assert.equal(m.snapshot().events.length,1);m.destroy();
});
