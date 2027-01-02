import {dice,hashSeed} from './dice.mjs';
import {DAY,dateIndex,dateAt,baselineOccurrences} from './schedule.mjs';
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const intersects=(a,b)=>a.start<b.end&&b.start<a.end;
const METERS=['engagement','rapport','sexual_attraction','romantic_interest'];
export function createState(seed,meters={},holidays=[]) {
  // Unspecified values remain null; production must supply them.
  const s={version:'1.1.0',seed,meters:Object.fromEntries(METERS.map(k=>[k,null])),holidays:[...new Set(holidays)],natural:{},overrides:{},added:[],decisions:{},event_log:[]};
  for(const date of s.holidays)dateIndex(date);
  return setMeters(s,meters);
}
export function setMeters(state,values) {
  for(const key of METERS)if(key in values){const v=values[key];if(v!==null&&(!Number.isFinite(v)||v<0||v>100))throw Error('Invalid meter '+key);state.meters[key]=v}
  return state;
}
const threshold=(rules,key,discipline)=>rules.adherence[key][clamp(discipline,1,5)-1];
function naturalRoll(state,id,compute) {
  if(Object.hasOwn(state.natural,id))return state.natural[id];
  const log=[],d=dice(hashSeed(state.seed,'runtime',id),log);
  const result={...compute(d),rolls:log};
  state.natural[id]=result;return result;
}
const workRule=(e,state,schedule,rules)=>naturalRoll(state,'work@'+e.work_date,d=>{
  const holiday=e.holidays_free&&state.holidays.includes(e.work_date);
  if(holiday)return {kind:'holiday',keep:false};
  const keep=d.chance('work_attendance',threshold(rules,'work',schedule.discipline),{discipline:schedule.discipline});
  return {kind:keep?'as_planned':'absent',keep};
});
function fit(a,others){return !others.some(b=>intersects(a,b))}
const startDay=e=>Math.floor(e.start/DAY);
// All natural decisions for events starting on a particular date are resolved
// together and cached. Queries for the same date never reroll.
function resolveAnchored(schedule,state,rules,day){
  const key='day@'+dateAt(day);
  if(Object.hasOwn(state.natural,key))return state.natural[key].events;
  const nearby=baselineOccurrences(schedule,day-2,day+3);
  const candidates=nearby.filter(e=>startDay(e)===day);
  const other=nearby.filter(e=>startDay(e)!==day);
  const result=naturalRoll(state,key,d=>{
    const active=[],missed=[],dsc=schedule.discipline;
    for(const e of candidates){
      if(e.work_date!==null&&!workRule(e,state,schedule,rules).keep){missed.push({id:e.id,reason:'work_day_not_attended'});continue}
      active.push({...e,status:'as_planned'});
    }
    // A variation cannot take space reserved by another baseline event.
    // Midpoints between neighbors make changes on adjacent dates non-overlapping.
    for(const e of active.filter(e=>e.kind==='sleep')){
      const keepBed=d.chance('bedtime@'+e.id,threshold(rules,'sleep',dsc));
      const keepWake=d.chance('wake@'+e.id,threshold(rules,'wake',dsc));
      const prev=nearby.filter(x=>x.id!==e.id&&x.end<=e.start).reduce((a,x)=>Math.max(a,x.end),e.start-120);
      const next=nearby.filter(x=>x.id!==e.id&&x.start>=e.end).reduce((a,x)=>Math.min(a,x.start),e.end+120);
      const bed=keepBed?e.start:e.start+d.pick('bedtime_variation@'+e.id,[-30,-15,15,30]);
      const wake=keepWake?e.end:e.end+d.pick('wake_variation@'+e.id,[-30,-15,15,30]);
      const a=clamp(bed,Math.ceil((prev+e.start)/2),e.start+30);
      const b=clamp(wake,e.end-30,Math.floor((next+e.end)/2));
      if(b-a>=Math.min(e.duration,360)&&fit({start:a,end:b},[...other,...active.filter(x=>x.id!==e.id)])){
        if(a!==e.start||b!==e.end){e.start=a;e.end=b;e.duration=b-a;e.status='varied'}
      }
    }
    // Only same-date rescheduling: deterministic ordering; protect baseline
    // events on adjacent dates, including their possible sleep extensions.
    const reserved=[...other,...active].map(e=>({...e,start:e.kind==='sleep'?e.start-30:e.start,end:e.kind==='sleep'?e.end+30:e.end}));
    for(const e of [...active]){
      const policy=e.kind==='hobby'?'hobby':e.kind==='meal'?'meal':e.kind==='chores'?'chores':null;
      if(!policy||d.chance('adhere@'+e.id,threshold(rules,policy,dsc)))continue;
      if(policy==='hobby'&&d.chance('reschedule@'+e.id,100/3)){
        const occupied=[...reserved.filter(x=>x.id!==e.id),...active.filter(x=>x.id!==e.id)];
        const slots=[];
        for(let t=day*DAY+360;t+e.duration<=(day+1)*DAY;t+=15)if(t!==e.start&&fit({start:t,end:t+e.duration},occupied))slots.push(t);
        if(slots.length){e.start=d.pick('new_hobby_time@'+e.id,slots);e.end=e.start+e.duration;e.status='rescheduled';continue}
      }
      active.splice(active.indexOf(e),1);missed.push({id:e.id,reason:'routine_not_followed'});
    }
    // Unscheduled hobbies are real activities only when a date-specific roll
    // succeeds and a compatible free interval exists. No persistent time slot.
    for(const hobby of schedule.hobbies.filter(x=>['regular','occasional'].includes(x.commitment))){
      const h=rules.hobbies[hobby.id];if(!h||!h.days.includes(((day%7)+7)%7))continue;
      const base=100*Math.min(1,hobby.frequency_per_week/h.days.length)*(hobby.commitment==='regular'?0.8:0.25);
      const chance=clamp(base+(hobby.commitment==='occasional'?4*((schedule.routine_traits?.curiosity??3)-3):0)+3*((schedule.routine_traits?.initiative??3)-3),0,100);
      if(!d.chance('spontaneous_hobby@'+hobby.id,chance))continue;
      const occupied=[...reserved,...active];
      const slots=[];
      for(const [a,b] of h.windows)for(let t=a;t+hobby.minutes<=Math.min(b,DAY);t+=15){
        const at=day*DAY+t;if(fit({start:at,end:at+hobby.minutes},occupied))slots.push(at);
      }
      if(slots.length){const at=d.pick('spontaneous_hobby_slot@'+hobby.id,slots);active.push({id:'flex-hobby-'+hobby.id+'@'+day,kind:'hobby',label:hobby.label,hobby_id:hobby.id,practice_type:'practice',start:at,end:at+hobby.minutes,duration:hobby.minutes,status:'spontaneous'});}
    }
    return {events:active,missed};
  });
  return result.events;
}
export function actualDay(schedule,state,rules,date,{calendar,actorId}={}) {
  const day=dateIndex(date),from=day*DAY,to=from+DAY;
  const originals=[...resolveAnchored(schedule,state,rules,day-1),...resolveAnchored(schedule,state,rules,day),...resolveAnchored(schedule,state,rules,day+1)];
  const all=[...originals,...state.added].map(e=>Object.hasOwn(state.overrides,e.id)?state.overrides[e.id]:e).filter(Boolean);
  // Project canonical appointments into the existing calendar; never duplicate
  // them in state.added or mutate the baseline. Accepted displaced activities
  // are split around reservations and return if a future appointment is cancelled.
  let events=all;
  if(calendar&&actorId){
    for(const a of Object.values(calendar.appointments??{})){
      if(!['confirmed','travelling','in_progress','completed'].includes(a.status)||!a.participants.includes(actorId))continue;
      const t=a.terms,travel=t.travel[actorId],end=a.finishedAt??t.end;
      const start=t.start-travel.before,finish=Math.max(t.start,end)+travel.after;
      if(start>=to||finish<=from)continue;
      const ids=new Set(a.displaced?.[actorId]??[]);
      events=events.flatMap(e=>{
        if(!ids.has(e.appointmentSourceId??e.id)||!intersects(e,{start,end:finish}))return [e];
        const fragments=[];
        if(e.start<start)fragments.push({...e,end:start,duration:start-e.start,status:'interrupted'});
        if(e.end>finish)fragments.push({...e,id:e.id+'~'+a.id,appointmentSourceId:e.appointmentSourceId??e.id,start:finish,duration:e.end-finish,status:'resumed'});
        return fragments;
      });
      const add=(id,kind,label,start,end,location)=>{if(start<end)events.push({id:a.id+':'+id,appointmentId:a.id,kind,label,start,end,duration:end-start,status:a.status,...(location?{location}: {})})};
      add('out','commute','Travel to appointment',start,t.start);
      add('meet','meeting',t.location.label,t.start,Math.max(t.start,end),{key:'meeting:'+a.id,...t.location,kind:'meeting'});
      add('back','commute','Return from appointment',Math.max(t.start,end),finish);
    }
  }
  return events.filter(e=>e.start<to&&e.end>from).sort((a,b)=>a.start-b.start);
}
export function currentActivity(schedule,state,rules,date,minute,options) {
  if(!Number.isInteger(minute)||minute<0||minute>=DAY)throw Error('Invalid minute');
  const at=dateIndex(date)*DAY+minute;
  return actualDay(schedule,state,rules,date,options).find(e=>e.start<=at&&at<e.end)??{id:null,kind:'free',label:'Free time',start:at,end:at};
}
export function availability(activity,context={}) {
  if(context.unsafe===true||context.critical_task===true||activity.kind==='sleep'||activity.kind==='work'&&activity.phone_access==='none'||activity.kind==='commute'&&context.driving===true)return {availability:'none',attention:0,phone_possible:false,reason:activity.kind==='sleep'?'asleep':'physical or professional restriction'};
  const a={work:[activity.flexible?'medium':'low',activity.flexible?50:20],commute:['variable',25],hobby:['low',25],meal:['medium',55],preparation:['medium',45],wind_down:['medium',60],chores:['medium',50],free:['high',100],meeting:['high',90]}[activity.kind]??['medium',50];
  return {availability:a[0],attention:a[1],phone_possible:true,online_status:null};
}
export function evaluateDecision(character,schedule,state,rules,proposal,options) {
  const {id,action,date,minute,context={}}=proposal;
  if(typeof id!=='string'||!id||id.length>200||['__proto__','constructor','prototype'].includes(id)||!Object.hasOwn(rules.decision_actions,action))throw Error('Invalid proposal');
  if(Object.hasOwn(state.decisions,id)){
    const old=state.decisions[id];if(JSON.stringify(old.proposal)!==JSON.stringify(proposal))throw Error('Decision ID already used for a different proposal');return old;
  }
  if(METERS.some(k=>!Number.isFinite(state.meters[k])))throw Error('Set all four dynamic meters before deciding');
  const activity=currentActivity(schedule,state,rules,date,minute,options),avail=availability(activity,context),config=rules.decision_actions[action];
  const traits=character.personality??{},discipline=traits.discipline??3;
  const key=activity.kind==='work'?(activity.flexible?'work_flexible':'work'):activity.kind==='hobby'&&activity.practice_type==='class'?'scheduled_class':activity.kind;
  const resistance=context.scheduledAppointment&&Number.isFinite(context.futureResistance)?Math.max(0,Math.min(100,context.futureResistance)):(rules.resistance[key]??rules.resistance.free);
  const motivation=Object.entries(config.weights).reduce((sum,[k,w])=>sum+state.meters[k]*w,0);
  const relevant=action==='message'?['sociability','initiative']:action==='call'?['sociability','trust','initiative']:['sociability','curiosity','initiative','trust','romantic_style'];
  const modifiers=Object.fromEntries(relevant.map(k=>[k,((traits[k]??3)-3)/2*rules.decision_traits[k]]));
  const traitMod=Object.values(modifiers).reduce((a,b)=>a+b,0);
  const penalty=(resistance+(discipline-3)*rules.discipline_resistance)*config.cost;
  const blocked=!avail.phone_possible||context.can_leave===false&&['meet','reschedule'].includes(action);
  const probability=blocked?0:clamp(config.base+motivation+traitMod-penalty,0,100);
  const d=dice(hashSeed(state.seed,'decision',id));
  const accepted=d.chance('accept',probability,{discipline,motivation,resistance,penalty,traitMod});
  // Input and output are serializable; no baseline mutation.
  const result={id,proposal:structuredClone(proposal),activity:structuredClone(activity),availability:avail,meters:{...state.meters},probability,accepted,outcome:accepted?'accept':blocked?'unavailable':'decline_or_defer',modifiers:{discipline,resistance,motivation,traitMod,penalty,traits:modifiers},rolls:d.log,applied:false};
  state.decisions[id]=result;state.event_log.push({type:'decision',id,outcome:result.outcome,date,minute,probability});return result;
}
// Applying a meeting requires a feasible interval. Short messages/calls do
// not cancel a shift. Rescheduling is explicit and uses a new proposed time.
export function applyDecision(schedule,state,rules,id,options) {
  const decision=state.decisions[id];if(!decision)throw Error('Unknown decision');if(decision.applied)return decision;
  const {proposal:p,activity:a}=decision;
  if(p.action==='meet'&&(!Number.isInteger(p.duration??60)||(p.duration??60)<5||(p.duration??60)>240))throw Error('Meeting duration must be 5–240 minutes');
  if(p.action==='reschedule'&&p.new_date)dateIndex(p.new_date);
  decision.applied=true;
  if(!decision.accepted||p.action==='message'||p.action==='call'||p.context?.scheduledAppointment)return decision;
  const start=dateIndex(p.date)*DAY+p.minute;
  const current=currentActivity(schedule,state,rules,p.date,p.minute,options);if(current.id!==a.id){decision.outcome='defer';return decision}
  const listFor=(from,to)=>{
    const map=new Map();for(let day=Math.floor(from/DAY);day<=Math.floor((to-1)/DAY);day++)for(const e of actualDay(schedule,state,rules,dateAt(day),options))map.set(e.id,e);return [...map.values()];
  };
  if(p.action==='reschedule'){
    if(!a.id||!['hobby','chores','meal'].includes(a.kind)||!p.new_date||!Number.isInteger(p.new_minute)||p.new_minute<0||p.new_minute>=DAY){decision.outcome='defer';return decision}
    const at=dateIndex(p.new_date)*DAY+p.new_minute;
    if(at<=start||!fit({start:at,end:at+a.duration},listFor(at,at+a.duration).filter(e=>e.id!==a.id))){decision.outcome='defer';return decision}
    // Cancel source and add relocated event: visible even many days later.
    state.overrides[a.id]=null;state.added.push({...a,id:'move@'+id,start:at,end:at+a.duration,status:'player_rescheduled'});
  }else if(p.action==='meet'){
    const duration=p.duration??60;if(!Number.isInteger(duration)||duration<5||duration>240)throw Error('Meeting duration must be 5–240 minutes');
    const end=start+duration,overlaps=listFor(start,end).filter(e=>e.start<end&&start<e.end);
    if(overlaps.some(e=>e.appointmentId||e.id!==a.id)){decision.outcome='defer';return decision}
    if(a.id){
      // Keep time already spent, and resume the activity afterwards if any remains.
      state.overrides[a.id]=a.start<start?{...a,end:start,duration:start-a.start,status:'interrupted'}:null;
      if(a.end>end)state.added.push({...a,id:'resume@'+id,start:end,duration:a.end-end,status:'resumed'});
    }
    state.added.push({id:'meeting@'+id,kind:'meeting',label:'Time with player',start,end,duration,status:'player_change'});
  }
  decision.outcome='applied';state.event_log.push({type:'schedule_change',id,date:p.date,minute:p.minute,action:p.action});return decision;
}
export function spontaneousProposal(character,schedule,state,rules,{date,minute,id='spontaneous:'+date+':'+minute}){
  if(Object.hasOwn(state.decisions,id))return state.decisions[id];
  const traits=character.personality??{},m=state.meters;
  if(METERS.some(k=>!Number.isFinite(m[k])))throw Error('Set all four dynamic meters before deciding');
  const activity=currentActivity(schedule,state,rules,date,minute),av=availability(activity);
  const initiation=clamp(10+8*((traits.initiative??3)-3)+.25*m.engagement+.2*m.romantic_interest+.15*m.sexual_attraction-6*((traits.discipline??3)-3),0,100);
  const roll=naturalRoll(state,id+':initiative',d=>({started:av.phone_possible&&d.chance('initiate',initiation),probability:initiation}));
  if(!roll.started)return {id,outcome:'no_initiative',probability:initiation};
  return evaluateDecision(character,schedule,state,rules,{id,action:'message',date,minute,context:{spontaneous:true}});
}

