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
export function createSceneIntegration({scheduleRules,catalog,wardrobeData}){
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
 function reduce(s,input){
  const d=data(s),prev=s.scene,at=now(s);
  if(input.type==='world_ready'){
   d.world??=createWorld(s.game.id);return {action:'world_ready'};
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
 function cancelContactAppointments(s,characterId){
   const results=[],minute=Math.floor(now(s)/60);
   const pending=Object.values(s.calendar.appointments??{}).filter(a=>a.participants.includes(characterId)&&['proposed','confirmed','travelling'].includes(a.status));
   for(const [index,a] of pending.entries()){
    const eventId='contact-cancel:'+s.revision+':'+index;
    const result=appointmentEvent(s.calendar,{id:eventId,type:'cancel',appointmentId:a.id,actorId:s.player.id},{now:minute});
    s.calendar=result.calendar;results.push({eventId,effects:result.effects});
   }
   return results;
  }
  return Object.freeze({reduce,tickCalendar,cancelContactAppointments});
}
export async function loadSceneIntegration(fetcher=globalThis.fetch){
 const read=async path=>{const r=await fetcher(new URL(path,import.meta.url));if(!r.ok)throw Error('Scene catalog unavailable: '+path);return r.json();};
 const [scheduleRules,catalog,wardrobeData]=await Promise.all([read('../../tools/character-engine/schedule-rules.json'),read('../../tools/character-engine/catalogs.json'),read('../../tools/appearance-engine/wardrobe-data.json')]);
 return createSceneIntegration({scheduleRules,catalog,wardrobeData});
}
