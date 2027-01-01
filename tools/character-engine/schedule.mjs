import {dice,hashSeed} from './dice.mjs';
export const DAY=1440, CYCLE_DAYS=21, CYCLE=DAY*CYCLE_DAYS, EPOCH='2027-01-04';
const mod=(x,m)=>((x%m)+m)%m;
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const center=x=>((x??3)-3)/2;
export const dateIndex=date=>{if(!/^\d{4}-\d{2}-\d{2}$/.test(date))throw Error('Use YYYY-MM-DD');const t=Date.parse(date+'T00:00:00Z');if(!Number.isFinite(t)||new Date(t).toISOString().slice(0,10)!==date)throw Error('Invalid date');return Math.round((t-Date.parse(EPOCH+'T00:00:00Z'))/86400000)};
export const dateAt=n=>new Date(Date.parse(EPOCH+'T00:00:00Z')+n*86400000).toISOString().slice(0,10);
export const clock=m=>String(Math.floor(mod(m,DAY)/60)).padStart(2,'0')+':'+String(mod(m,60)).padStart(2,'0');
const seg=(start,duration)=>{const a=mod(start,CYCLE),b=a+duration;return b<=CYCLE?[[a,b]]:[[a,CYCLE],[0,b-CYCLE]]};
const overlap=(a,b)=>seg(a.start,a.duration).some(([s,e])=>seg(b.start,b.duration).some(([x,y])=>s<y&&x<e));
export function validateSchedule(s) {
  const issues=[], ids=new Set();
  for(let i=0;i<s.events.length;i++){
    const a=s.events[i]; if(ids.has(a.id))issues.push('Duplicate '+a.id);ids.add(a.id);
    if(!Number.isInteger(a.start)||a.start<0||a.start>=CYCLE||!Number.isInteger(a.duration)||a.duration<=0||a.duration>DAY)issues.push('Invalid interval '+a.id);
    for(let j=0;j<i;j++)if(overlap(a,s.events[j]))issues.push('Overlap '+a.id+' / '+s.events[j].id);
  }
  if(s.events.filter(e=>e.kind==='sleep').length!==CYCLE_DAYS)issues.push('Expected one sleep period per cycle day');
  return issues;
}
export function generateSchedule(character,rules,seed=1) {
  const log=[],d=dice(hashSeed(seed,'schedule-v1',character.name,character.occupation),log),events=[],catalog_gaps=[];
  const traits=character.personality??{}, discipline=traits.discipline??3;
  let pool=Object.hasOwn(rules.occupation_overrides,character.occupation)?rules.occupation_overrides[character.occupation]:Object.hasOwn(rules.occupations,character.occupation)?rules.occupation_profiles[rules.occupations[character.occupation]]:null;
  if(!pool){pool=rules.occupation_profiles.creative.filter(x=>x.type==='flexible');catalog_gaps.push({kind:'occupation',requested:String(character.occupation).toLowerCase().replace(/[^a-z0-9]+/g,'_').slice(0,60)||'unknown',category:'schedule',fallback:'provisional_flexible_work',missing:'logical'});}
  const profile=d.pick('work_profile',pool,pool.map(x=>x.weight));
  const shift=d.pick('work_start_variation',rules.start_variations.values,rules.start_variations.weights);
  const remote=d.chance('remote_work',100*profile.remote_chance);
  const commute=remote?0:d.int('commute',...rules.routines.commute,5);
  const prep=d.int('preparation',...rules.routines.preparation,5);
  const wind=d.int('wind_down',...rules.routines.wind_down,5);
  const chronotype=d.pick('chronotype',rules.chronotypes,rules.chronotypes.map(x=>x.weight));
  const duration=d.pick('sleep_duration',rules.sleep_duration.values,rules.sleep_duration.weights);
  const breakfast=d.chance('has_breakfast',85);
  const free=(start,duration)=>!events.some(e=>overlap({start,duration},e));
  function put(kind,label,start,duration,extra={}) {
    if(!free(start,duration))return null;
    const event={id:kind+'-'+events.length,kind,label,start:mod(start,CYCLE),duration,...extra};events.push(event);return event;
  }
  const workdays=new Map();
  // Generate work shifts before sleep; longer rotations are represented by a 3-week cycle.
  for(let week=0;week<3;week++){
    let days=[...profile.days];
    if(profile.variable_days){const available=[0,1,2,3,4,5,6];days=[];while(days.length<5){const x=d.pick('variable_work_day_'+week,available);available.splice(available.indexOf(x),1);days.push(x)}days.sort((a,b)=>a-b)}
    const phase=profile.rotation_starts?profile.rotation_starts[week]:profile.start;
    const flex=profile.flex_minutes?d.int('weekly_flex_'+week,-profile.flex_minutes,profile.flex_minutes,30):0;
    for(const weekday of days){
      const day=week*7+weekday,start=day*DAY+clamp(phase+shift+flex,0,DAY-15),end=start+profile.duration;
      const br=profile.break_minutes??0;
      const first=br?Math.floor((profile.duration-br)/2/15)*15:profile.duration;
      const meta={work_day:day,phone_access:profile.phone_access,critical_on_task:!!profile.critical_on_task,flexible:['flexible','irregular'].includes(profile.type),holidays_free:profile.holidays_free};
      if(!put('work',character.occupation,start,first,meta))throw Error('Work shift overlap');
      if(br&&!put('work',character.occupation,start+first+br,profile.duration-first-br,meta))throw Error('Work shift overlap');
      if(commute){
        if(!put('commute','Travel to work',start-commute,commute,{work_day:day,holidays_free:profile.holidays_free})||
           !put('commute','Travel home',end,commute,{work_day:day,holidays_free:profile.holidays_free}))throw Error('Commute overlap');
      }
      const wake=start-commute-prep;
      if(!put('preparation',breakfast?'Get ready / breakfast':'Get ready',wake,prep,{work_day:day,holidays_free:profile.holidays_free}))throw Error('Preparation overlap');
      workdays.set(day,{start,end,wake,break:br?{start:start+first,duration:br}:null});
    }
  }
  // One sleep per service day (wake prior to the shift, including overnight work).
  // Protected work-day sleep is placed first; off days adapt to the chronotype.
  const ordered=[...workdays.keys(),...Array.from({length:CYCLE_DAYS},(_,i)=>i).filter(i=>!workdays.has(i))];
  for(const day of ordered){
    const shift=workdays.get(day);
    const prev=workdays.get(mod(day-1,CYCLE_DAYS));
    let target=shift?shift.wake:day*DAY+chronotype.wake;
    if(!shift&&prev&&prev.end>(mod(day-1,CYCLE_DAYS)+1)*DAY){
      const prevEnd=day*DAY+(prev.end-(mod(day-1,CYCLE_DAYS)+1)*DAY);
      target=Math.max(target,prevEnd+commute+wind+duration);
    }
    const candidates=[target];for(let delta=15;delta<=720;delta+=15){candidates.push(target-delta);if(!shift)candidates.push(target+delta)}
    const wake=candidates.find(x=>free(x-duration-wind,duration+wind)&&(!shift||x<=shift.wake)&&Math.abs(x-target)<=720);
    if(wake===undefined)throw Error('No compatible sleep window on cycle day '+day);
    put('wind_down','Prepare for sleep',wake-duration-wind,wind,{sleep_day:day});
    put('sleep','Sleep',wake-duration,duration,{sleep_day:day});
    log.push({key:'sleep_window_'+day,desired_wake:target,selected_wake:wake,duration,adaptation:wake-target});
  }
  // Find a free interval inside preferred windows, with optional fallback windows.
  function findSlot(day,dur,windows,key,random=true){
    const candidates=[];
    for(const [a,b] of windows)for(let t=a;t+dur<=b;t+=15){const at=day*DAY+t;if(free(at,dur))candidates.push(at)}
    if(!candidates.length)return null;
    return random?d.pick(key,candidates):candidates[0];
  }
  for(let day=0;day<CYCLE_DAYS;day++){
    const sh=workdays.get(day);
    if(!sh&&breakfast){const len=d.int('breakfast_duration',...rules.routines.breakfast,5),t=findSlot(day,len,[[330,690]],'breakfast_slot');if(t!==null)put('meal','Breakfast',t,len)}
    for(const [label,windows,range] of [['Lunch',[[720,930]],rules.routines.lunch],['Dinner',[[1140,1350]],rules.routines.dinner]]){
      const len=d.int(label+'_duration',...range,15);const preferred=[...windows];
      let t=findSlot(day,len,preferred,label+'_slot');
      if(t===null&&sh?.break&&sh.break.duration>=len)t=findSlot(day,len,[[sh.break.start-day*DAY,sh.break.start-day*DAY+sh.break.duration]],label+'_break_slot');if(t!==null)put('meal',label,t,len);
    }
    if(d.chance('chores_day',45)){const len=d.int('chores_duration',...rules.routines.chores,15),t=findSlot(day,len,[[540,1260]],'chores_slot');if(t!==null)put('chores','Household chores',t,len)}
  }
  const interests=character.preferences?.interests??[],loves=character.preferences?.loves??[];
  const hobbies=[];
  for(const entry of interests)if(!Object.hasOwn(rules.hobbies,entry.id))catalog_gaps.push({kind:'hobby',requested:entry.id,category:'schedule',fallback:'no_reserved_time',missing:'logical'});
  for(const entry of new Map([...interests,...loves].filter(x=>rules.hobbies[x.id]).map(x=>[x.id,x])).values()){
    const h=rules.hobbies[entry.id],inLove=loves.some(x=>x.id===entry.id);
    const mods={loves:inLove?15:0,initiative:8*center(traits.initiative),discipline:4*center(discipline),social:h.social==='group'?8*center(traits.sociability):h.social==='solo'?-4*center(traits.sociability):0};
    const scheduled=clamp(h.scheduled_probability*100+Object.values(mods).reduce((a,b)=>a+b,0),5,95);
    let commitment=d.pick('hobby_commitment_'+entry.id,['passive','occasional','regular','scheduled'],[(100-scheduled)*.2,(100-scheduled)*.45,(100-scheduled)*.35,scheduled],mods);
    const frequency=d.int('hobby_frequency_'+entry.id,...h.frequency);
    const minutes=d.int('hobby_duration_'+entry.id,...h.duration,15);
    const booked=[];const practice_type=h.class_probability&&d.chance('hobby_class_'+entry.id,100*h.class_probability)?'class':'practice';
    if(commitment==='scheduled'){
      for(let week=0;week<3;week++){
        const choices=[...h.days];let count=0;
        while(choices.length&&count<frequency){
          const wd=d.pick('hobby_day_'+entry.id,choices);choices.splice(choices.indexOf(wd),1);
          const day=week*7+wd,t=findSlot(day,minutes,h.windows,'hobby_slot_'+entry.id);
          if(t!==null){const e=put('hobby',entry.label,t,minutes,{hobby_id:entry.id,social:h.social,practice_type});if(e){booked.push(e.id);count++}}
        }
      }
      if(!booked.length)commitment='occasional';
    }
    hobbies.push({id:entry.id,label:entry.label,commitment,practice_type,frequency_per_week:frequency,minutes,booked_event_ids:booked});
  }
  events.sort((a,b)=>a.start-b.start);
  const result={version:rules.version,seed,cycle_days:CYCLE_DAYS,epoch:EPOCH,calendar:'game-local wall clock (UTC arithmetic)',discipline,routine_traits:{curiosity:traits.curiosity??3,initiative:traits.initiative??3},work:{profile:profile.id,type:profile.type,holidays_free:profile.holidays_free,phone_access:profile.phone_access,remote,commute_minutes:commute,start_variation_minutes:shift},sleep:{chronotype:chronotype.id,preferred_wake:clock(chronotype.wake),duration_minutes:duration,preparation_minutes:prep,wind_down_minutes:wind},hobbies,events,generation_log:log,catalog_gaps};
  const issues=validateSchedule(result);if(issues.length)throw Error(issues.join('; '));return result;
}
// Convert cyclic baseline into date-specific absolute events. Event IDs include cycle occurrence.
export function baselineOccurrences(schedule,fromDay,toDay){
  const first=Math.floor(fromDay/CYCLE_DAYS)-1,last=Math.floor(toDay/CYCLE_DAYS)+1,result=[];
  for(let cycle=first;cycle<=last;cycle++)for(const event of schedule.events){
    const start=cycle*CYCLE+event.start,end=start+event.duration;
    if(start>=toDay*DAY||end<=fromDay*DAY)continue;
    let workDate=null;if(event.work_day!==undefined){
      let wd=cycle*CYCLE_DAYS+event.work_day;
      while(wd-Math.floor(start/DAY)>1)wd-=CYCLE_DAYS;
      while(Math.floor(start/DAY)-wd>1)wd+=CYCLE_DAYS;
      workDate=dateAt(wd);
    }
    result.push({...event,id:event.id+'@'+cycle,baseline_id:event.id,start,end,work_date:workDate});
  }
  return result.sort((a,b)=>a.start-b.start);
}
export function getBaselineDay(schedule,date){const i=dateIndex(date);return baselineOccurrences(schedule,i,i+1)}