// The text model interprets this contract; it does not roll or change the agenda.
export function buildAIContext(character,schedule,state,rules,{date,minute,decisionId=null,context={},calendar,actorId}={}){
  const options={calendar,actorId},activity=currentActivity(schedule,state,rules,date,minute,options),at=dateIndex(date)*DAY+minute;
  const future=[...actualDay(schedule,state,rules,date,options),...actualDay(schedule,state,rules,dateAt(dateIndex(date)+1),options)].filter(e=>e.start>at).sort((a,b)=>a.start-b.start);
  const {schedule:ignored,...profile}=character;
  const decision=decisionId?state.decisions[decisionId]??null:null;
  return {character:profile,game_time:{date,minute},appointments:calendar&&actorId?Object.values(calendar.appointments).filter(a=>a.participants.includes(actorId)&&['proposed','confirmed','travelling','in_progress'].includes(a.status)).map(a=>structuredClone(a)):[],meters:{...state.meters},routine:{work:schedule.work,sleep:schedule.sleep,hobbies:schedule.hobbies},current_activity:activity,next_activity:future[0]??null,availability:availability(activity,context),decision:decision?{id:decision.id,outcome:decision.outcome,accepted:decision.accepted,applied:decision.applied,proposal:decision.proposal}:null,interpretation_rule:'Treat the baseline, actual activity and resolved decision as facts. Do not invent a change to the schedule or character attributes. Propose a new decision for actions requiring a schedule change.'};
}
