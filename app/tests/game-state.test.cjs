"use strict";
const test=require("node:test");
const assert=require("node:assert/strict");
const VG=require("../core/game-state.js");

const fresh=()=>VG.createGame({player:{id:"player-1",name:"Alex",age:35},
  gameId:"game-1",mode:"quick",startAt:"2026-01-03T23:59"});
const profile={id:"char-1",name:"Jamie",age:30,appearance:{hair:"brown"},traits:{trust:2}};
function engineSession(){return {schema:"vg-chat-1",engine_version:"1.0.0",
  profile:{name:"Jamie",relationship_id:"acquaintances",acquaintance_duration_id:"one_day",traits:{trust:2}},
  situation:"At a cafe",channel:"in_person",mode:"combined",
  relationship_state:{turns:0,elapsed_minutes:0,known_minutes:1440,initial_known_minutes:1440,
    rapport:30,sexual_attraction:0,romantic_interest:0},history:[],pending:null};}
function setup(){const g=fresh();g.addCharacter(profile);
  g.startScene({characterId:"char-1",channel:"in_person",situation:"At a cafe",location:"Cafe",sceneId:"scene-1"});
  g.registerConversation("char-1",JSON.stringify(engineSession()));return g;}
function completed(g,message="Hello",reply="Good to see you!"){
  const s=g.getConversation("char-1").engineSession, p=g.getPendingTurn(), sc=g.getSnapshot().scene;
  s.channel=sc.channel;s.situation=sc.situation;
  s.relationship_state={...s.relationship_state,turns:s.relationship_state.turns+1,
    elapsed_minutes:s.relationship_state.elapsed_minutes+2,known_minutes:s.relationship_state.known_minutes+2,
    rapport:s.relationship_state.rapport+1};
  s.history=[...s.history,{role:"protagonist",content:message},{role:"character",content:reply}].slice(-24);
  s.pending=null;
  return {turn:{turn_id:s.relationship_state.turns,character_response:reply,relationship_state:structuredClone(s.relationship_state)},
    serializedSession:JSON.stringify(s)};
}
function pending(g,msg="Hello"){return g.beginTurn({characterId:"char-1",playerMessage:msg}).id;}
const fails=(fn,code)=>assert.throws(fn,e=>e.code===code);

