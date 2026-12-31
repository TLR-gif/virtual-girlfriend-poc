const test=require("node:test");
const assert=require("node:assert/strict");
const core=require("../core/game-state.js");
const engine=require("../chat/chat-engine.js");
const coordinator=require("../chat/chat-coordinator.js");
const player={id:"test-player",name:"Alex",age:35,gender:"male"};
const other={id:"test-char",name:"Jamie",age:30,gender:"female",relationship_id:"strangers",acquaintance_duration_id:"just_met",personality_traits:{sociability:4,trust:2},preferences:{interests:["music"]}};
const reply=()=>JSON.stringify({character_response:"Hello! How has your day been?",rapport_events:[],affinity_events:[]});
function gameFor(mode="quick"){
 const game=core.createGame({player,mode,startAt:"2026-12-31T23:59"});
 game.addCharacter(other);game.startScene({characterId:other.id,channel:"chat",situation:"Two adults meet online."});return game;
}
function make(generateText,opts={}){return coordinator.create({engineApi:engine,generateText,rng:()=>0.42,...opts});}
test("profile adapter preserves canonical personality and preferences",()=>{
 const c=make(reply),p=c.adaptProfile(other);
 assert.equal(p.traits.sociability,4);assert.equal(p.traits.trust,2);assert.equal(p.traits.monogamy,null);
 assert.deepEqual(p.interests,["music"]);assert.equal(p.relationship_id,"strangers");
 assert.throws(()=>c.adaptProfile({...other,relationship_id:"unsupported"}),/relationship_id/);
 assert.throws(()=>c.adaptProfile({...other,age:17}),/adult/);
});
test("real engine response commits exactly one turn and two minutes",async()=>{
 let requests=0;const game=gameFor();
 const c=make(async({instruction})=>{requests++;assert.ok(instruction.includes("Jamie"));return {generatedText:reply()};});
 const result=c.send(game,"Hello!");
 assert.ok(game.getPendingTurn());assert.equal(game.getClock().elapsedMinutes,0);
 assert.ok(game.getConversation(other.id).engineSession.pending.snapshot.dice);
 await assert.rejects(c.send(game,"Another message"),/wait|pending/i);
 await result;
 assert.equal(requests,1);assert.equal(game.getPendingTurn(),null);assert.equal(game.getClock().now,"2027-01-01T00:01");
 const conversation=game.getConversation(other.id);
 assert.equal(conversation.transcript.length,1);assert.equal(conversation.transcript[0].playerMessage,"Hello!");
 assert.equal(conversation.engineSession.relationship_state.turns,1);
 assert.equal(conversation.engineSession.history.length,2);
});
test("provider failure keeps original dice; retry from restored snapshot commits once",async()=>{
 let calls=0,working=false,rolls=0;
 const c=make(async()=>{calls++;if(!working)throw Error("Provider offline");return reply();},{rng:()=>{rolls++;return 0.42;}});
 const game=gameFor();
 await assert.rejects(c.send(game,"Hello!"),/offline/);
 assert.equal(calls,3);assert.equal(game.getPendingTurn().status,"retryable");
 assert.equal(game.getClock().elapsedMinutes,0);
 const dice=game.getConversation(other.id).engineSession.pending.snapshot.dice;
 assert.ok(dice);const initialRolls=rolls;
 const restored=core.restoreGame(game.serialize());
 assert.deepEqual(restored.getConversation(other.id).engineSession.pending.snapshot.dice,dice);
 working=true;await c.retry(restored);
 assert.equal(rolls,initialRolls);assert.equal(restored.getClock().elapsedMinutes,2);
 assert.equal(restored.getConversation(other.id).transcript.length,1);assert.equal(restored.getPendingTurn(),null);
});
test("discard clears pending without changing relationship, history or clock",async()=>{
 const game=gameFor(),c=make(async()=>{throw Error("Offline");});
 await assert.rejects(c.send(game,"Hello!"),/Offline/);
 const before=game.getConversation(other.id).engineSession.relationship_state;
 c.discard(game);
 assert.equal(game.getPendingTurn(),null);assert.equal(game.getClock().elapsedMinutes,0);
 const conversation=game.getConversation(other.id);
 assert.equal(conversation.engineSession.pending,null);
 assert.deepEqual(conversation.engineSession.relationship_state,before);assert.equal(conversation.transcript.length,0);
});
test("Story contact sessions stay independent and preserve their history",async()=>{
 const game=gameFor("story"),c=make(reply);
 await c.send(game,"Hello one.");
 const second={...other,id:"test-second",name:"Robin"};
 game.addCharacter(second);game.startScene({characterId:second.id,channel:"chat",situation:"A different chat."});
 await c.send(game,"Hello two.");
 game.startScene({characterId:other.id,channel:"webcam",situation:"Back to the first chat."});
 await c.send(game,"Good to see you again.");
 const a=game.getConversation(other.id),b=game.getConversation(second.id);
 assert.equal(a.transcript.length,2);assert.equal(b.transcript.length,1);
 assert.equal(a.engineSession.channel,"webcam");assert.equal(a.engineSession.situation,"Back to the first chat.");
 assert.equal(game.getClock().elapsedMinutes,6);
});
test("provider timeout does not commit a late result",async()=>{
 const game=gameFor(),c=make(()=>new Promise(resolve=>setTimeout(()=>resolve(reply()),50)),{timeoutMs:10});
 await assert.rejects(c.send(game,"Hi."),/timed out/);
 await new Promise(resolve=>setTimeout(resolve,70));
 assert.equal(game.getClock().elapsedMinutes,0);assert.equal(game.getPendingTurn().status,"retryable");assert.equal(game.getConversation(other.id).transcript.length,0);
});
test("blank and oversized messages do not start a pending turn or call provider",async()=>{
 const game=gameFor();let calls=0;const c=make(()=>{calls++;return reply();});
 await assert.rejects(c.send(game,"  "),/1–6000/);await assert.rejects(c.send(game,"x".repeat(6001)),/1–6000/);
 assert.equal(game.getPendingTurn(),null);assert.equal(calls,0);
});
