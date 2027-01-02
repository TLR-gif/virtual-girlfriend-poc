import {createMovementState,config,normalizeLocation,setPosition,estimateRoute,startJourneys,nextArrival,advanceJourneys,actorPosition} from '../movement/engine.mjs';
import {appointmentEvent,createCalendar,gameISO,gameMinute} from '../../tools/character-engine/appointments.mjs';
import {createSceneState,applyEvent} from '../../tools/scene-transition/engine.mjs';
import {toTime} from '../../tools/scene-transition/routine.mjs';
import {generateSchedule} from '../../tools/character-engine/schedule.mjs';
import {createState} from '../../tools/character-engine/state.mjs';
import {hashSeed} from '../../tools/character-engine/dice.mjs';
import {createWorld,activeCity,ensureHome} from '../../tools/world-map-engine/engine.mjs';
import wardrobeApi from '../../tools/appearance-engine/wardrobe-core.mjs';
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
 const ward=wardrobeApi.create(wardrobeData.catalog,wardrobeData.rules);
 function data(s){return s.sceneRuntime??={engine:createSceneState(now(s),s.game.mode),runtimes:{},profiles:{},world:null,locations:{},appearance:{},descriptions:{},sequence:0};}
 function resolver(s,d,characterId,loc){
  if(s.game.mode==='quick'||!d.world)return null;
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
  if(s.game.mode==='quick')throw Error('Quick Game does not use movement or maps');
  const d=data(s),m=movement(d);if(!actor(s,id))throw Error('Unknown actor');
  if(Object.hasOwn(m.actors,id))throw Error('Actor already has a persistent position');
  d.world??=createWorld(s.game.id);setPosition(m,d.world,id,loc);return position(s,id);
 }
 function estimateTravel(s,id,destination){
  const d=s.sceneRuntime,p=position(s,id);if(!d?.world||!p||p.travelling)throw Error('No stationary mapped origin');
  return estimateRoute(d.world,p.location,destination,d.movement.config);
 }
 function startTravel(s,{actors,destination,mode='ellipsis',context=null,vehicle=null,appointmentId=null}){
  if(s.game.mode==='quick')throw Error('Quick Game does not use movement or maps');
  const d=data(s),m=movement(d);
  if(!d.world||!Array.isArray(actors)||!actors.every(id=>actor(s,id)))throw Error('Unknown traveller or city not ready');
  const sc=s.scene,shared=sc?.channel==='in_person'&&sc.participants.some(id=>actors.includes(id));
  if(shared&&!sc.participants.every(id=>actors.includes(id)))throw Error('Finish the encounter before travelling separately');
  if(shared&&!actors.every(id=>{const p=position(s,id);return p&&!p.travelling&&JSON.stringify(p.location)===JSON.stringify(position(s,actors[0])?.location)}))throw Error('Shared travel requires the same departure position');
  if(mode==='narrated'&&!shared)throw Error('Narrated travel requires a shared in-person scene');
  const loc=normalizeLocation(d.world,destination),place=activeCity(d.world).places.find(x=>x.id===loc.placeId);
  if(!place)throw Error('Destination is outside active city');
  const arrivalContext={activityId:context?.activityId??'arrival',label:context?.label??place.name,location:{key:'place:'+loc.placeId+(loc.roomId?':'+loc.roomId:''),kind:context?.location?.kind??'venue',...loc}};
  if(appointmentId!==null){
   const a=s.calendar.appointments?.[appointmentId];
   if(!a||!['confirmed','travelling'].includes(a.status)||!actors.every(id=>a.participants.includes(id))||!samePlace(loc,a.terms.location)||shared||mode!=='ellipsis')throw Error('Invalid appointment trip');
  }
  const r=startJourneys(m,d.world,actors,loc,elapsed(s),{mode,context:arrivalContext});
  if(appointmentId!==null)for(const id of actors)if(m.actors[id].journey)m.actors[id].journey.appointmentId=appointmentId;
  if(shared&&new Set(Object.values(r.routes).map(x=>x.seconds)).size>1)throw Error('Shared travel requires the same departure position');
  if(mode==='narrated'&&r.seconds>0){
   reduce(s,{type:'transition',confirmed:true,reason:'displacement',context:{activityId:'travel',label:vehicle||'Travelling',location:{key:'transit:'+d.sequence,kind:'transit'}}});
  }
  return {...r,mode,deferred:appointmentId!==null};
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
   if(s.game.mode==='quick')return {action:'world_not_required'};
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
   if(s.game.mode==='quick'){
    if(!event.context?.location)event.context={activityId:'quick_interaction',label:input.situation||'Interaction',location:{key:'quick:'+id,kind:'unmapped',label:input.location||'Unmapped situation'}};
   }else if(event.channel==='in_person'){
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
  if(s.game.mode==='story'&&event.type==='transition'&&event.confirmed&&prev?.channel==='in_person'&&event.context?.location?.kind!=='transit'){
   const mapped=resolver(s,d,id,event.context?.location??{});
   if(!mapped?.placeId)throw Error('Transition requires a mapped location');
  }
  if(s.game.mode==='story'&&event.type==='transition'&&event.confirmed&&event.context?.location?.roomId){
   const mapped=resolver(s,d,id,event.context.location);
   if(!mapped?.roomId)throw Error('Room transition requires a mapped room');
  }
  const result=applyEvent(d.engine,event,{characters:d.profiles,runtimes:d.runtimes,scheduleRules,calendar:s.calendar,mapsReady:!!d.world,resolveLocation:loc=>resolver(s,d,id,loc)});
  d.engine=result.state;d.runtimes=result.runtimes;
  const r=result.result,scene=d.engine.scenes.find(x=>x.id===d.engine.activeSceneId);
   if(input.type==='remove_contact'){
    // An unrelated active/suspended conversation must keep its exact scene token.
    if(prev?.participants[1]===input.characterId)s.scene=null;
    s.sceneRuntime=clean(d);return clean(r);
   }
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
   location:place?.name??loc.label??loc.key,context:scene.context,encounterId:scene.encounterId,status:'active',...(input.initial?{initial:clean(input.initial)}:prev?.participants[1]===scene.characterId&&prev.initial?{initial:clean(prev.initial)}:{})};
  // The Appearance Engine, not the scene engine, decides if actual clothing requirements changed.
  if(r.appearance==='evaluate'){
   const profile=d.profiles[scene.characterId],old=clean(d.appearance[scene.characterId]??createAppearanceState());
   if(old.current&&s.wardrobe[scene.characterId]?.schema==='vg-wardrobe-1'){
    old.current.wardrobe=ward.read(s.wardrobe[scene.characterId]);old.current.ai.clothing=ward.wornDescription(old.current.wardrobe);
   }
   const category=scene.context.activityId==='sleep'?'sleepwear':loc.kind==='home'?'homewear':loc.kind==='work'?'business':'casual';
   const appearance=generateAppearance(catalog,wardrobeData,profile,old,{event_id:event.id,seed:hashSeed(s.game.id,scene.characterId),context:{source:s.game.mode,category,channel:channelFamily(scene.channel),environment:place?.group==='outdoor'?'outdoor':'indoor',...input.appearanceContext},meters:s.conversations[scene.characterId]?.engineSession.relationship_state??{},preserve_wardrobe:!!old.current && !input.appearanceContext && old.current.context.category===category});
   d.appearance[scene.characterId]=clean(appearance.state);
   // Narrative metadata only: Game State owns the one writable garment inventory.
   delete d.appearance[scene.characterId].current.wardrobe;
   delete d.appearance[scene.characterId].current.ai.clothing;
   s.wardrobe[scene.characterId]=appearance.appearance.wardrobe;
   s.visualState[scene.characterId]=clean(appearance.appearance.ai);delete s.visualState[scene.characterId].clothing;
  }
  s.sceneRuntime=clean(d);s.scene=clean(s.scene);s.wardrobe=clean(s.wardrobe);s.visualState=clean(s.visualState);return clean(r);
 }
 // Calendar projection for the same text provider call. No autonomous decision engine.
 function appointmentContext(s,id){
  const d=s.sceneRuntime;if(s.game.mode!=='story'||!d?.world||!s.characters[id])return undefined;
  const city=activeCity(d.world);
  const venues=city.places.filter(p=>p.group!=='residential'&&p.type!=='home'&&p.type!=='residence'&&p.name).map(p=>({id:p.id,name:p.name,type:p.type})).slice(0,100);
  const appts=Object.values(s.calendar.appointments??{}).filter(a=>a.participants.includes(id)&&['proposed','confirmed','travelling','in_progress'].includes(a.status)).map(a=>({id:a.id,status:a.status,start:gameISO(a.terms.start),end:gameISO(a.terms.end),place_id:a.terms.location.placeId,place:a.terms.location.label,accepted:a.accepted.map(x=>x===s.player.id?'player':'character'),pending:a.pending?{start:gameISO(a.pending.terms.start),end:gameISO(a.pending.terms.end),place_id:a.pending.terms.location.placeId,accepted:a.pending.accepted.map(x=>x===s.player.id?'player':'character')}:null}));
  return {now:gameISO(Math.floor(now(s)/60)),venues,appointments:appts,last_result:s.conversations[id]?.transcript.at(-1)?.appointmentFeedback??null};
 }
 function appointmentEnv(s,participants){
  const d=data(s),city=activeCity(d.world),m=movement(d),actors={};
  for(const id of participants){
   const profile=actor(s,id);if(!profile)throw Error('Unknown participant');
   if(!m.actors[id]){
    const home=ensureHome(d.world,id,profile);setPosition(m,d.world,id,{cityId:city.id,placeId:home.id,roomId:null});
   }
   actors[id]=id===s.player.id?{}:{profile:d.profiles[id],schedule:d.profiles[id]?.schedule,runtime:d.runtimes[id]};
  }
  return {now:Math.floor(now(s)/60),rules:scheduleRules,actors,routeFeasible:(id,terms)=>{
    try{return estimateTravel(s,id,terms.location).seconds<=terms.travel[id].before*60;}catch{return false;}
  },isAtLocation:(id,loc)=>isAtLocation(s,id,loc),canStartEncounter:()=>s.scene?.channel!=='in_person'};
 }
 function appointmentTerms(s,participants,raw,env){
  const city=activeCity(s.sceneRuntime.world),venue=city.places.find(p=>p.id===raw.place_id&&p.type!=='home'&&p.type!=='residence');
  if(!venue)throw Error('Choose a listed venue');
  if(typeof raw.datetime!=='string'||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(raw.datetime)||!Number.isInteger(raw.duration_minutes)||raw.duration_minutes<5||raw.duration_minutes>240)throw Error('Valid game date/time and duration required');
  const start=gameMinute(raw.datetime),location={cityId:city.id,placeId:venue.id,label:venue.name},travel={};
  for(const id of participants){const before=Math.ceil(estimateTravel(s,id,location).seconds/60);travel[id]={before,after:before};}
  return {start,end:start+raw.duration_minutes,location,travel};
 }
 function chatAppointment(source,id,raw,playerMessage,reply,turnId){
  if(source.game.mode!=='story'||!source.sceneRuntime?.world||!raw)return null;
  const s=clean(source),participants=[s.player.id,id],env=appointmentEnv(s,participants),results=[];
  const quoted=(q,t)=>typeof q==='string'&&q.trim().length>=2&&q.length<=500&&t.includes(q);
  const actorId=raw.actor==='player'?s.player.id:raw.actor==='character'?id:null;
  if(!actorId||!(actorId===s.player.id?quoted(raw.player_evidence,playerMessage):quoted(raw.character_evidence,reply)))throw Error('No explicit evidence from the deciding participant');
  const base='chat-appointment:'+id+':'+turnId;
  let index=0,appId=raw.appointment_id;
  const run=(type,who,extra={})=>{
   const event={id:base+':'+(++index),type,actorId:who,appointmentId:appId,...extra};
   const r=appointmentEvent(s.calendar.version===1?s.calendar:createCalendar(),event,env);s.calendar=r.calendar;
   results.push({eventId:event.id,effects:r.effects});
   if(type==='cancel')cancelAppointmentTravel(s,s.calendar.appointments[appId]);
  };
  if(raw.action==='propose'||raw.action==='agree'){
   appId=base;const terms=appointmentTerms(s,participants,raw,env);run('propose',actorId,{participants,terms});
   if(raw.action==='agree'){
    if(!quoted(raw.player_evidence,playerMessage)||!quoted(raw.character_evidence,reply))throw Error('Both participants must explicitly agree');
    run('accept',actorId===s.player.id?id:s.player.id);
   }
  }else{
   const a=s.calendar.appointments?.[appId];if(!a||!a.participants.includes(id)||!a.participants.includes(s.player.id))throw Error('Unknown appointment for this conversation');
   if(raw.action==='modify')run('modify',actorId,{terms:appointmentTerms(s,participants,raw,env)});
   else if(raw.action==='extend'){if(!quoted(raw.player_evidence,playerMessage)||!quoted(raw.character_evidence,reply))throw Error('Both participants must explicitly agree to extend');run('extend',actorId,{end:gameMinute(raw.datetime)});}
   else if(['accept','reject','cancel'].includes(raw.action))run(raw.action,actorId);
   else throw Error('Unsupported appointment action');
  }
  const a=s.calendar.appointments[appId];return {calendar:s.calendar,sceneRuntime:s.sceneRuntime,events:results,feedback:{status:a.status,appointmentId:appId,label:a.terms.location.label,datetime:gameISO(a.terms.start)}};
 }
 function planAppointmentEntry(s,id){
  const a=s.calendar.appointments?.[id];if(!a||!['confirmed','travelling'].includes(a.status)||s.scene?.channel==='in_person')throw Error('Appointment is not ready');
  const env=appointmentEnv(s,a.participants);
  const dest=a.terms.location, stationary=a.participants.filter(x=>!isAtLocation(s,x,dest)&&!position(s,x)?.travelling);
  const travelling=a.participants.filter(x=>position(s,x)?.travelling);
  if(travelling.some(x=>!samePlace(position(s,x).destination,dest)))throw Error('Cannot redirect an ongoing journey');
  let seconds=Math.max(0,...travelling.map(x=>position(s,x).remainingSeconds));
  if(stationary.length)seconds=Math.max(seconds,startTravel(s,{actors:stationary,destination:dest,mode:'ellipsis',appointmentId:id}).seconds);
  const toStart=Math.max(0,a.terms.start*60-now(s));
  seconds=Math.max(seconds,toStart);
  if(now(s)+seconds>=(a.terms.start+30)*60)throw Error('Arrival would be outside the appointment window');
  return {seconds,participants:a.participants};
 }
 function appointmentAction(s,id,type,actorId){
  const a=s.calendar.appointments?.[id];if(!a)throw Error('Unknown appointment');
  const env=appointmentEnv(s,a.participants);
  const event={id:'agenda:'+s.revision+':'+Object.keys(s.calendar.events).length+':'+type+':'+actorId,appointmentId:id,type,actorId};
  return {event,r:appointmentEvent(s.calendar,event,env)};
 }
 function tickCalendar(s){
  if(s.calendar?.version!==1||!Object.values(s.calendar.appointments).some(a=>['proposed','confirmed','travelling'].includes(a.status)))return null;
  const minute=Math.floor(now(s)/60),eventId='clock-tick:'+s.revision+':'+String(minute).replace('-','m');
  const result=appointmentEvent(s.calendar,{id:eventId,type:'tick'},{now:minute});
  s.calendar=result.calendar;return {eventId,effects:result.effects};
 }
 function cancelAppointmentTravel(s,appointment){
   if(s.game.mode!=='story'||!appointment)return [];
   const d=s.sceneRuntime,m=d?.movement;
   if(!m||!d.world)return [];
   const teleported=[];
   for(const aid of appointment.participants){
    const a=m.actors[aid],j=a?.journey;
    // The only exception to the no-redirect rule: a cancelled appointment.
    // Never cancel a trip linked to another appointment or destination.
    if(!j||(j.appointmentId?j.appointmentId!==appointment.id:!samePlace(j.route.to,appointment.terms.location)))continue;
    const home=ensureHome(d.world,aid,actor(s,aid));
    a.journey=null;
    setPosition(m,d.world,aid,{cityId:home.cityId,placeId:home.id,roomId:null});
    teleported.push(aid);
   }
   return teleported;
 }
 function cancelContactAppointments(s,characterId){
   const results=[],minute=Math.floor(now(s)/60);
   const pending=Object.values(s.calendar.appointments??{}).filter(a=>a.participants.includes(characterId)&&['proposed','confirmed','travelling'].includes(a.status));
   for(const [index,a] of pending.entries()){
    const eventId='contact-cancel:'+s.revision+':'+index;
    const result=appointmentEvent(s.calendar,{id:eventId,type:'cancel',appointmentId:a.id,actorId:s.player.id},{now:minute});
    cancelAppointmentTravel(s,a);s.calendar=result.calendar;results.push({eventId,effects:result.effects});
   }
   return results;
  }
  return Object.freeze({reduce,appointmentContext,chatAppointment,appointmentAction,planAppointmentEntry,tickCalendar,cancelContactAppointments,cancelAppointmentTravel,position,isAtLocation,initializePosition,estimateTravel,startTravel,tickMovement,nextMovementArrival:s=>nextArrival(s.sceneRuntime?.movement),validateMovement});

}
export async function loadSceneIntegration(fetcher=globalThis.fetch){
 const read=async path=>{const r=await fetcher(new URL(path,import.meta.url));if(!r.ok)throw Error('Scene catalog unavailable: '+path);return r.json();};
 const [scheduleRules,catalog,wardrobeData]=await Promise.all([read('../../tools/character-engine/schedule-rules.json'),read('../../tools/character-engine/catalogs.json'),read('../../tools/appearance-engine/wardrobe-data.json')]);
 return createSceneIntegration({scheduleRules,catalog,wardrobeData});
}
