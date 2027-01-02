/* Integration boundary: shared Character/Appearance/Wardrobe engines, not another catalog. */
import {generate} from '../../tools/character-engine/generator.mjs';
import {generateSchedule} from '../../tools/character-engine/schedule.mjs';
import {dice,hashSeed} from '../../tools/character-engine/dice.mjs';
import {selectQuickSituation} from '../../tools/appearance-engine/context.mjs';
import {createAppearanceState,generateAppearance} from '../../tools/appearance-engine/appearance.mjs';
import {resolveStoryAppearance} from '../../tools/appearance-engine/story.mjs';
import {createGapLog,recordGap,exportGapLog} from '../../tools/appearance-engine/gaps.mjs';
import wardrobeApi from '../../tools/appearance-engine/wardrobe-core.mjs';

export const VERSION='0.1.0';
export const SOURCE_COMMIT='1c5f9f639d2339a9f985c00d2c7283eef2d1cec5';
const clone=x=>JSON.parse(JSON.stringify(x));
const readJSON=async url=>{const r=await fetch(url);if(!r.ok)throw Error('HTTP '+r.status+' — '+url);return r.json();};
const check=(v,msg)=>{if(!v)throw Error(msg);};
const groupNames=['interests','loves','hates','kinks'];
const channelFor=type=>type==='in_person_only'?'inperson':'chat';
const selectionChannel=type=>type==='inperson'?'In Person':type==='chat'?'Chat':'any';
const seedOf=p=>Number.isInteger(p.generation_seed)?p.generation_seed:hashSeed(p.id,p.name,p.age);
export async function load(){
 const base=new URL('../../tools/',import.meta.url);
 const [catalog,scheduleRules,wardrobeData]=await Promise.all(['character-engine/catalogs.json','character-engine/schedule-rules.json','appearance-engine/wardrobe-data.json'].map(p=>readJSON(new URL(p,base))));
 return create({catalog,scheduleRules,wardrobeData});
}
export function create({catalog,scheduleRules,wardrobeData}){
 const k=catalog.character,game=catalog.game;
 const ward=wardrobeApi.create(wardrobeData.catalog,wardrobeData.rules);
 const gaps=createGapLog();
 let eventCount=0;
 const uid=(prefix,id)=>prefix+'-'+hashSeed(id,++eventCount).toString(16);
 const styles=gender=>game.general_style_outfits.map(s=>({...s,outfit:game.outfits.find(o=>o.id===s.outfit_id)})).filter(s=>s.outfit&&['U',gender==='female'?'F':'M'].includes(s.outfit.gender));
 const durations=(relationshipId,age=120)=>k.acquaintance_duration_options.filter(d=>k.metadata.coverage_policy.valid_relationship_duration_options[relationshipId]?.includes(d.id)&&d.minutes<=age*525600);
 const relationship=(relationshipId,durationId,age=120)=>{const r=game.relationships.find(x=>x.id===relationshipId),d=durations(relationshipId,age).find(x=>x.id===durationId);check(r&&d,'Invalid relationship/known-for combination.');return {relationship:clone(r),known_for:clone(d)};};
 function randomProfile(options,id,profileType='character'){
  const r=generate(catalog,{...options,scheduleRules:profileType==='character'?scheduleRules:null});
  return {...clone(r.character),id,profile_type:profileType,generation_seed:r.seed,permanent_seed:r.seed%999999999+1,creation_origin:'character-engine-1.2.0',creation_log:clone(r.creation_log)};
 }
 function finalize(profile){
  const p=clone(profile);
  if(p.profile_type==='character'){
   Object.assign(p,relationship(p.relationship?.id,p.known_for?.id,p.age));
   check(game.relationships.some(x=>x.id===p.relationship.id),'Invalid relationship');
   check(catalog.occupations.includes(p.occupation),'Select a valid occupation.');
   const style=styles(p.gender).find(s=>s.outfit_id===p.general_outfit_style?.outfit_id);check(style,'Select a general clothing style.');p.general_outfit_style=clone(style);
   p.personality_labels=Object.fromEntries(k.personality_traits.filter(t=>Number.isInteger(p.personality?.[t.id])).map(t=>[t.id,t.levels.find(l=>l.value===p.personality[t.id])?.label??'Unknown']));
   // The schedule engine owns precisely the same seeded baseline from the final identity.
   p.generation_seed=seedOf(p);p.schedule=generateSchedule(p,scheduleRules,p.generation_seed);
  }
  for(const field of Object.keys(p.physical||{})){if(!catalog.physical[field]?.includes(p.physical[field])||field==='facialHair'&&p.gender!=='male'||field==='breastSize'&&p.gender!=='female')delete p.physical[field];}
  return p;
 }
 function eligibleScenes(p,type='random'){
  return game.situations.filter(s=>(type==='random'||channelFor(s.interaction_type)===type)&&(!p||s.compatible_relationships.some(r=>r.relationship===p.relationship?.id&&r.nsfw_score!=null&&p.known_for?.minutes>=(r.min_acquaintance_minutes??0)&&p.known_for?.minutes<=(r.max_acquaintance_minutes??Infinity)))).map(s=>({id:s.id,label:s.situation,type:channelFor(s.interaction_type),description:s.situation}));
 }
 function quick(p,type='random',seed=seedOf(p),situationId=null){
  const result=selectQuickSituation(catalog,p,{seed,interaction:selectionChannel(type),situationId});
  if(!result.scene){
   recordGap(gaps,{kind:'scene',requested:'quick_no_compatible_scene',category:'casual',fallback:'generic',missing:'logical'},uid('gap',p.id));
   return {id:'provisional',label:'Generic interaction',type:type==='inperson'?'inperson':type==='chat'?'chat':result.context.channel==='in_person'?'inperson':'chat',description:'Two adults meet or communicate in a general setting.',context:result.context,provisional:true};
  }
  return {id:result.scene.id,label:result.scene.description,type:channelFor(result.scene.interaction_type),description:result.scene.description,context:result.context,role:result.scene.role,relationship_role:result.scene.relationship_role,creation_log:result.log};
 }
 function priorState(snap,actor){
  const prior=snap.sceneRuntime?.appearance?.[actor]??snap.visualState[actor]?.appearanceState;
  if(!prior)return createAppearanceState();
  const state=clone(prior);
  // Wardrobe is authoritative in Game State. The metadata has no second copy.
  if(state.current){state.current.wardrobe=ward.read(snap.wardrobe[actor]);state.current.ai.clothing=ward.wornDescription(state.current.wardrobe);}
  return state;
 }
 function commit(store,actor,result){
  const meta=clone(result.state);
  delete meta.current.wardrobe;delete meta.current.ai.clothing;
  const visual=clone(store.getSnapshot().visualState[actor]||{});
  visual.posture=result.appearance.context.posture;visual.expression=result.appearance.context.expression;visual.gaze=result.appearance.context.gaze;
  store.setAppearance(actor,result.appearance.wardrobe,visual,store.getSceneToken(),meta);
  return result.appearance;
 }
 function metersFor(snap,id){
  const s=snap.conversations[id]?.engineSession?.relationship_state;
  return s?{rapport:s.rapport,sexual_attraction:s.sexual_attraction,romantic_interest:s.romantic_interest}:{};
 }
 function initialize(store,situation,opts={}){
  const s=store.getSnapshot(),actor=s.scene.participants[1],p=s.characters[actor],prior=priorState(s,actor);
  const channel=s.scene.channel==='in_person'?'in_person':'chat';
  const context=situation.context??{source:'story',category:'interpreter_unavailable',alternative_category:prior.current?.context?.category??'casual',channel};
  const ev={event_id:uid('scene',s.scene.id),seed:seedOf(p),context:{...context,channel},meters:metersFor(s,actor),preserve_wardrobe:!!prior.current&&!situation.context};
  const result=opts.preserveExisting&&prior.current?null:generateAppearance(catalog,wardrobeData,p,prior,ev);
  const appearance=opts.preserveExisting&&prior.current?{...prior.current,wardrobe:ward.read(s.wardrobe[actor])}:commit(store,actor,result);
  // Player appearance is a neutral QA/game representation; no personality/progression draw for the player.
  if(!s.wardrobe[s.player.id]?.initialized){
   const initial=ward.generateDetailed({situation:'casual',gender:s.player.gender,rng:dice(hashSeed(s.player.id,'player-wardrobe')).random});
   store.setAppearance(s.player.id,ward.initialize({},initial.items),{},store.getSceneToken());
  }
  return appearance;
 }
 async function classify(store,narrative,provider){
  const s=store.getSnapshot(),actor=s.scene.participants[1],p=s.characters[actor],prior=priorState(s,actor),token=store.getSceneToken();
  const r=await resolveStoryAppearance(catalog,wardrobeData,p,prior,{event_id:uid('context',s.scene.id),seed:seedOf(p),meters:metersFor(s,actor)},
  {narrative,timeoutMs:2500,invoke:typeof provider==='function'?async req=>{const res=await provider({instruction:req.instructions+'\nSCHEMA: '+JSON.stringify(req.schema)+'\nCURRENT ACTUAL SITUATION: '+JSON.stringify(req.narrative)});return typeof res==='string'?res:res?.generatedText??res?.text;}:undefined});
  const now=store.getSceneToken();
  if(now.sceneId!==token.sceneId||now.sceneRevision!==token.sceneRevision)return null;
  return commit(store,actor,r);
 }
 function stagedWardrobe(snap,actor,changes){
  const before=ward.read(snap.wardrobe[actor]);
  const next=ward.apply(before,changes,{location:snap.scene?.location});
  const visual=clone(snap.visualState[actor]||{});
  const metadata=clone(snap.sceneRuntime?.appearance?.[actor]??visual.appearanceState??{});
  delete visual.appearanceState;
  if(metadata.current){
   const a=metadata;a.revision++;a.current.revision=a.revision;
   a.current.generation_log=[{rule:'explicit garment changes',count:changes.length}];
  }
  return {actor,wardrobe:next,visual,...(metadata.current?{metadata}:{})};
 }
 function wardrobeChanges(store,actor,changes){
  let update;
  try{update=stagedWardrobe(store.getSnapshot(),actor,changes);}
  catch(e){recordGap(gaps,{kind:'garment_change',requested:'invalid_change_batch',category:'unknown',fallback:'unchanged',missing:'logical'},uid('gap',actor));throw e;}
  store.setAppearance(actor,update.wardrobe,update.visual,store.getSceneToken(),update.metadata);return update.wardrobe;
 }
 // Real chat: only structured, already performed ordinary clothing changes, from the character's own response.
 // Reject a batch silently to developer diagnostics instead of inventing or interrupting the conversation.
 function stageChatWardrobe(snap,actor,raw){
  if(raw==null||Array.isArray(raw)&&raw.length===0)return null;
  try{
   check(Array.isArray(raw)&&raw.length<=12,'Invalid garment change list.');
   const before=ward.read(snap.wardrobe[actor]);
   const allowed=['add','wear','remove','configure','condition','move'];
   const text=(x,max=120)=>typeof x==='string'&&x.trim()&&x.length<=max;
   const changes=raw.map((r,i)=>{
    check(r&&typeof r==='object'&&allowed.includes(r.action)&&Object.keys(r).every(k=>['action','id','type','color','configuration','condition','placement'].includes(k)),'Unsupported garment change.');
    if(r.action==='add'){
     check(text(r.type,80),'Missing garment type.');
     const type=ward.resolve(r.type);
     if(!type){recordUnknownGarment(r.type);throw Error('Missing catalog garment.');}
     check(r.color===undefined||text(r.color,80),'Invalid garment color.');
     return {action:'add',item:{id:'chat-item-'+(before.revision+1)+'-'+(i+1),type,status:'worn',...(r.color?{color:r.color.trim()}:{})}};
    }
    check(text(r.id,80)&&before.items.some(item=>item.id===r.id),'Unknown garment ID.');
    const a={action:r.action,id:r.id};
    for(const k of ['configuration','condition','placement'])if(r[k]!==undefined){check(text(r[k]),'Invalid garment property.');a[k]=r[k];}
    return a;
   });
   const update=stagedWardrobe(snap,actor,changes);
   const events=changes.map(a=>{const item=update.wardrobe.items.find(x=>x.id===(a.item?.id??a.id));return {action:a.action,id:item.id,type:item.type,description:item.description,status:item.status,configuration:item.configuration,condition:item.condition,placement:item.placement};});
   return {...update,events};
  }catch(e){recordGap(gaps,{kind:'garment_change',requested:'invalid_chat_batch',category:'unknown',fallback:'unchanged',missing:'logical'},uid('gap',actor));return null;}
 }
 function appearanceFor(snap,actor){
  const p=actor===snap.player.id?snap.player:snap.characters[actor];if(!p)return null;
  const visual=snap.visualState[actor]||{},meta=(snap.sceneRuntime?.appearance?.[actor]??visual.appearanceState)?.current;
  const wardrobe=ward.read(snap.wardrobe[actor]);
  return {identity:{name:p.name,gender:p.gender,age:p.age,physical:clone(p.physical||{})},wardrobe,ai:{...(meta?.ai||{}),physical:clone(p.physical||{}),clothing:ward.wornDescription(wardrobe),posture:visual.posture??meta?.context?.posture??'unknown',expression:visual.expression??meta?.context?.expression??'unknown',gaze:visual.gaze??meta?.context?.gaze??'unknown'},...(meta?{selection:clone(meta.selection),context:clone(meta.context),presentation:clone(meta.presentation)}:{})};
 }
 function gapReport(snap){
  // Existing per-actor logs are authoritative. No transcript or identity fields.
  const aggregate=new Map();
  for(const log of [gaps,...Object.values(snap?.sceneRuntime?.appearance||{}).map(v=>v.gaps).filter(Boolean),...Object.values(snap?.visualState||{}).map(v=>v.appearanceState?.gaps).filter(Boolean)]){
   for(const e of exportGapLog(log).entries){const key=[e.kind,e.requested,e.category,e.fallback,e.missing].join('|');const old=aggregate.get(key);if(old)old.count+=e.count;else aggregate.set(key,{...e});}
  }
  return {schema:'vg-catalog-gaps-1',entries:[...aggregate.values()]};
 }
 function recordUnknownGarment(type){recordGap(gaps,{kind:"garment",requested:typeof type==="string"&&/^[a-z][a-z0-9_]{0,59}$/.test(type)?type:"unmapped_garment",category:"unknown",fallback:"unchanged",missing:"logical_and_visual"},uid("gap","qa"));}
 return Object.freeze({version:VERSION,recordUnknownGarment,sourceCommit:SOURCE_COMMIT,catalog,styles,durations,relationship,randomProfile,finalize,eligibleScenes,quick,initialize,classify,wardrobeChanges,stageChatWardrobe,appearanceFor,gapReport,wardrobe:ward,seedOf});
}
