import {createMovementState,config,normalizeLocation,setPosition,estimateRoute,startJourneys,nextArrival,advanceJourneys,actorPosition} from '../movement/engine.mjs';
import {appointmentEvent} from '../../tools/character-engine/appointments.mjs';
import {createSceneState,applyEvent} from '../../tools/scene-transition/engine.mjs';
import {toTime} from '../../tools/scene-transition/routine.mjs';
import {generateSchedule} from '../../tools/character-engine/schedule.mjs';
import {createState} from '../../tools/character-engine/state.mjs';
import {hashSeed} from '../../tools/character-engine/dice.mjs';
import {createWorld,activeCity,ensureHome} from '../../tools/world-map-engine/engine.mjs';
import {createAppearanceState,generateAppearance} from '../../tools/appearance-engine/appearance.mjs';

const clean=x=>JSON.parse(JSON.stringify(x));
const norm=s=>String(s??'').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9]+/g,'_');
const channelFamily=c=>c==='webcam'?'chat':c;
function now(s){
 const elapsed=s.clock.elapsedSeconds??s.clock.elapsedMinutes*60;
 const d=new Date(Date.parse(s.clock.startAt+':00Z')+elapsed*1000);
 return toTime(d.toISOString().slice(0,10),d.getUTCHours()*60+d.getUTCMinutes(),d.getUTCSeconds());
}
const venues={cafe:'cafe',park:'park',restaurant:'restaurant',cinema:'cinema',bar:'bar',beach:'beach',hotel:'hotel',gym:'gym'};
function runtimeProfile(p,rules,seed){
 if(p.schedule)return p;
 const out={...p,occupation:p.occupation??'unknown',personality:p.personality??p.personality_traits??{},preferences:{...p.preferences}};
 for(const k of ['interests','loves'])out.preferences[k]=(out.preferences[k]??[]).map(x=>typeof x==='string'?{id:x,label:x}:x);
 // Legacy Studio profiles lack schedules; use the existing schedule engine's provisional occupation policy.
 const generated=generateSchedule(out,rules,seed);return {...out,schedule:generated.schedule??generated};
}
export function createSceneIntegration({scheduleRules,catalog,wardrobeData,movementConfig={}}){
 if(!scheduleRules||!catalog||!wardrobeData)throw Error('Missing scene integration catalogs');
 function data(s){return s.sceneRuntime??={engine:createSceneState(now(s),s.game.mode),runtimes:{},profiles:{},world:null,locations:{},appearance:{},descriptions:{},sequence:0};}
 function resolver(s,d,characterId,loc){
  if(!d.world)return null;
  const city=activeCity(d.world),key=loc.key;
  let place;
  if(loc.cityId&&loc.cityId!==city.id)throw Error('Unknown city');
  if(loc.placeId){place=city.places.find(p=>p.id===loc.placeId);if(!place)throw Error('Unknown mapped place');}
  else if(d.locations[key])place=city.places.find(p=>p.id===d.locations[key]);
  else if(loc.kind==='home'){
   const id=key.slice(5);
   const p=s.characters[id]??(id===s.player.id?s.player:null);
   if(p)place=ensureHome(d.world,id,p);
  }else if(loc.kind==='venue'&&loc.venueType){
   const choices=city.places.filter(p=>p.type===loc.venueType);
   if(choices.length)place=choices[hashSeed(s.game.id,key)%choices.length];
  }
  if(!place){if(loc.roomId)throw Error('Room has no mapped place');return null;}
  if(d.locations[key]&&d.locations[key]!==place.id)throw Error('Location key already assigned');
  d.locations[key]=place.id;
  const rooms=place.map?.floors.flatMap(f=>f.rooms)??[];
  let room=loc.roomId?rooms.find(r=>r.id===loc.roomId):rooms.find(r=>norm(r.type)===norm(loc.room));
  if(loc.roomId&&!room)throw Error('Room does not belong to mapped place');
  return {cityId:city.id,placeId:place.id,roomId:room?.id??null};
 }
 const elapsed=s=>s.clock.elapsedSeconds??s.clock.elapsedMinutes*60;
 const samePlace=(a,b)=>a?.cityId===b?.cityId&&a?.placeId===b?.placeId&&(!b?.roomId||a?.roomId===b.roomId);
 const actor=(s,id)=>id===s.player.id?s.player:s.characters[id];
 function movement(d){return d.movement??={...createMovementState(),config:config(movementConfig)};}
 function position(s,id){return s.sceneRuntime?.movement?actorPosition(s.sceneRuntime.movement,id,elapsed(s)):null;}
 function isAtLocation(s,id,loc){const p=position(s,id);return !!p&&!p.travelling&&samePlace(p.location,loc);}
 function initializePosition(s,id,loc){
  const d=data(s),m=movement(d);if(!actor(s,id))throw Error('Unknown actor');
  if(Object.hasOwn(m.actors,id))throw Error('Actor already has a persistent position');
  d.world??=createWorld(s.game.id);setPosition(m,d.world,id,loc);return position(s,id);
 }
 function estimateTravel(s,id,destination){
  const d=s.sceneRuntime,p=position(s,id);if(!d?.world||!p||p.travelling)throw Error('No stationary mapped origin');
  return estimateRoute(d.world,p.location,destination,d.movement.config);
 }
 function startTravel(s,{actors,destination,mode='ellipsis',context=null,vehicle=null}){
  const d=data(s),m=movement(d);
  if(!d.world||!Array.isArray(actors)||!actors.every(id=>actor(s,id)))throw Error('Unknown traveller or city not ready');
  const sc=s.scene,shared=sc?.channel==='in_person'&&sc.participants.some(id=>actors.includes(id));
  if(shared&&!sc.participants.every(id=>actors.includes(id)))throw Error('Finish the encounter before travelling separately');
  if(shared&&!actors.every(id=>{const p=position(s,id);return p&&!p.travelling&&JSON.stringify(p.location)===JSON.stringify(position(s,actors[0])?.location)}))throw Error('Shared travel requires the same departure position');
  if(mode==='narrated'&&!shared)throw Error('Narrated travel requires a shared in-person scene');
  const loc=normalizeLocation(d.world,destination),place=activeCity(d.world).places.find(x=>x.id===loc.placeId);
  if(!place)throw Error('Destination is outside active city');
  const arrivalContext={activityId:context?.activityId??'arrival',label:context?.label??place.name,location:{key:'place:'+loc.placeId+(loc.roomId?':'+loc.roomId:''),kind:context?.location?.kind??'venue',...loc}};
  const r=startJourneys(m,d.world,actors,loc,elapsed(s),{mode,context:arrivalContext});
  if(shared&&new Set(Object.values(r.routes).map(x=>x.seconds)).size>1)throw Error('Shared travel requires the same departure position');
  if(mode==='narrated'&&r.seconds>0){
   reduce(s,{type:'transition',confirmed:true,reason:'displacement',context:{activityId:'travel',label:vehicle||'Travelling',location:{key:'transit:'+d.sequence,kind:'transit'}}});
  }
  return {...r,mode};
 }
 function tickMovement(s){
  const m=s.sceneRuntime?.movement;if(!m)return [];
  const arrivals=advanceJourneys(m,elapsed(s));
  const sc=s.scene;
  // Offscreen movement changes position only. A shared encounter (or the
  // active chat partner) changes context exactly at the confirmed arrival.
  if(sc?.status==='active'){
   const relevant=arrivals.find(a=>a.id===sc.participants[1]);
   if(relevant&&(sc.channel!=='in_person'||sc.participants.every(id=>isAtLocation(s,id,relevant.route.to)))){
    reduce(s,{type:'transition',confirmed:true,reason:'displacement',context:relevant.context,movementArrival:true});
   }
  }
  return arrivals;
 }
 function validateMovement(s){
  const d=s.sceneRuntime,m=d?.movement;if(!m)return;
  if(m.version!==1||!d.world||!m.actors||Array.isArray(m.actors))throw Error('Invalid movement state');
  config(m.config);
  for(const [id,a] of Object.entries(m.actors)){
   if(!actor(s,id))throw Error('Unknown saved traveller');
   normalizeLocation(d.world,a.position);
   if(a.journey){
    const j=a.journey,r=estimateRoute(d.world,a.position,j.route.to,m.config);
    if(!['ellipsis','narrated'].includes(j.mode)||!Number.isSafeInteger(j.startedAt)||!Number.isSafeInteger(j.arriveAt)||j.startedAt>elapsed(s)||j.arriveAt<=elapsed(s)||j.arriveAt-j.startedAt!==r.seconds||JSON.stringify(j.route)!==JSON.stringify(r))throw Error('Invalid saved journey');
   }
  }
 }
 function reduce(s,input){
  const d=data(s),prev=s.scene,at=now(s);
  if(input.type==='world_ready'){
   d.world??=createWorld(s.game.id);
   if(prev?.channel==='chat'||prev?.channel==='webcam'){
    const known=resolver(s,d,prev.participants[1],prev.context?.location??{});
    if(known&&prev.status==='active')reduce(s,{type:'transition',confirmed:true,reason:'location',context:{...prev.context,location:{...prev.context.location,...known}}});
   }
   return {action:'world_ready'};
  }
  const id=input.characterId??prev?.participants[1];
  if(id&&s.characters[id]&&!d.profiles[id]){
   const seed=hashSeed(s.game.id,id);
   d.profiles[id]=runtimeProfile(s.characters[id],scheduleRules,seed);
   d.runtimes[id]=createState(seed);
  }
  if(input.type==='open'&&prev?.status==='suspended'&&input.situation===prev.situation)input={...input,situation:d.descriptions[prev.id]??input.situation};
  const event={...input,at,id:'scene-event-'+(++d.sequence)};
  delete event.situation;delete event.location;delete event.appearanceContext;
  if(event.type==='open'){
   event.characterId=id;
   if(event.channel==='in_person'){
    d.world??=createWorld(s.game.id);
    if(!event.context){
     const venueType=venues[norm(input.location)];
     if(!venueType)throw Error('Select a mapped location for the encounter');
     event.context={activityId:'meeting',label:input.situation??'Meeting',location:{key:'meeting:'+id+':'+d.sequence,kind:'venue',venueType,room:null}};
    }
    const mapped=resolver(s,d,id,event.context.location);
    if(!mapped?.placeId)throw Error('Encounter requires a mapped location');
   }
  }
  if(event.type==='transition'&&event.confirmed&&prev?.channel==='in_person'&&event.context?.location?.kind!=='transit'){
   const mapped=resolver(s,d,id,event.context?.location??{});
   if(!mapped?.placeId)throw Error('Transition requires a mapped location');
  }
  if(event.type==='transition'&&event.confirmed&&event.context?.location?.roomId){
   const mapped=resolver(s,d,id,event.context.location);
   if(!mapped?.roomId)throw Error('Room transition requires a mapped room');
  }
  const result=applyEvent(d.engine,event,{characters:d.profiles,runtimes:d.runtimes,scheduleRules,calendar:s.calendar,mapsReady:!!d.world,resolveLocation:loc=>resolver(s,d,id,loc)});
  d.engine=result.state;d.runtimes=result.runtimes;
  const r=result.result,scene=d.engine.scenes.find(x=>x.id===d.engine.activeSceneId);
  if(!scene){
   s.scene=(r.action==='suspend'||prev?.status==='suspended'&&r.action==='unchanged')&&prev?{...prev,status:'suspended',revision:prev.revision+1}:null;
   s.sceneRuntime=clean(d);s.scene=clean(s.scene);return clean(r);
  }
  
  const loc=scene.context.location;
  const place=d.world&&activeCity(d.world).places.find(x=>x.id===loc.placeId);
  if(place&&loc.cityId){
   const m=movement(d),ids=scene.channel==='in_person'?[s.player.id,scene.characterId]:[scene.characterId];
   for(const aid of ids){
    const p=m.actors[aid];
    if(!p)setPosition(m,d.world,aid,loc);
    else if(scene.channel==='in_person'&&!isAtLocation(s,aid,loc))throw Error('Mapped location changed: use startTravel before opening or transitioning the scene');
   }
  }
  d.descriptions[scene.id]=d.descriptions[scene.id]??input.situation??scene.context.label;
  s.scene={id:scene.id,revision:s.revision+1,participants:[s.player.id,scene.characterId],channel:scene.channel,
   situation:d.descriptions[scene.id]+(scene.context.label&&scene.context.label!==d.descriptions[scene.id]?' · Current activity: '+scene.context.label:'')+(place?' · Location: '+place.name:''),
   location:place?.name??loc.key,context:scene.context,encounterId:scene.encounterId,status:'active'};
  // The Appearance Engine, not the scene engine, decides if actual clothing requirements changed.
  if(r.appearance==='evaluate'){
   const profile=d.profiles[scene.characterId],old=d.appearance[scene.characterId]??createAppearanceState();
   const category=scene.context.activityId==='sleep'?'sleepwear':loc.kind==='home'?'homewear':loc.kind==='work'?'business':'casual';
   const appearance=generateAppearance(catalog,wardrobeData,profile,old,{event_id:event.id,seed:hashSeed(s.game.id,scene.characterId),context:{source:'story',category,channel:channelFamily(scene.channel),environment:place?.group==='outdoor'?'outdoor':'indoor',...input.appearanceContext},meters:s.conversations[scene.characterId]?.engineSession.relationship_state??{},preserve_wardrobe:!!old.current && !input.appearanceContext && old.current.context.category===category});
   d.appearance[scene.characterId]=appearance.state;
   s.wardrobe[scene.characterId]=appearance.appearance.wardrobe;
   s.visualState[scene.characterId]=appearance.appearance.ai;
  }
  s.sceneRuntime=clean(d);s.scene=clean(s.scene);s.wardrobe=clean(s.wardrobe);s.visualState=clean(s.visualState);return clean(r);
 }
 function tickCalendar(s){
  if(s.calendar?.version!==1||!Object.values(s.calendar.appointments).some(a=>['proposed','confirmed','travelling'].includes(a.status)))return null;
  const minute=Math.floor(now(s)/60),eventId='clock-tick:'+s.revision+':'+String(minute).replace('-','m');
  const result=appointmentEvent(s.calendar,{id:eventId,type:'tick'},{now:minute});
  s.calendar=result.calendar;return {eventId,effects:result.effects};
 }
 return Object.freeze({reduce,tickCalendar,position,isAtLocation,initializePosition,estimateTravel,startTravel,tickMovement,nextMovementArrival:s=>nextArrival(s.sceneRuntime?.movement),validateMovement});
}
export async function loadSceneIntegration(fetcher=globalThis.fetch){
 const read=async path=>{const r=await fetcher(new URL(path,import.meta.url));if(!r.ok)throw Error('Scene catalog unavailable: '+path);return r.json();};
 const [scheduleRules,catalog,wardrobeData]=await Promise.all([read('../../tools/character-engine/schedule-rules.json'),read('../../tools/character-engine/catalogs.json'),read('../../tools/appearance-engine/wardrobe-data.json')]);
 return createSceneIntegration({scheduleRules,catalog,wardrobeData});
}
