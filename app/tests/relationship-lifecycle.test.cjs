const test=require("node:test");
const assert=require("node:assert/strict");
const core=require("../core/game-state.js");
const engine=require("../chat/chat-engine.js");
const coordinator=require("../chat/chat-coordinator.js");
const profile=(id="c",relationship_id="coworkers")=>({id,name:"Jamie",age:30,gender:"female",relationship_id,acquaintance_duration_id:"about_a_month",personality_traits:{monogamy:1},preferences:{}});
const player={id:"p",name:"Alex",age:35,gender:"male"};
function gameFor(mode="quick",p=profile()){
 const game=core.createGame({player,mode,startAt:"2026-12-31T23:55"});
 game.addCharacter(p);game.startScene({characterId:p.id,channel:"chat",situation:"Two adults talk."});return game;
}
const evt=(kind,p,c,commitment=null)=>({kind,player_evidence:p,character_evidence:c,commitment,reason:"Explicit fictional relationship decision."});
const envelope=(reply,event=null,rapport_events=[])=>JSON.stringify({character_response:reply,rapport_events,affinity_events:[],engagement_event:null,relationship_event:event});
function fixture(){
 let output,calls=0;
 const c=coordinator.create({engineApi:engine,generateText:({instruction})=>{calls++;assert.match(instruction,/RELATIONSHIP EVENT:/);if(output instanceof Error)throw output;return output;},rng:()=>.42,maxAttempts:1});
 return {c,get calls(){return calls;},set(value){output=value;},async send(g,msg,reply,event=null,rapport=[]){output=envelope(reply,event,rapport);return c.send(g,msg);}};
}
const life=(g,id="c")=>g.getRelationship(id).lifecycle;
const memories=(g,id="c")=>g.getSnapshot().memories[id]?.relationshipEvents??[];
const scores=(g,id="c")=>{const r=g.getRelationship(id);return [r.rapport,r.sexual_attraction,r.romantic_interest,r.engagement];};
test("initial labels retain existing relationships, without invented agreements",()=>{
 for(const [rel,status,former] of [["romantic_partners","romantic_partners",false],["spouses","spouses",false],["ex_partners","ex_partners",false],["former_friends","none",true],["coworkers","none",false]]){
  const g=gameFor("quick",profile("c",rel)),f=fixture();f.c.ensureConversation(g);
  assert.deepEqual(life(g),{romantic_status:status,commitment:"unspecified",former_friends:former});
  assert.equal(memories(g).length,0);
 }
});
for(const mode of ["quick","story"])test(mode+": friendship/romance independent; mutual start, commitment, breakup and reconciliation persist",async()=>{
 let g=gameFor(mode),f=fixture();f.c.ensureConversation(g);const initial=scores(g);
 let r=await f.send(g,"Let's be partners.","Yes, let's be partners.",evt("start_relationship","Let's be partners.","Yes, let's be partners."));
 assert.equal(life(g).romantic_status,"romantic_partners");
 assert.equal(g.getRelationship("c").original_relationship_id,"coworkers");
 assert.match(r.turn.relationship_label,/Coworkers.*Romantic partners/);
 assert.equal(life(g).commitment,"unspecified");
 await f.send(g,"I want exclusivity.","I agree to be exclusive.",evt("set_commitment","I want exclusivity.","I agree to be exclusive.","exclusive"));
 assert.equal(life(g).commitment,"exclusive");
 await f.send(g,"Can we be open?","I don't agree.",null);assert.equal(life(g).commitment,"exclusive");
 g.startScene({characterId:"c",channel:"in_person",situation:"A new scene."});
 await f.send(g,"I'm ending our relationship.","I understand.",evt("breakup","I'm ending our relationship.",""));
 assert.equal(life(g).romantic_status,"ex_partners");assert.equal(life(g).commitment,"unspecified");
 g=core.restoreGame(g.serialize());assert.equal(memories(g).length,3);
 g.startScene({characterId:"c",channel:"webcam",situation:"A later call."});
 await f.send(g,"Let's get back together.","Yes, let's get back together.",evt("reconcile","Let's get back together.","Yes, let's get back together."));
 assert.equal(life(g).romantic_status,"romantic_partners");assert.equal(life(g).commitment,"unspecified");
 assert.deepEqual(scores(g),initial);assert.equal(f.calls,5);
 assert.equal(memories(g).length,4);assert.deepEqual(memories(g).map(e=>e.sourceTurnId),[1,2,4,5]);
 assert.deepEqual(memories(g).map(e=>e.gameMinute),memories(g).map(e=>g.getConversation("c").transcript.find(t=>t.turnId===e.sourceTurnId).gameMinute));assert.ok(g.getClock().elapsedSeconds>0&&g.getClock().elapsedSeconds<60);assert.equal(memories(g)[3].channel,"webcam");
 assert.deepEqual(core.restoreGame(g.serialize()).getSnapshot(),g.getSnapshot());
});
test("reject one-sided proposal, fabricated quote, impossible transition, or unknown event",async()=>{
 const g=gameFor(),f=fixture();
 for(const [message,reply,event] of [
  ["Let's be a couple.","Maybe.",evt("start_relationship","Let's be a couple.","")],
  ["Hi.","Hello.",evt("start_relationship","I agree.","Hello.")],
  ["Let's break up.","Okay.",evt("breakup","Let's break up.","")],
  ["Let's try again.","Yes.",evt("reconcile","Let's try again.","Yes.")],
  ["Exclusive?","Yes.",evt("set_commitment","Exclusive?","Yes.","exclusive")],
  ["Hello.","Hello.",evt("invented","Hello.","Hello.")]
 ])await f.send(g,message,reply,event);
 assert.equal(life(g).romantic_status,"none");assert.equal(memories(g).length,0);
});
test("even maximum feelings and an incomplete model JSON cannot create a partnership",async()=>{
 const g=gameFor("story",{...profile(),initial_rapport:100,initial_sexual_attraction:100,initial_romantic_interest:100,initial_engagement:100}),f=fixture();
 await f.send(g,"Hi.","Hello.");assert.equal(life(g).romantic_status,"none");
 f.set(envelope("Yes, I agree.",evt("start_relationship","Let's be partners.","Yes, I agree.")).slice(0,-1));
 await f.c.send(g,"Let's be partners.");assert.equal(life(g).romantic_status,"none");assert.equal(memories(g).length,0);
});
test("character-only breakup and explicit friendship ending are possible",async()=>{
 const f=fixture(),g=gameFor("quick",profile("c","romantic_partners"));
 await f.send(g,"Good morning.","I'm ending our relationship.",evt("breakup","","I'm ending our relationship."));
 assert.equal(life(g).romantic_status,"ex_partners");
 const h=gameFor("quick",profile("c","close_friends"));
 await f.send(h,"I don't want to be friends anymore.","I understand.",evt("end_friendship","I don't want to be friends anymore.",""));
 assert.equal(h.getRelationship("c").bond_id,"acquaintances");assert.equal(life(h).former_friends,true);
 assert.equal(memories(h).length,1);assert.match(engine.relationshipLabel(h.getRelationship("c")),/Former friends/);
});
test("approved social bond rules still evolve and record milestones",async()=>{
 const g=gameFor("quick",{...profile("c","strangers"),acquaintance_duration_id:"just_met",initial_rapport:25}),f=fixture();
 await f.send(g,"I play piano too.","Nice!",null,[{kind:"mutual_interest",evidence:"I play piano too.",reason:"Shared music"}]);
 await f.send(g,"I understand how hard moving can be.","Thanks.",null,[{kind:"understanding",evidence:"I understand how hard moving can be.",reason:"Specific understanding"}]);
 assert.equal(g.getRelationship("c").bond_id,"acquaintances");assert.equal(memories(g).length,1);assert.equal(memories(g)[0].kind,"social_bond");
});
test("retry and discard are atomic, legacy sessions migrate only on success",async()=>{
 const g=gameFor(),f=fixture();f.c.ensureConversation(g);
 const raw=g.getSnapshot();delete raw.conversations.c.engineSession.relationship_state.lifecycle;
 let old=core.restoreGame(raw);assert.equal(life(old),undefined);
 f.set(Error("offline"));await assert.rejects(f.c.send(old,"Let's become partners."),/offline/);
 assert.equal(life(old),undefined);assert.equal(memories(old).length,0);
 old=core.restoreGame(old.serialize());f.c.discard(old);assert.equal(life(old),undefined);
 f.set(Error("offline"));await assert.rejects(f.c.send(old,"Let's become partners."),/offline/);
 old=core.restoreGame(old.serialize());f.set(envelope("Yes, let's become partners.",evt("start_relationship","Let's become partners.","Yes, let's become partners.")));
 await f.c.retry(old);assert.equal(life(old).romantic_status,"romantic_partners");assert.equal(memories(old).length,1);
 await assert.rejects(f.c.retry(old),/No turn/);assert.equal(memories(old).length,1);
});
test("character isolation and forged memory evidence are checked",async()=>{
 const g=gameFor("story"),f=fixture();
 await f.send(g,"Let's become partners.","Yes, let's become partners.",evt("start_relationship","Let's become partners.","Yes, let's become partners."));
 g.addCharacter(profile("other"));g.startScene({characterId:"other",channel:"chat",situation:"Another conversation."});
 await f.send(g,"Hi.","Hi.");
 assert.equal(life(g,"other").romantic_status,"none");assert.equal(memories(g,"other").length,0);assert.equal(memories(g).length,1);
 const bad=g.getSnapshot();bad.memories.c.relationshipEvents[0].event.player_evidence="fabricated";
 assert.throws(()=>core.restoreGame(bad),/memory evidence/);
 const corrupted=g.getConversation("c").engineSession;corrupted.relationship_state.lifecycle.romantic_status="invalid";
 assert.throws(()=>engine.restoreSession(corrupted),/lifecycle/);
});
test("legacy mirrored engine matches production source",()=>{
 assert.equal(require("node:fs").readFileSync(require("node:path").join(__dirname,"../chat/chat-engine.js"),"utf8"),require("node:fs").readFileSync(require("node:path").join(__dirname,"../app/chat/chat-engine.js"),"utf8"));
});
test("scene controller records encounter provenance in relationship memory",async()=>{
 const {createSceneIntegration}=await import("../scene/integration.mjs");
 const fs=require("node:fs"),path=require("node:path");
 const read=p=>JSON.parse(fs.readFileSync(path.join(__dirname,"../../tools",p),"utf8"));
 const sceneController=createSceneIntegration({scheduleRules:read("character-engine/schedule-rules.json"),catalog:read("character-engine/catalogs.json"),wardrobeData:read("appearance-engine/wardrobe-data.json")});
 const g=core.createGame({player,mode:"story",startAt:"2026-12-31T23:55",sceneController});
 g.addCharacter(profile());g.startScene({characterId:"c",channel:"chat",situation:"A conversation."});
 const f=fixture();await f.send(g,"Let's be partners.","Yes, let's be partners.",evt("start_relationship","Let's be partners.","Yes, let's be partners."));
 const t=g.getConversation("c").transcript[0],m=memories(g)[0];
 assert.ok(t.encounterId);assert.equal(m.encounterId,t.encounterId);assert.equal(m.sceneId,t.sceneId);
 assert.equal(memories(core.restoreGame(g.serialize(),{sceneController}))[0].encounterId,t.encounterId);
});