test("versioned fresh game; calendar independent of real time",()=>{
  const g=fresh();assert.equal(g.getSnapshot().schema,VG.SCHEMA);assert.equal(g.getClock().now,"2026-01-03T23:59");
  assert.equal(g.getClock().weekday,6);assert.equal(g.getSnapshot().scene,null);
  assert.equal(g.getSnapshot().player.name,"Alex");
});
test("reject invalid game date, mode and numeric minor age",()=>{
  fails(()=>VG.createGame({player:{id:"p",name:"A"},startAt:"2026-02-31T12:00"}),"INVALID_TIME");
  fails(()=>VG.createGame({player:{id:"p",name:"A"},startAt:"2026-01-01T12:00",mode:"unknown"}),"INVALID_MODE");
  fails(()=>VG.createGame({player:{id:"p",name:"A",age:17},startAt:"2026-01-01T12:00"}),"INVALID_PROFILE");
});
test("snapshot cannot mutate game; input copied",()=>{
  const g=fresh(),p=structuredClone(profile);g.addCharacter(p);p.appearance.hair="red";
  const snap=g.getSnapshot();snap.characters["char-1"].appearance.hair="green";
  assert.equal(g.getSnapshot().characters["char-1"].appearance.hair,"brown");
});
test("duplicate IDs and orphan scenes rejected atomically",()=>{
  const g=fresh();fails(()=>g.startScene({characterId:"char-1"}),"UNKNOWN_CHARACTER");
  g.addCharacter(profile);const before=g.serialize();
  fails(()=>g.addCharacter(profile),"DUPLICATE_ID");assert.equal(g.serialize(),before);
});
test("one conversation per player-character pair",()=>{
  const g=setup();fails(()=>g.registerConversation("char-1",engineSession()),"DUPLICATE_CONVERSATION");
  assert.equal(g.getRelationship("char-1").rapport,30);
});
test("pending turn locks scene, clock and second messages",()=>{
  const g=setup(),token=pending(g);assert.equal(g.getPendingTurn().id,token);
  fails(()=>pending(g),"TURN_ACTIVE");fails(()=>g.advanceClock(10),"TURN_ACTIVE");
  fails(()=>g.updateScene({channel:"webcam"},g.getSceneToken()),"TURN_ACTIVE");
});
test("turn commits transcript, affinity, scene revision and five visible-word seconds once",()=>{
  const g=setup(),token=pending(g);const last=g.getSceneToken();
  const result=g.commitChatTurn(token,completed(g));
  assert.equal(result.elapsedSeconds,5);assert.equal(g.getClock().now,"2026-01-03T23:59");
  assert.equal(g.getClock().weekday,6);
  assert.equal(g.getRelationship("char-1").rapport,31);
  assert.equal(g.getConversation("char-1").transcript.length,1);
  assert.equal(g.getSnapshot().scene.revision,last.sceneRevision+1);
  const before=g.serialize();fails(()=>g.commitChatTurn(token,completed(g)),"STALE_TURN");
  assert.equal(before,g.serialize());
});
test("failed turn persists without time, affinity or transcript changes; retry only commits once",()=>{
  let g=setup();const token=pending(g),s=g.getConversation("char-1").engineSession;
  s.pending={turn_id:1,snapshot:{message:"Hello",dice:{example:42}},plan:null};
  g.saveFailedTurn(token,JSON.stringify(s));g=VG.restoreGame(g.serialize());
  assert.equal(g.getPendingTurn().status,"retryable");
  assert.equal(g.getConversation("char-1").engineSession.pending.snapshot.dice.example,42);
  assert.equal(g.getClock().elapsedMinutes,0);assert.equal(g.getRelationship("char-1").rapport,30);
  g.commitChatTurn(token,completed(g));assert.equal(g.getClock().elapsedSeconds,5);
});
test("discard engine pending turn does not consume time or change history",()=>{
  const g=setup(),token=pending(g),s=g.getConversation("char-1").engineSession;
  s.pending={turn_id:1,snapshot:{message:"Hello"},plan:null};g.saveFailedTurn(token,s);
  fails(()=>g.discardPendingTurn(token,s),"TURN_ACTIVE");
  s.pending=null;g.discardPendingTurn(token,s);assert.equal(g.getPendingTurn(),null);
  assert.equal(g.getClock().elapsedMinutes,0);assert.equal(g.getConversation("char-1").transcript.length,0);
});
test("malformed completed session rejected atomically",()=>{
  const g=setup(),token=pending(g),t=completed(g),before=g.serialize();
  t.turn.relationship_state.rapport=999;fails(()=>g.commitChatTurn(token,t),"TURN_MISMATCH");
  assert.equal(g.serialize(),before);
});
test("engine cannot replace initial profile or reply in a commit",()=>{
  const g=setup(),token=pending(g),result=completed(g);
  let s=JSON.parse(result.serializedSession);s.profile.name="Different";
  fails(()=>g.commitChatTurn(token,{...result,serializedSession:s}),"TURN_MISMATCH");
  s=JSON.parse(result.serializedSession);s.history[1].content="Other response";
  fails(()=>g.commitChatTurn(token,{...result,serializedSession:s}),"TURN_MISMATCH");
});
test("history outside engine context remains complete after 15 turns",()=>{
  const g=setup();
  for(let i=0;i<15;i++){const m="Message "+i,t=pending(g,m);g.commitChatTurn(t,completed(g,m));}
  assert.equal(g.getConversation("char-1").transcript.length,15);
  assert.equal(g.getConversation("char-1").engineSession.history.length,24);
  assert.equal(g.getClock().elapsedSeconds,90);
});
test("wardrobe persists while stale scene writes are prevented",()=>{
  const g=setup(),old=g.getSceneToken();
  g.setWardrobe("char-1",{outerwear:{item:"coat",worn:true}},old);
  fails(()=>g.setVisualState("char-1",{pose:"standing"},old),"STALE_SCENE");
  g.startScene({characterId:"char-1",channel:"chat",situation:"At home",sceneId:"scene-2"});
  assert.equal(g.getSnapshot().wardrobe["char-1"].outerwear.worn,true);
  assert.equal(g.getRelationship("char-1").rapport,30);
});
test("completed images for old scene revision never become current",()=>{
  const g=setup();g.setWardrobe("char-1",{top:"shirt"},g.getSceneToken());
  const a=g.beginSceneImage({imageId:"image-1",parameters:{seed:11,guidance:9}});
  assert.equal(a.snapshot.actors[1].wardrobe.top,"shirt");
  g.setWardrobe("char-1",{top:"sweater"},g.getSceneToken());
  const r=g.finishSceneImage("image-1",{assetRef:"asset-old"});assert.equal(r.isCurrent,false);
  assert.equal(g.getCurrentImages().length,0);
  assert.equal(g.getSnapshot().images["image-1"].snapshot.actors[1].wardrobe.top,"shirt");
});
test("current image does not affect time or affinity; image failure does not block chat",()=>{
  const g=setup();g.beginSceneImage({imageId:"image-2"});
  let r=g.finishSceneImage("image-2",{assetRef:"asset-new"});assert.equal(r.isCurrent,true);
  assert.equal(g.getCurrentImages().length,1);g.beginSceneImage({imageId:"image-3"});
  r=g.finishSceneImage("image-3",{error:"Provider unavailable"});assert.equal(r.isCurrent,false);
  const token=pending(g);g.commitChatTurn(token,completed(g));
  assert.equal(g.getClock().elapsedSeconds,5);assert.equal(g.getCurrentImages().length,0);
});
test("manual clock advance updates visual scene revision without changing conversation counters",()=>{
  const g=setup(),sc=g.getSceneToken();g.advanceClock(61);
  assert.equal(g.getClock().now,"2026-01-04T01:00");
  assert.equal(g.getRelationship("char-1").elapsed_minutes,0);
  assert.equal(g.getSceneToken().sceneRevision,sc.sceneRevision+1);
});
test("save and restore preserve values but never change clock automatically",()=>{
  const g=setup(),token=pending(g);g.commitChatTurn(token,completed(g));
  const restored=VG.restoreGame(g.serialize());assert.deepEqual(restored.getSnapshot(),g.getSnapshot());
  assert.deepEqual(restored.getClock(),g.getClock());
});
test("unsupported versions, orphan relationship and invalid transcripts rejected",()=>{
  const g=setup();let s=g.getSnapshot();s.schema="future-schema";
  fails(()=>VG.restoreGame(s),"UNSUPPORTED_SCHEMA");
  s=g.getSnapshot();delete s.relationships["char-1"];fails(()=>VG.restoreGame(s),"INVALID_STATE");
  s=g.getSnapshot();s.conversations["char-1"].transcript.push({});fails(()=>VG.restoreGame(s),"INVALID_STATE");
});
test("UI subscription is notified only on successful operations and can be removed",()=>{
  const g=fresh(),calls=[];const off=g.subscribe((s,t)=>calls.push([s.revision,t]));
  g.addCharacter(profile);fails(()=>g.addCharacter(profile),"DUPLICATE_ID");off();
  g.advanceClock(1);assert.deepEqual(calls,[[1,"character:add"]]);
});
test("malicious special property names and non-JSON values rejected",()=>{
  const g=fresh();
  fails(()=>g.addCharacter(JSON.parse('{"id":"char-2","name":"A","__proto__":{}}')),"INVALID_DATA");
  fails(()=>g.addCharacter({id:"char-2",name:"A",callback:()=>{}}),"INVALID_DATA");
});
test("browser global export works without CommonJS",()=>{
  const vm=require("node:vm"),fs=require("node:fs"),path=require("node:path");
  const source=fs.readFileSync(path.join(__dirname,"../core/game-state.js"),"utf8");
  const ctx=vm.createContext({});vm.runInContext(source,ctx);
  assert.equal(vm.runInContext('VGGameState.createGame({player:{id:"p",name:"Alex"},startAt:"2026-01-03T10:00"}).getClock().now',ctx),"2026-01-03T10:00");
});
test("checkpoint persists exact pending engine dice before response and survives reload",()=>{
  let g=setup();const token=pending(g),s=g.getConversation("char-1").engineSession;
  s.pending={turn_id:1,snapshot:{message:"Hello",dice:{example:19}},plan:null};
  g.checkpointTurn(token,s);g=VG.restoreGame(g.serialize());
  assert.equal(g.getPendingTurn().status,"awaiting");
  assert.equal(g.getConversation("char-1").engineSession.pending.snapshot.dice.example,19);
  assert.equal(g.getClock().elapsedMinutes,0);
  g.commitChatTurn(token,completed(g));assert.equal(g.getClock().elapsedSeconds,5);
});
