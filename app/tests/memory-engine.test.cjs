const test=require("node:test");
const assert=require("node:assert/strict");
const core=require("../core/game-state.js");
const engine=require("../chat/chat-engine.js");
const coordinator=require("../chat/chat-coordinator.js");
const player={id:"p",name:"Alex",age:35,gender:"male"};
const npc={id:"a",name:"Jamie",age:30,gender:"female",relationship_id:"strangers",acquaintance_duration_id:"just_met"};
function setup(){
 const g=core.createGame({player,mode:"story",startAt:"2026-12-31T23:55"});
 g.addCharacter(npc);g.addCharacter({...npc,id:"b",name:"Robin"});
 g.startScene({characterId:"a",channel:"chat",situation:"Online"});
 return g;
}
const ev=(kind,topic,evidence,extra={})=>({kind,topic,evidence,speaker:"player",...extra});
const out=events=>JSON.stringify({character_response:"I see.",rapport_events:[],affinity_events:[],memory_events:events});
const make=generateText=>coordinator.create({engineApi:engine,generateText,rng:()=>.42,maxAttempts:1});
const parse=instruction=>JSON.parse(instruction.split("INPUT:\n").at(-1));
test("same AI response extracts witnessed facts; isolated across contacts, continuous across channels and save",async()=>{
 let g=setup(),calls=0,inputs=[];
 const c=make(({instruction})=>{calls++;inputs.push(parse(instruction));
  return out(calls===1?[ev("fact","job","I am a photographer"),ev("fact","fake","invented"),ev("assumption","mood","I am a photographer",{content:"May enjoy creative work"})]:[]);
 });
 await c.send(g,"I am a photographer");
 assert.equal(g.getMemories("a").length,2);assert.equal(g.getMemories("a")[0].source.turnId,1);
 assert.equal(g.getMemories("a")[1].certainty,50);
 g=core.restoreGame(g.serialize());
 g.startScene({characterId:"b",channel:"chat",situation:"Other chat"});
 await c.send(g,"Hello");
 assert.deepEqual(inputs[1].memory_context.facts,[]);assert.deepEqual(inputs[1].memory_context.summaries,[]);
 g.startScene({characterId:"a",channel:"in_person",situation:"At cafe"});
 await c.send(g,"My job");
 assert.equal(inputs[2].memory_context.facts[0].content,"I am a photographer");
 assert.equal(inputs[2].memory_context.assumptions.length,1);
 assert.equal(inputs[2].memory_context.summaries[0].channel,"chat");
 assert.equal(g.getConversation("a").transcript.length,2);assert.equal(calls,3);
});
test("contradictions, explicit corrections and unchanged original transcript",async()=>{
 const g=setup();let n=0;
 const events=[ev("fact","job","I work as a photographer"),ev("fact","job","I work as a teacher"),ev("fact","job","Actually I work as a lawyer",{correction:true})];
 const c=make(()=>out([events[n++]]));
 for(const e of events)await c.send(g,e.evidence);
 assert.deepEqual(g.getMemories("a").map(r=>r.status),["superseded","superseded","current"]);
 assert.equal(g.getMemoryContext("a","job").facts[0].content,events[2].evidence);
 assert.equal(g.getConversation("a").transcript.length,3);
});
test("conflicting reports remain disputed; secrets not automatically retrieved",async()=>{
 const g=setup(),queue=[ev("fact","city","I live in Rome"),ev("fact","city","I live in Paris"),ev("secret","private","secret code red",{private:true})];
 const c=make(()=>out([queue.shift()]));
 await c.send(g,"I live in Rome");await c.send(g,"I live in Paris");await c.send(g,"secret code red");
 assert.deepEqual(g.getMemories("a").map(r=>r.status),["disputed","disputed","current"]);
 g.startScene({characterId:"a",channel:"in_person",situation:"At cafe"});
 const context=g.getMemoryContext("a","secret code");
 assert.ok(!JSON.stringify(context).includes("secret code red"));
 assert.ok(g.getMemories("a").some(r=>r.private));
 assert.deepEqual(g.getMemories("b"),[]);
});
test("event interface honors ownership, frequency, no deletion and bounded retrieval",()=>{
 const g=setup();const input={kind:"experience",topic:"walk",content:"Walk in park",importance:5};
 g.recordMemory("a",input,{eventId:"walk1"});g.recordMemory("a",input,{eventId:"walk2"});
 g.recordMemory("a",input,{eventId:"walk2"});
 assert.equal(g.getMemories("a")[0].frequency,2);
 for(let i=0;i<30;i++)g.recordMemory("a",{kind:"fact",topic:"topic"+i,content:"Value "+i},{eventId:"event"+i});
 g.advanceClock(1440*365);assert.equal(g.getMemories("a").length,31);
 const c=g.getMemoryContext("a","walk");
 assert.ok(c.facts.length+c.experiences.length+c.assumptions.length<=8);
 assert.ok(c.experiences.some(r=>r.topic==="walk"));assert.throws(()=>g.recordMemory("unknown",input,{eventId:"e"}));
 assert.equal(core.restoreGame(g.serialize()).getMemories("a").length,31);
});
test("failed/retried turns preserve memory context and commit once, not on failure",async()=>{
 let g=setup(),working=true,prompts=[];
 const c=make(({instruction})=>{prompts.push(parse(instruction));if(!working)throw Error("offline");return out([ev("fact","hobby","I play chess")]);});
 await c.send(g,"I play chess");working=false;
 await assert.rejects(c.send(g,"again I play chess"),/offline/);
 assert.equal(g.getMemories("a")[0].frequency,1);
 g=core.restoreGame(g.serialize());working=true;await c.retry(g);
 assert.deepEqual(prompts[1].memory_context,prompts[2].memory_context);
 assert.equal(g.getMemories("a")[0].frequency,2);
});
test("tampered turn evidence rejected on restore",async()=>{
 const g=setup();await make(()=>out([ev("fact","job","I teach")])).send(g,"I teach");
 const bad=g.getSnapshot();bad.memories.a.records[0].source.evidence="not said";
 assert.throws(()=>core.restoreGame(bad),/evidence/);
});
test("existing relationship milestones are projected without duplication",async()=>{
 const g=setup();const c=make(()=>JSON.stringify({character_response:"Yes, let's be partners.",rapport_events:[],affinity_events:[],relationship_event:{kind:"start_relationship",player_evidence:"Let's be partners.",character_evidence:"Yes, let's be partners.",reason:"Mutual agreement"},memory_events:[]}));
 await c.send(g,"Let's be partners.");
 assert.equal(g.getSnapshot().memories.a.relationshipEvents.length,1);
 assert.equal(g.getMemories("a").length,1);
 assert.match(g.getMemoryContext("a","relationship").experiences[0].content,/romantic partners/);
 assert.equal(g.getMemoryContext("b","relationship").experiences.length,0);
});
test("existing appointment memory is retrieved only by its participant and survives restore",()=>{
 const g=setup();
 const terms={start:100,end:160,location:{cityId:"city",placeId:"place",label:"Central cafe"},travel:{p:{before:0,after:0},a:{before:0,after:0}}};
 const calendar={version:1,appointments:{meeting:{id:"meeting",participants:["p","a"],status:"confirmed",terms,accepted:["p","a"],arrivals:{},history:[]}},
 events:{confirmed:{event:{id:"confirmed"},at:0,effects:[{type:"appointment_confirmed",appointmentId:"meeting"}]}}};
 g.commitCalendar(calendar,g.getSnapshot().revision,"confirmed");
 assert.equal(g.getSnapshot().memories.a.appointmentEvents.length,1);
 assert.match(g.getMemoryContext("a","appointment").experiences[0].content,/Central cafe/);
 assert.equal(g.getMemoryContext("b","appointment").experiences.length,0);
 assert.equal(core.restoreGame(g.serialize()).getMemories("a").length,1);
});
