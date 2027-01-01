import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {generate} from '../character-engine/generator.mjs';
import {categories,normalizeContext,selectQuickSituation,interpreterRequest} from './context.mjs';
import {createAppearanceState,generateAppearance} from './appearance.mjs';
import {createGapLog,recordGap,exportGapLog,readGapLog,persistGapLog} from './gaps.mjs';
import core from './wardrobe-core.mjs';
import {resolveStoryContext,resolveStoryAppearance} from './story.mjs';
const catalog=JSON.parse(fs.readFileSync(new URL('../character-engine/catalogs.json',import.meta.url))),data=JSON.parse(fs.readFileSync(new URL('./wardrobe-data.json',import.meta.url)));
const engine=core.create(data.catalog,data.rules);
let cases=0,quick={exact:0,equivalent:0,not_cataloged:0,unavailable:0};
for(let seed=0;seed<1500;seed++){
 const c=generate(catalog,{seed,mode:'quick',interaction:['Chat','In Person','any'][seed%3]}).character;
 const cOtherChannel=generate(catalog,{seed,mode:'quick',interaction:'Chat'}).character;
 assert.deepEqual(c,cOtherChannel);assert(!c.initial_situation&&!c.situation_wardrobe);
 const q=selectQuickSituation(catalog,c,{seed,interaction:['Chat','In Person','any'][seed%3]});if(q.unavailable)quick.unavailable++;
 const r=generateAppearance(catalog,data,c,createAppearanceState(),{event_id:'quick',seed,context:q.context});
 quick[r.appearance.selection.resolution]++;engine.read(r.appearance.wardrobe);assert.deepEqual(r.appearance.identity.physical,c.physical);assert(r.appearance.ai.clothing.length);cases++;
}
for(const category of Object.keys(categories))for(let seed=0;seed<50;seed++){
 const character=generate(catalog,{seed,mode:'story',gender:seed%2?'female':'male'}).character,original=JSON.stringify(character);
 const ctx={category,channel:'in_person'},opt={event_id:'a',seed,context:ctx};
 const r=generateAppearance(catalog,data,character,createAppearanceState(),opt),rr=generateAppearance(catalog,data,character,createAppearanceState(),opt);
 assert.deepEqual(r,rr);assert.equal(JSON.stringify(character),original);assert.equal(r.appearance.wardrobe.initialized,true);assert(r.appearance.wardrobe.items.length&&r.appearance.wardrobe.items.length<=10);
 assert.deepEqual(engine.wornDescription(r.appearance.wardrobe),r.appearance.ai.clothing);
 const same=generateAppearance(catalog,data,character,r.state,{...opt,event_id:'b'});
 assert.deepEqual(same.appearance.wardrobe,r.appearance.wardrobe);
 const replay=generateAppearance(catalog,data,character,same.state,{...opt,event_id:'b'});assert(replay.replayed);assert.deepEqual(replay.state,same.state);
 const topic=generateAppearance(catalog,data,character,same.state,{...opt,event_id:'c',context:{category:'unrecognized_topic',channel:'chat'}});
 assert.deepEqual(topic.appearance.wardrobe,same.appearance.wardrobe);
 const cold=generateAppearance(catalog,data,character,topic.state,{...opt,event_id:'d',context:{category:'casual',environment:'outdoor',temperature:'extreme_cold',channel:'in_person'}});
 assert.equal(cold.appearance.context.category,'extreme_weather');assert(cold.appearance.wardrobe.items.some(i=>i.type==='coat'&&i.status==='worn'));
 assert(cold.state.gaps.entries.some(e=>e.requested==='extreme_weather_equipment'));assert(cold.appearance.selection.provisional);
 const item=cold.appearance.wardrobe.items.find(i=>i.status==='worn');
 const changed=generateAppearance(catalog,data,character,cold.state,{...opt,event_id:'e',event_type:'appearance_change',context:{},wardrobe_changes:[{action:'condition',id:item.id,condition:'wet'}]});
 assert.equal(changed.appearance.wardrobe.items.find(i=>i.id===item.id).condition,'wet');
 const groom=generateAppearance(catalog,data,character,changed.state,{...opt,event_id:'f',event_type:'appearance_change',change:'grooming',context:{}});
 assert.deepEqual(groom.appearance.wardrobe,changed.appearance.wardrobe);
 const unknown=generateAppearance(catalog,data,character,createAppearanceState(),{...opt,context:{category:'alien_environment'}});
 assert.equal(unknown.appearance.selection.resolution,'not_cataloged');assert(unknown.state.gaps.entries.length);
 const bad=generateAppearance(catalog,data,character,groom.state,{...opt,event_id:'g',event_type:'appearance_change',context:{},wardrobe_changes:[{action:'add',item:{id:'alien',type:'unknown_garment'}}]});
 assert.deepEqual(bad.appearance.wardrobe,groom.appearance.wardrobe);assert(bad.state.gaps.entries.some(x=>x.kind==='garment'));
 assert.equal(JSON.stringify(character),original);
 cases++;
}
const log=createGapLog(),gap={kind:'context',requested:'polar_expedition',category:'extreme_weather',fallback:'winter',missing:'logical'};
recordGap(log,gap,'one');recordGap(log,gap,'one');recordGap(log,gap,'two');assert.equal(exportGapLog(log).entries[0].count,2);
let stored='';const storage={setItem:(k,v)=>stored=v,getItem:()=>stored};assert(persistGapLog(log,storage));assert.deepEqual(readGapLog(storage),log);
assert.equal(normalizeContext({category:'formal',environment:'outdoor',temperature:'extreme_cold'}).category,'extreme_weather');assert(interpreterRequest('Travel to a new place').schema.category.includes('winter'));
const character=generate(catalog,{seed:1}).character,generated=generateAppearance(catalog,data,character,createAppearanceState(),{event_id:'import',context:{category:'winter'}});
// Exercise the actual validated Wardrobe Lab import script, not a mock.
const html=fs.readFileSync(new URL('../wardrobe-lab/index.html',import.meta.url),'utf8');
const scripts=[...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m=>m[1]);
const script=scripts.find(x=>x.includes('root.VGWardrobeLabImport=api'));
assert(script);const sandbox={};vm.runInNewContext(script,sandbox);
for(const value of [{character,current_appearance:generated.appearance},generated.appearance,{character,appearance_state:generated.state}]){
 const results=sandbox.VGWardrobeLabImport.candidates(value);assert.equal(results.length,1);
 const result=sandbox.VGWardrobeLabImport.prepare(results[0],engine,data.catalog);
 assert.equal(JSON.stringify(result.profile.physical),JSON.stringify(character.physical));
 assert.equal(JSON.stringify(result.state),JSON.stringify(generated.appearance.wardrobe));
}
const parsed=await resolveStoryContext({response:'{"category":"outdoor","environment":"outdoor","source":"quick","scene_id":"injected","temperature":"cold"}'});assert.equal(parsed.context.source,'story');assert.equal(parsed.context.scene_id,undefined);
let invoked=0;const resolved=await resolveStoryAppearance(catalog,data,character,generated.state,{event_id:'provider',seed:1},{invoke:async()=>{invoked++;throw Error('Provider failed')}});assert.equal(invoked,1);assert.deepEqual(resolved.appearance.wardrobe,generated.appearance.wardrobe);assert(resolved.state.gaps.entries.some(x=>x.requested==='interpreter_unavailable'));
await resolveStoryAppearance(catalog,data,character,resolved.state,{event_id:'provider',seed:1},{invoke:async()=>{invoked++;return {category:'casual'}}});assert.equal(invoked,1);
const timeout=await resolveStoryContext({invoke:()=>new Promise(()=>{}),timeoutMs:50});assert.equal(timeout.source,'fallback');
console.log(JSON.stringify({cases,quick,continuity:'pass',idempotence:'pass',fallback:'pass',gapLog:'pass',wardrobeImport:'pass',interpreterTimeout:'pass',errors:0},null,2));
