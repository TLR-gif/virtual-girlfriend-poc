const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const core=require('../core/game-state.appearance.v0.1.1.js');
const engine=require('../chat/chat-engine.catalog.v1.0.1.js');
const coordinator=require('../chat/chat-coordinator.catalog.v0.1.1.js');
const qa=require('../qa/natural-test-engine.v0.2.0.js');
const {create}=require('../integration/character-appearance.v0.1.0.mjs');
const data={catalog:require('../../tools/character-engine/catalogs.json'),scheduleRules:require('../../tools/character-engine/schedule-rules.json'),wardrobeData:require('../../tools/appearance-engine/wardrobe-data.json')};
const bridge=create(data);engine.configureCatalog(data.catalog);
function fixture(seed=17,mode='quick'){
 const p=bridge.randomProfile({seed,gender:'female',mode},'npc');
 const store=core.createGame({player:{id:'player',name:'Alex',age:35,gender:'male'},mode,startAt:'2026-12-31T23:55'});
 store.addCharacter(p);
 const scene=bridge.quick(p,'chat',seed);
 store.startScene({characterId:p.id,channel:'chat',situation:scene.description});
 bridge.initialize(store,scene);
 return {p,store,scene};
}
const reply=(changes=[])=>JSON.stringify({character_response:'Hello!',rapport_events:[],affinity_events:[],wardrobe_changes:changes});
test('Canonical profile, Quick selection, physical fields, schedule and valid wardrobe over 48 seeds',()=>{
 const distinct=new Set();
 for(let i=1;i<=48;i++){
  const {p,store,scene}=fixture(i);
  const a=store.getSnapshot();
  assert.ok(p.personality.discipline>=1&&p.personality.discipline<=5);
  assert.ok(p.schedule&&p.occupation&&p.general_outfit_style);
  assert.ok(p.preferences.interests.every(x=>typeof x.id==='string'&&Number.isInteger(x.secretiveness)));
  assert.ok(p.physical.faceShape);
  assert.ok(!('personality_traits' in p));
  assert.ok(bridge.eligibleScenes(p,'chat').some(x=>x.id===scene.id)||scene.provisional);
  assert.equal(bridge.quick(p,'chat',i,scene.id).id,scene.id);
  assert.equal(a.wardrobe[p.id].schema,'vg-wardrobe-1');
  assert.equal(a.visualState[p.id].appearanceState.current.wardrobe,undefined);
  assert.equal(bridge.wardrobe.issues(bridge.wardrobe.read(a.wardrobe[p.id])).filter(x=>x.severity==='error').length,0);
  assert.equal(core.restoreGame(store.serialize()).serialize(),store.serialize());
  distinct.add(scene.id);
 }
 assert.ok(distinct.size>10,'scene variety');
});
test('Normal chat consumes canonical identity, wardrobe and Discipline; commits clothing and dialogue together',async()=>{
 const {p,store}=fixture();
 const actor=p.id,before=store.getSnapshot(),item=before.wardrobe[actor].items.find(i=>i.status==='worn'&&i.category==='footwear')||before.wardrobe[actor].items.find(i=>i.status==='worn');
 assert.ok(item);
 let n=0;const chat=coordinator.create({engineApi:engine,appearanceContext:(snap,a)=>bridge.appearanceFor(snap,a).ai,stageWardrobe:bridge.stageChatWardrobe,generateText:({instruction})=>{n++;assert.match(instruction,/actual_appearance/);assert.match(instruction,/discipline/);return reply([{action:'remove',id:item.id,placement:'chair'}]);}});
 await chat.send(store,'Hello');
 const snap=store.getSnapshot();
 assert.equal(n,1);assert.equal(snap.wardrobe[actor].items.find(i=>i.id===item.id).status,'removed');
 assert.equal(snap.conversations[actor].transcript[0].wardrobeEvents[0].id,item.id);
 assert.equal(bridge.appearanceFor(snap,actor).ai.clothing.some(x=>x.id===item.id),false);
 assert.equal(core.restoreGame(store.serialize()).serialize(),store.serialize());
});
test('Unknown normal-chat item: state preserved, conversation continues, private taxonomy gap',async()=>{
 const {p,store}=fixture();const before=store.getSnapshot().wardrobe[p.id];
 const chat=coordinator.create({engineApi:engine,appearanceContext:(snap,a)=>bridge.appearanceFor(snap,a).ai,stageWardrobe:bridge.stageChatWardrobe,generateText:()=>reply([{action:'add',type:'not_in_catalog'}])});
 await chat.send(store,'Hello');
 const snap=store.getSnapshot();assert.deepEqual(snap.wardrobe[p.id],before);assert.equal(snap.conversations[p.id].transcript.length,1);assert.ok(bridge.gapReport(snap).entries.some(e=>e.requested==='not_in_catalog'));
});
test('Detached QA changes canonical items, retains live state, validates rollback',async()=>{
 const {p,store}=fixture();const before=store.serialize(),id=store.getSnapshot().wardrobe[p.id].items.find(i=>i.status==='worn').id;
 let actions=[{type:'garment',actor:'character',operation:'remove',id,placement:'chair'},{type:'garment',actor:'character',operation:'wear',id},{type:'garment',actor:'character',operation:'condition',id,condition:'wet'}];
 const test=qa.create({core,store,bridge,generateText:()=>JSON.stringify({reply:'Done.',actions})});
 await test.send('Take off the garment, put it back on and mark it wet.');
 assert.equal(test.store.getSnapshot().wardrobe[p.id].items.find(i=>i.id===id).condition,'wet');
 assert.equal(store.serialize(),before);
 const checkpoint=test.store.serialize();actions=[{type:'garment',actor:'character',operation:'remove',id},{type:'garment',actor:'character',operation:'wear',id:'missing'}];
 await assert.rejects(test.send('Attempt invalid batch'));assert.equal(test.store.serialize(),checkpoint);
 actions=[{type:'garment',actor:'character',operation:'add',garmentType:'invalid_type'}];
 const gap=await test.send('Try missing catalog item');assert.equal(gap.events[0].type,'garment_gap');
 assert.deepEqual(test.store.getSnapshot().wardrobe[p.id],JSON.parse(checkpoint).wardrobe[p.id]);
});
test('Unknown context / interpreter failure keeps last wardrobe and does not change identity',async()=>{
 const {p,store}=fixture();const before=store.getSnapshot();
 await bridge.classify(store,'Discuss a future trip to a cold place',async()=>{throw Error('offline');});
 const after=store.getSnapshot();
 assert.deepEqual(after.characters[p.id],before.characters[p.id]);
 assert.deepEqual(after.wardrobe[p.id],before.wardrobe[p.id]);
});
test('Normal chat retry preserves the prior actual appearance and dice',async()=>{
 const {p,store}=fixture();let calls=0;const inputs=[];
 const chat=coordinator.create({engineApi:engine,appearanceContext:(snap,a)=>bridge.appearanceFor(snap,a).ai,stageWardrobe:bridge.stageChatWardrobe,maxAttempts:1,generateText:({instruction})=>{calls++;inputs.push(JSON.parse(instruction.split('INPUT:\n').at(-1)));if(calls===1)throw Error('Offline');return reply();}});
 await assert.rejects(chat.send(store,'Hello'));assert.equal(store.getClock().elapsedMinutes,0);
 await chat.retry(store);assert.equal(calls,2);assert.deepEqual(inputs[0],inputs[1]);assert.equal(store.getClock().elapsedMinutes,2);
});
