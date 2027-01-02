import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {generate} from '../character-engine/generator.mjs';
import {createState} from '../character-engine/state.mjs';
import {createSceneState,applyEvent} from './engine.mjs';
import {timeline,toTime,formatTime} from './routine.mjs';
const catalog=JSON.parse(readFileSync(new URL('../character-engine/catalogs.json',import.meta.url)));
const rules=JSON.parse(readFileSync(new URL('../character-engine/schedule-rules.json',import.meta.url)));
const date='2027-01-04',start=toTime(date),end=start+86399;
const make=id=>generate(catalog,{seed:id,mode:'story',scheduleRules:rules}).character;
let count=0;
function test(name,fn){fn();count++;console.log('PASS '+name)}
function setup({mode='story',mapsReady=true,at=start}={}){
 let state=createSceneState(at,mode),env={characters:{a:make(12),b:make(63)},runtimes:{a:createState(12),b:createState(63)},scheduleRules:rules,mapsReady},seq=0;
 return {env,get state(){return state},event(type,at,extra={}){
  const e={id:'event-'+(++seq),type,at,...extra};
  const r=applyEvent(state,e,env);state=r.state;env.runtimes=r.runtimes;return r.result;
 }};
}
const ctx=(activityId,key,room=null)=>({activityId,label:activityId,location:{key,kind:'venue',room}});
test('24-hour contiguous deterministic timeline; seeded cache survives serialization',()=>{
 for(let seed=1;seed<=30;seed++){
  const c=make(seed),r=createState(seed),slots=timeline(c,r,rules,'a',start,end);
  assert(slots[0].start<=start);assert(slots.at(-1).end>end);
  for(let i=1;i<slots.length;i++)assert.equal(slots[i-1].end,slots[i].start);
  assert.deepEqual(timeline(c,JSON.parse(JSON.stringify(r)),rules,'a',start,end),slots);
 }
});
test('resume within same routine slot',()=>{
 const h=setup(),slots=timeline(h.env.characters.a,h.env.runtimes.a,rules,'a',start,end);
 const slot=slots.find(x=>x.kind==='free'&&x.end-x.start>=600&&x.start>=start);
 const t=slot.start+10;const first=h.event('open',t,{characterId:'a'});h.event('suspend',t+5);
 const r=h.event('open',t+30,{characterId:'a'});
 assert.equal(r.action,'resume');assert.equal(r.sceneId,first.sceneId);assert.equal(r.appearance,'none');
});
test('multi-hour absence with intervening activities',()=>{
 const h=setup(),slots=timeline(h.env.characters.a,h.env.runtimes.a,rules,'a',start,end);
 const t=Math.max(start,slots[0].start),later=slots.at(-1).start+1;
 const first=h.event('open',t,{characterId:'a'});h.event('suspend',t+1);
 const r=h.event('open',later,{characterId:'a'});assert.equal(r.action,'replace');assert.notEqual(r.sceneId,first.sceneId);assert(r.intermediate.length>1);assert.equal(h.state.scenes[0].status,'closed');
});
test('return to same home after distinct intervening activity creates scene',()=>{
 const h=setup(),slots=timeline(h.env.characters.a,h.env.runtimes.a,rules,'a',start,end);
 let pair;
 for(let i=0;i<slots.length;i++)for(let j=i+2;j<slots.length;j++)if(slots[i].location.key===slots[j].location.key&&slots[i].activityId===slots[j].activityId&&slots.slice(i+1,j).some(x=>x.activityId!==slots[i].activityId||x.location.key!==slots[i].location.key))pair=[slots[i],slots[j]];
 assert(pair);const [a,b]=pair,t=Math.max(a.start,start);h.event('open',t,{characterId:'a'});h.event('suspend',t+1);assert.equal(h.event('open',b.start+1,{characterId:'a'}).action,'replace');
});
test('webcam does not create scene, chat switch suspends',()=>{
 const h=setup();const r=h.event('open',start,{characterId:'a'});assert.equal(h.event('open',start+1,{characterId:'a',channel:'webcam'}).sceneId,r.sceneId);
 h.event('open',start+2,{characterId:'b'});assert.equal(h.state.scenes[0].status,'suspended');
});
test('multi-scene encounter, same context, confirmed change, finish',()=>{
 const h=setup();h.event('open',start,{characterId:'a',channel:'in_person',context:ctx('coffee','cafe')});
 const encounter=h.state.scenes[0].encounterId;
 assert.equal(h.event('proposal',start+1).action,'unchanged');
 assert.equal(h.event('transition',start+2,{confirmed:true,reason:'location',context:ctx('coffee','cafe','table2')}).action,'continue');
 assert.equal(h.event('transition',start+3,{confirmed:true,reason:'activity',context:ctx('film','cinema')}).action,'replace');
 assert.equal(h.state.scenes.at(-1).encounterId,encounter);
 assert.throws(()=>h.event('open',start+4,{characterId:'b'}),/Finish/);
 assert.equal(h.event('finish',start+5).action,'close');assert.equal(h.state.encounters[0].status,'closed');
});
test('maps optional for chat but mandatory for in person; attach IDs without changing logical key',()=>{
 const h=setup({mapsReady:false});h.event('open',start,{characterId:'a'});assert.throws(()=>h.event('open',start+1,{characterId:'a',channel:'in_person'}),/map/);
 h.env.mapsReady=true;h.env.resolveLocation=()=>({cityId:'city-1',placeId:'venue-1'});
 h.event('open',start+2,{characterId:'a',channel:'in_person',context:ctx('coffee','cafe')});
 assert.equal(h.state.scenes.at(-1).context.location.placeId,'venue-1');assert.equal(h.state.scenes.at(-1).context.location.key,'cafe');
});
test('quick one character; backwards time and unconfirmed transition rejected',()=>{
 const h=setup({mode:'quick'});h.event('open',start,{characterId:'a'});
 assert.throws(()=>h.event('open',start+1,{characterId:'b'}),/Quick/);
 assert.throws(()=>h.event('proposal',start-1),/time reversal/);
 assert.throws(()=>h.event('transition',start+1,{reason:'activity',context:ctx('movie','cinema')}),/confirmed/);
});
test('idempotence and atomic errors',()=>{
 const h=setup(),e={id:'fixed',type:'open',characterId:'a',at:start};
 const r=applyEvent(h.state,e,h.env),again=applyEvent(r.state,e,{...h.env,runtimes:r.runtimes});
 assert.deepEqual(again.state,r.state);assert.deepEqual(again.result,r.result);
 assert.throws(()=>applyEvent(r.state,{...e,at:start+1},h.env),/already used/);
 assert.equal(h.state.scenes.length,0);assert.equal(formatTime(start),'2027-01-04 00:00:00');
});
console.log(count+' test groups passed');
