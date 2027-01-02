// Scheduling extension: canonical future commitments, not a second calendar.
// All times are absolute game-local minutes from schedule.mjs EPOCH.
import {DAY,dateAt,dateIndex} from './schedule.mjs';
import {actualDay,evaluateDecision} from './state.mjs';
const clone=structuredClone, own=Object.hasOwn;
const live=new Set(['confirmed','travelling','in_progress']);
const terminal=new Set(['rejected','cancelled','missed','completed']);
const intersects=(a,b)=>a.start<b.end&&b.start<a.end;
const safeId=x=>typeof x==='string'&&/^[a-zA-Z0-9][a-zA-Z0-9_.:-]{0,99}$/.test(x)&&!['constructor','prototype'].includes(x);
const int=Number.isSafeInteger;
const mapId=x=>typeof x==='string'&&/^[a-zA-Z0-9][a-zA-Z0-9_.:/-]{0,199}$/.test(x);
function need(ok,msg){if(!ok)throw Error(msg)}
export const createCalendar=()=>({version:1,appointments:{},events:{}});
export const gameMinute=iso=>{const [date,time]=String(iso).split('T');need(/^\d{2}:\d{2}$/.test(time??''),'Invalid game time');const [h,m]=time.split(':').map(Number);need(h<24&&m<60,'Invalid game time');return dateIndex(date)*DAY+h*60+m};
export function gameISO(at){need(int(at),'Invalid minute');const d=Math.floor(at/DAY),m=at-d*DAY;return dateAt(d)+'T'+String(Math.floor(m/60)).padStart(2,'0')+':'+String(m%60).padStart(2,'0')}
function terms(t,participants,now){
 need(t&&int(t.start)&&int(t.end)&&t.start>=now&&t.end>t.start&&t.end-t.start<=DAY,'Invalid future interval');
 need(t.location&&mapId(t.location.cityId)&&mapId(t.location.placeId)&&typeof t.location.label==='string'&&t.location.label.trim(),'Select a stable map location');
 need(t.travel&&participants.every(id=>int(t.travel[id]?.before)&&t.travel[id].before>=0&&t.travel[id].before<=DAY&&int(t.travel[id]?.after)&&t.travel[id].after>=0&&t.travel[id].after<=DAY),'Travel estimates required for both participants');
 return clone(t);
}
function range(t,id){return {start:t.start-t.travel[id].before,end:t.end+t.travel[id].after}}
function activityResistance(e,rules){const k=e.kind==='work'?(e.critical_on_task?'work_critical':e.flexible?'work_flexible':'work'):e.kind==='hobby'&&e.practice_type==='class'?'scheduled_class':e.kind;return rules.resistance[k]??rules.resistance.free}
function routineHits(actor,id,t,env){
 const r=range(t,id), map=new Map();
 if(actor?.schedule&&actor.runtime)for(let d=Math.floor(r.start/DAY);d<=Math.floor((r.end-1)/DAY);d++)
  for(const e of actualDay(actor.schedule,actor.runtime,env.rules,dateAt(d)))if(intersects(r,e))map.set(e.id,e);
 for(const e of actor?.busy??[])if(intersects(r,e))map.set(e.id,e);
 return [...map.values()];
}
export function checkAppointment(calendar,appointment,env){
 const t=appointment.pending?.terms??appointment.terms, conflicts=[], displaced={};
 for(const id of appointment.participants){
  const actor=env.actors[id];need(actor,'Unknown participant: '+id);
  displaced[id]=[];
  const r=range(t,id);
  if(r.start<env.now&&appointment.status!=='in_progress')conflicts.push({actorId:id,reason:'departure_in_past'});
  for(const a of Object.values(calendar.appointments))if(a.id!==appointment.id&&live.has(a.status)&&a.participants.includes(id)&&intersects(r,range(a.terms,id)))conflicts.push({actorId:id,appointmentId:a.id,reason:'existing_appointment'});
  for(const e of routineHits(actor,id,t,env)){
   // Routine changes need consent; critical work and other protected events
   // require explicit physical feasibility from the host, never an AI guess.
   const flexible=['free','meal','chores','hobby','wind_down','preparation'].includes(e.kind)&&!(e.kind==='hobby'&&e.practice_type==='class');
   if(e.kind==='meeting'||(!flexible&&env.canDisplace?.(id,e,t)!==true))conflicts.push({actorId:id,eventId:e.id,reason:'protected_activity'});
   else displaced[id].push(e.id);
  }
  if(env.routeFeasible?.(id,t)!==true)conflicts.push({actorId:id,reason:'route_unverified'});
 }
 return {ok:conflicts.length===0,conflicts,displaced};
}
// Reuse the current decision formula, evaluating future resistance separately
// from whether the NPC can actually answer now. No mutation of baseline.
export function evaluateAppointmentResponse(calendar,id,actorId,env,decisionId){
 const a=calendar.appointments[id],actor=env.actors[actorId];need(a&&actor?.profile&&actor.schedule&&actor.runtime,'Missing character runtime');
 const t=a.pending?.terms??a.terms, hits=routineHits(actor,actorId,t,env);
 const futureResistance=Math.max(0,...hits.map(e=>activityResistance(e,env.rules)));
 const d=Math.floor(env.now/DAY),minute=env.now-d*DAY;
 return evaluateDecision(actor.profile,actor.schedule,actor.runtime,env.rules,{id:decisionId,action:'meet',date:dateAt(d),minute,context:{futureResistance,scheduledAppointment:true}},{calendar,actorId});
}
export function validateCalendar(c){
 need(c&&c.version===1&&c.appointments&&c.events&&typeof c.appointments==='object'&&!Array.isArray(c.appointments)&&typeof c.events==='object'&&!Array.isArray(c.events),'Invalid calendar');
 for(const [id,a] of Object.entries(c.appointments)){
  need(safeId(id)&&a.id===id&&Array.isArray(a.participants)&&a.participants.length===2&&new Set(a.participants).size===2&&a.participants.every(safeId),'Invalid appointment');
  need(['proposed',...live,...terminal].includes(a.status)&&Array.isArray(a.accepted)&&a.accepted.every(x=>a.participants.includes(x))&&a.arrivals&&Array.isArray(a.history),'Invalid appointment status');
  terms(a.terms,a.participants,-Infinity);
  if(a.pending){terms(a.pending.terms,a.participants,-Infinity);need(Array.isArray(a.pending.accepted)&&a.pending.accepted.every(x=>a.participants.includes(x)),'Invalid amendment')}
 }
 return c;
}
export function appointmentEvent(input,event,env){
 validateCalendar(input);need(safeId(event.id)&&int(env.now),'Invalid event');
 if(own(input.events,event.id)){need(JSON.stringify(input.events[event.id].event)===JSON.stringify(event),'Event ID already used');return {calendar:input,effects:[]}}
 if(input.lastAt!==undefined)need(env.now>=input.lastAt,'Game time cannot go backwards');
 const c=clone(input),effects=[], a=c.appointments[event.appointmentId];
 const emit=(type,record,extra={})=>effects.push({type,appointmentId:record.id,at:env.now,...extra});
 const log=(record,type)=>record.history.push({type,at:env.now,eventId:event.id,actorId:event.actorId??null});
 const participant=()=>need(a&&a.participants.includes(event.actorId),'Unknown appointment or participant');
 if(event.type==='propose'){
  need(safeId(event.appointmentId)&&!own(c.appointments,event.appointmentId),'Duplicate appointment ID');
  const p=event.participants;need(Array.isArray(p)&&p.length===2&&new Set(p).size===2&&p.every(x=>safeId(x)&&own(env.actors,x))&&p.includes(event.actorId),'Invalid participants');
  const record={id:event.appointmentId,participants:[...p],terms:terms(event.terms,p,env.now),status:'proposed',accepted:[event.actorId],pending:null,arrivals:{},displaced:{},history:[],reminded:false};
  log(record,'proposed');c.appointments[record.id]=record;
 }else if(event.type==='tick'){
  for(const r of Object.values(c.appointments)){
   if(!['proposed','confirmed','travelling'].includes(r.status))continue;
   if(env.now>=r.terms.start+(env.graceMinutes??30)){
    r.status=r.status==='proposed'?'rejected':'missed';r.pending=null;log(r,r.status);emit(r.status==='missed'?'appointment_missed':'appointment_expired',r);continue;
   }
   if(r.status==='proposed')continue;
   const depart=Math.min(...r.participants.map(id=>r.terms.start-r.terms.travel[id].before));
   if(!r.reminded&&env.now>=depart-(env.reminderMinutes??15)){r.reminded=true;emit('appointment_reminder',r)}
   if(r.status==='confirmed'&&env.now>=depart){r.status='travelling';log(r,'travelling');emit('appointment_departure_due',r)}
  }
 }else{
  participant();need(!terminal.has(a.status),'Appointment already closed');
  if(event.type==='modify'){
   need(['proposed','confirmed'].includes(a.status),'Cannot modify a running meeting');
   a.pending={terms:terms(event.terms,a.participants,env.now),accepted:[event.actorId]};log(a,'modification_proposed');
  }else if(event.type==='accept'){
   need(['proposed','confirmed'].includes(a.status)&&(a.status==='proposed'||a.pending),'Nothing to accept');
   const target=a.pending??a;need(!target.accepted.includes(event.actorId),'Already accepted');
   target.accepted.push(event.actorId);
   if(target.accepted.length===2){
    const checked=checkAppointment(c,a,env);need(checked.ok,'Calendar conflict: '+JSON.stringify(checked.conflicts));
    if(a.pending){a.terms=a.pending.terms;a.accepted=[...a.pending.accepted];a.pending=null}
    a.status='confirmed';a.displaced=checked.displaced;a.reminded=false;a.arrivals={};log(a,'confirmed');emit('appointment_confirmed',a);
   }
  }else if(event.type==='reject'){
   if(a.pending){a.pending=null;log(a,'modification_rejected')}
   else{need(a.status==='proposed','Only proposals can be rejected');a.status='rejected';log(a,'rejected');emit('appointment_rejected',a)}
  }else if(event.type==='cancel'){
   need(a.status!=='in_progress','Finish an active meeting instead');a.status='cancelled';a.pending=null;log(a,'cancelled');emit('appointment_cancelled',a);
  }else if(event.type==='arrive'){
   need(['confirmed','travelling'].includes(a.status)&&env.now>=a.terms.start-a.terms.travel[event.actorId].before&&env.now<a.terms.start+(env.graceMinutes??30),'Arrival outside appointment window');
   need(env.isAtLocation?.(event.actorId,a.terms.location)===true,'Arrival not verified by movement engine');
   if(!own(a.arrivals,event.actorId)){a.arrivals[event.actorId]=env.now;log(a,'arrived')}
   a.status='travelling';
  }else if(event.type==='start'){
   need(['confirmed','travelling'].includes(a.status)&&env.now>=a.terms.start&&env.now<a.terms.start+(env.graceMinutes??30)&&a.participants.every(id=>own(a.arrivals,id)&&env.isAtLocation?.(id,a.terms.location)===true),'Both participants must be present at meeting time');
   need(env.canStartEncounter?.(a)===true,'Scene transition not available');a.status='in_progress';a.startedAt=env.now;log(a,'started');emit('appointment_started',a,{location:a.terms.location,participants:a.participants});
  }else if(event.type==='extend'){
   need(a.status==='in_progress'&&int(event.end)&&event.end>a.terms.end&&event.end>=env.now&&event.end-a.terms.start<=DAY,'Invalid extension');
   const candidate={...a,terms:{...a.terms,end:event.end}};const checked=checkAppointment(c,candidate,env);need(checked.ok,'Calendar conflict: '+JSON.stringify(checked.conflicts));a.terms=candidate.terms;a.displaced=checked.displaced;log(a,'extended');emit('appointment_extended',a);
  }else if(event.type==='finish'){
   need(a.status==='in_progress'&&env.now>=a.startedAt,'No active meeting');need(env.now<=a.terms.end,'Extend the reservation before finishing after its planned end');a.status='completed';a.finishedAt=env.now;log(a,'completed');emit('appointment_finished',a);
  }else throw Error('Unknown appointment event');
 }
 c.lastAt=env.now;c.events[event.id]={event:clone(event),at:env.now,effects:clone(effects)};validateCalendar(c);return {calendar:c,effects};
}
export function visibleAppointments(calendar,actorId){return Object.values(calendar.appointments).filter(a=>a.participants.includes(actorId)).map(x=>clone(x))}
