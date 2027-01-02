import {timeline,attachMap} from './routine.mjs';
const clone=structuredClone;
const channels=['chat','in_person','webcam'];
const family=c=>c==='webcam'?'chat':c;
const validId=id=>typeof id==='string'&&id.length>0&&!['__proto__','constructor','prototype'].includes(id);
export function createSceneState(now,mode='story'){
 if(!Number.isSafeInteger(now)||!['story','quick'].includes(mode))throw Error('Invalid game settings');
 return {version:'0.1.0',mode,now,scenes:[],encounters:[],activeSceneId:null,sequence:0,events:{},log:[]};
}
const active=s=>s.scenes.find(x=>x.id===s.activeSceneId);
const sameContext=(a,b)=>a&&b&&a.activityId===b.activityId&&a.location.key===b.location.key&&(!a.location.roomId||!b.location.roomId||a.location.roomId===b.location.roomId);
function close(scene,at,reason){scene.status='closed';scene.endedAt=at;scene.transitionReason=reason}
function suspend(s,at){const a=active(s);if(a){a.status='suspended';a.lastInteractionAt=at;a.lastSimulatedAt=at;s.activeSceneId=null}}
function createEncounter(s,characterId,channel,at){
 const e={id:'encounter-'+(++s.sequence),characterId,channel:family(channel),startedAt:at,endedAt:null,status:'active'};s.encounters.push(e);return e.id;
}
function createScene(s,{characterId,channel,context,at,encounterId,previousSceneId=null,reason}){
 const scene={id:'scene-'+(++s.sequence),characterId,channel,context:clone(context),encounterId,previousSceneId,startedAt:at,endedAt:null,lastInteractionAt:at,lastSimulatedAt:at,status:'active',transitionReason:reason};
 s.scenes.push(scene);s.activeSceneId=scene.id;return scene;
}
function endEncounter(s,id,at){const e=s.encounters.find(x=>x.id===id);if(e&&e.status!=='closed'){e.status='closed';e.endedAt=at}}
function guard(state,event){
 if(!validId(event.id)||!Number.isSafeInteger(event.at)||event.at<state.now)throw Error('Invalid event or time reversal');
}
function activityContext(slot){return {activityId:slot.activityId,label:slot.label,location:slot.location,routineSlotId:slot.id,availability:slot.availability}}
function runtimeContext(env,id,from,to){
 const profile=env.characters?.[id];
 const runtime=env.runtimes?.[id];
 if(!validId(id)||!profile||!runtime)throw Error('Unknown character or routine');
 const slots=timeline(profile,runtime,env.scheduleRules,id,from,to,{resolveLocation:env.resolveLocation,calendar:env.calendar});
 const current=slots.find(e=>e.start<=to&&to<e.end);
 if(!current)throw Error('Missing current routine slot');
 return {slots,current};
}
function finish(s,a,at,reason){close(a,at,reason);endEncounter(s,a.encounterId,at);s.activeSceneId=null}
function contextValid(c){return c&&typeof c.activityId==='string'&&c.activityId&&c.location&&typeof c.location.key==='string'&&c.location.key}
export function applyEvent(state,event,env={}){
 if(!validId(event.id))throw Error('Invalid event ID');
 const fingerprint=JSON.stringify(event);
 if(Object.hasOwn(state.events,event.id)){
  if(state.events[event.id].fingerprint!==fingerprint)throw Error('Event ID already used');
  return {state, result:clone(state.events[event.id].result),runtimes:env.runtimes??{}};
 }
 guard(state,event);
 const s=clone(state),a=active(s),at=event.at;
 // Resolve on a working copy as well, so failed transitions never alter caches.
 const local={...env,runtimes:clone(env.runtimes??{})};
 let result={action:'unchanged',reason:'no_scene_change',sceneId:a?.id??null,appearance:'none',intermediate:[]};
 const update=(scene,action,reason,appearance='evaluate')=>{result={...result,action,reason,sceneId:scene?.id??null,appearance}};
 if(event.type==='proposal'||event.type==='state_change'){
  if(a)a.lastInteractionAt=at;
 }else if(event.type==='suspend'){
  if(a?.channel==='in_person')throw Error('Finish the in-person encounter before leaving');
  suspend(s,at);update(a,'suspend','navigation','none');
 }else if(event.type==='open'){
  const id=event.characterId,channel=event.channel??'chat';
  if(!validId(id)||!Object.hasOwn(local.characters??{},id)||!channels.includes(channel))throw Error('Unknown character or channel');
  if(s.mode==='story'&&family(channel)==='in_person'&&!env.mapsReady)throw Error('City map not ready');
  if(a?.channel==='in_person'&&(a.characterId!==id||family(channel)!=='in_person'))throw Error('Finish the in-person encounter first');
  if(s.mode==='quick'&&s.scenes.some(x=>x.characterId!==id))throw Error('Quick Game supports one character');
  if(a&&a.characterId===id&&family(a.channel)===family(channel)){
   a.channel=channel;a.lastInteractionAt=at;update(a,'continue','same_interaction','none');
  }else{
   if(a){
    if(a.characterId===id){finish(s,a,at,'channel_change')}
    else suspend(s,at);
   }
   const old=[...s.scenes].reverse().find(x=>x.characterId===id&&x.status==='suspended');
   let context=event.context;
   if(context&&!contextValid(context))throw Error('Invalid context');
   if(old&&family(old.channel)===family(channel)){
    const {slots,current}=runtimeContext(local,id,old.lastSimulatedAt,at);
    const currentContext=activityContext(current);
    const breakSlot=slots.find(x=>x.start>old.lastSimulatedAt&&x.start<=at&&!sameContext(old.context,activityContext(x)));
    result.intermediate=slots.filter(x=>x.start>old.lastSimulatedAt&&x.start<=at).map(x=>({id:x.id,start:x.start,end:x.end,activity:x.label,location:x.location}));
    if(!breakSlot&&sameContext(old.context,currentContext)){
     old.status='active';old.channel=channel;old.context=currentContext;old.lastSimulatedAt=at;old.lastInteractionAt=at;s.activeSceneId=old.id;update(old,'resume','continuity','none');
    }else{
     close(old,breakSlot?.start??at,'offscreen_change');const scene=createScene(s,{characterId:id,channel,context:currentContext,at,encounterId:old.encounterId,previousSceneId:old.id,reason:'offscreen_change'});update(scene,'replace','offscreen_change');
    }
   }else{
    if(old){close(old,at,'channel_change');endEncounter(s,old.encounterId,at)}
    if(!context)context=activityContext(runtimeContext(local,id,at,at).current);
    context={...context,location:attachMap(context.location,env.resolveLocation)};
    const encounterId=createEncounter(s,id,channel,at);
    const scene=createScene(s,{characterId:id,channel,context,at,encounterId,previousSceneId:old?.id??(a?.characterId===id?a.id:null),reason:'interaction_start'});update(scene,'open','interaction_start');
   }
  }
 }else if(event.type==='remove_contact'){
  const id=event.characterId;
  if(!validId(id))throw Error('Invalid contact');
  const scenes=s.scenes.filter(x=>x.characterId===id&&x.status!=='closed');
  if(scenes.some(x=>x.channel==='in_person'&&x.status==='active'))throw Error('Finish the in-person encounter before removing this contact');
  for(const scene of scenes){close(scene,at,'contact_removed');endEncounter(s,scene.encounterId,at);}
  if(a?.characterId===id)s.activeSceneId=null;
  update(active(s),'close','contact_removed','none');
 }else if(event.type==='finish'){
  if(!a)throw Error('No active scene');finish(s,a,at,'interaction_finished');update(null,'close','interaction_finished','none');
 }else if(event.type==='transition'){
  if(!a)throw Error('No active scene');
  if(event.confirmed!==true)throw Error('Transition not confirmed');
  if(!['location','activity','time_jump','displacement','appointment'].includes(event.reason)||!contextValid(event.context))throw Error('Invalid transition');
  const next={...event.context,location:attachMap(event.context.location,env.resolveLocation)};
  if(sameContext(a.context,next)&&!['time_jump','appointment'].includes(event.reason)){
   a.context=next;a.lastInteractionAt=at;update(a,'continue','same_context','none');
  }else{
   close(a,at,event.reason);const scene=createScene(s,{characterId:a.characterId,channel:a.channel,context:next,at,encounterId:a.encounterId,previousSceneId:a.id,reason:event.reason});update(scene,'replace',event.reason);
  }
 }else throw Error('Unknown event type');
 s.now=at;s.log.push({id:event.id,at,type:event.type,...result});
 s.events[event.id]={fingerprint,result:clone(result)};
 return {state:s,result,runtimes:local.runtimes};
}

