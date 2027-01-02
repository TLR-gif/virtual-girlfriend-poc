import {createCalendar,appointmentEvent,evaluateAppointmentResponse,validateCalendar,gameISO,gameMinute} from './appointments.mjs';
import {generate} from './generator.mjs';
import {categories,vocabulary,selectQuickSituation} from '../appearance-engine/context.mjs';
import {createAppearanceState,generateAppearance} from '../appearance-engine/appearance.mjs';
import {resolveStoryAppearance} from '../appearance-engine/story.mjs';
import {createGapLog,readGapLog,persistGapLog,exportGapLog,recordGap} from '../appearance-engine/gaps.mjs';
import {generateSchedule,validateSchedule,getBaselineDay,dateAt,dateIndex,DAY,clock} from './schedule.mjs';
import {createState,setMeters,actualDay,currentActivity,availability,evaluateDecision,applyDecision,spontaneousProposal} from './state.mjs';
const $=id=>document.getElementById(id);
const [catalog,rules,wardrobeData]=await Promise.all(['catalogs.json','schedule-rules.json','../appearance-engine/wardrobe-data.json'].map(async path=>{const r=await fetch(path);if(!r.ok)throw Error('Cannot load '+path);return r.json()}));
let calendar=createCalendar(),data,state,week=0,sequence=0,latest=null,appearanceState,gameContext=null,sceneSequence=0;
const appearanceSession=crypto.randomUUID?.()??String(Date.now());
const localStore=()=>{try{return globalThis.localStorage}catch{return null}};
const meterKeys=['engagement','rapport','sexual_attraction','romantic_interest'];
const title=s=>String(s??'').replaceAll('_',' ').replace(/([a-z])([A-Z])/g,'$1 $2').replace(/^./,x=>x.toUpperCase());
const put=(el,text)=>el.textContent=String(text??'—');
const element=(tag,text,cls)=>{const el=document.createElement(tag);if(text!==undefined)put(el,text);if(cls)el.className=cls;return el};
const error=e=>{put($('status'),e.message??e);$('status').classList.add('error')};
const okay=t=>{put($('status'),t);$('status').classList.remove('error')};
const date=()=>$('date').value;const minute=id=>{const v=$(id).value.split(':').map(Number);return v[0]*60+v[1]};
const character=()=>data.character;
const schedule=()=>character().schedule;
const meterValues=()=>Object.fromEntries(meterKeys.map(k=>[k,Number($(k).value)]));
const json=x=>JSON.stringify(x,null,2);
function table(container,headers,rows){const t=element('table'),head=element('tr');headers.forEach(h=>head.append(element('th',h)));t.append(head);rows.forEach(row=>{const tr=element('tr');row.forEach(v=>tr.append(element('td',v)));t.append(tr)});container.replaceChildren(t)}
function dl(el,entries){el.replaceChildren();for(const [k,v] of entries){el.append(element('dt',title(k)),element('dd',v))}}
for(const k of meterKeys){const label=element('label'),name=element('span',title(k)+' · 50'),input=element('input');input.type='range';input.min=0;input.max=100;input.value=50;input.id=k;input.oninput=()=>{put(name,title(k)+' · '+input.value);if(state)setMeters(state,meterValues())};label.append(name,input);$('meters').append(label)}
function initialize(next,importedState=null){
 if(!next?.character||!next.character.personality||!next.character.occupation)throw Error('Unsupported character file');
 const c=next.character;if(!c.age||c.age<18||!['female','male'].includes(c.gender))throw Error('Invalid adult character');
 if(c.personality.discipline===undefined){c.personality.discipline=3;c.personality_labels??={};c.personality_labels.discipline='Balanced (import default)'}
 if(!c.schedule)c.schedule=generateSchedule(c,rules,next.seed??1);
 const issues=validateSchedule(c.schedule);if(issues.length)throw Error(issues[0]);
 if(c.schedule.version!==rules.version)throw Error('Unsupported schedule version');
 appearanceState=next.appearance_state?.schema==='vg-appearance-state-1'?next.appearance_state:createAppearanceState();appearanceState.gaps=readGapLog(localStore());for(const gap of c.schedule.catalog_gaps??[])recordGap(appearanceState.gaps,gap,'schedule-'+(next.seed??1));persistGapLog(appearanceState.gaps,localStore());
 gameContext=null;sceneSequence=0;$('interpreterJSON').value='';$('sceneDescription').textContent='No interaction selected.';
 calendar=next.appointment_calendar?validateCalendar(next.appointment_calendar):createCalendar();data=next;state=importedState??createState(next.seed??1,meterValues());if(!state.natural||!state.decisions||!state.overrides||!Array.isArray(state.added))throw Error('Unsupported test state');
 for(const k of meterKeys)if(Number.isFinite(state.meters[k]))$(k).value=state.meters[k];for(const k of meterKeys)$(k).oninput()
 week=Math.floor(dateIndex(date())/7);sequence=Object.keys(state.decisions).length;latest=null;$('disciplineTest').value='original';$('export').disabled=false;$('reset').disabled=false;$('apply').disabled=true;$('profile').classList.remove('hidden');
 put($('decisionResult'),'No decision rolled yet.');put($('decisionTrace'),'');render();renderAppearance();okay('Character loaded · baseline validated');
}
$('settings').onsubmit=e=>{e.preventDefault();try{const opts=Object.fromEntries(new FormData(e.target));for(const k of ['seed','minAge','maxAge'])opts[k]=Number(opts[k]);initialize(generate(catalog,{...opts,scheduleRules:rules}))}catch(e){error(e)}};
$('random').onclick=()=>{$('settings').elements.seed.value=crypto.getRandomValues(new Uint32Array(1))[0];$('settings').requestSubmit()};
$('import').onchange=async e=>{try{const f=e.target.files[0];if(!f)return;const x=JSON.parse(await f.text());initialize(x.character?x:{seed:1,character:x},x.test_state??null)}catch(e){error(e)}finally{e.target.value=''}};
$('export').onclick=()=>{const blob=new Blob([json({...data,test_state:state,appointment_calendar:calendar,appearance_state:appearanceState,current_appearance:appearanceState?.current})],{type:'application/json'}),a=element('a');a.href=URL.createObjectURL(blob);a.download='character-'+data.seed+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000)};
$('reset').onclick=()=>{state=createState(data.seed,meterValues());calendar=createCalendar();latest=null;sequence=0;$('apply').disabled=true;put($('decisionResult'),'Test state reset.');put($('decisionTrace'),'');renderAgenda();refreshLogs();okay('Test state reset; baseline preserved')};
for(const tab of document.querySelectorAll('[data-tab]'))tab.onclick=()=>{for(const x of document.querySelectorAll('[data-tab]')){const on=x===tab;x.setAttribute('aria-selected',on);$(x.dataset.tab).classList.toggle('hidden',!on)}if(data){renderAgenda();refreshLogs()}};
function render(){
 const c=character();put($('name'),c.name+', '+c.age);put($('subtitle'),title(c.gender)+' · '+c.occupation+' · '+title(data.mode??'imported'));put($('discipline'),'Discipline '+c.personality.discipline+'/5');
 dl($('physical'),[['Occupation',c.occupation],...Object.entries(c.physical??{}).map(([k,v])=>[k,v])]);
 $('traits').replaceChildren();for(const [k,v] of Object.entries(c.personality)){const bar=element('progress');bar.max=5;bar.value=v;const row=element('div',undefined,'trait');row.append(element('span',title(k)+' '+v),bar,element('span',c.personality_labels?.[k]??''));$('traits').append(row)}
 dl($('relation'),[['Relationship',c.relationship?.label??c.relationship],['Known for',c.known_for?.label],['General outfit',c.general_outfit_style?.style],['Peculiarity',c.peculiarity]]);
 $('preferences').replaceChildren();for(const [k,items] of Object.entries(c.preferences??{})){ $('preferences').append(element('h3',title(k)),element('p',items.map(x=>typeof x==='string'?x:x.label+' ('+x.secretiveness+')').join(' · ')))}
 renderAgenda();refreshLogs();
}
function renderAgenda(){
 if(!data)return;
 const s=schedule(),day=dateIndex(date()),first=week*7;
 $('holiday').checked=state.holidays.includes(date());
 put($('weekLabel'),dateAt(first)+' — '+dateAt(first+6));
 put($('scheduleSummary'),title(s.work.type)+' · '+(s.work.remote?'Remote':s.work.commute_minutes+' min commute')+' · '+title(s.sleep.chronotype)+' · '+(s.sleep.duration_minutes/60)+' h sleep');
 const act=currentActivity(s,state,rules,date(),minute('time'),{calendar,actorId:'character'}),avail=availability(act);
 const context=act.label+' · '+title(avail.availability)+' availability · attention '+avail.attention+'%';
 put($('current'),date()+' '+$('time').value+' — '+context);put($('decisionActivity'),context);
 const cal=$('calendar');cal.replaceChildren(element('div','Time','heading'));
 for(let i=0;i<7;i++)cal.append(element('div',new Date(dateAt(first+i)+'T00:00:00Z').toLocaleDateString('en',{weekday:'short',day:'numeric',month:'short',timeZone:'UTC'}),'heading'));
 const hours=element('div',undefined,'hours');for(let h=0;h<24;h++){const x=element('div',clock(h*60),'time');x.style.top=(h*30+6)+'px';hours.append(x)}cal.append(hours);
 const get=d=>$('view').value==='actual'?actualDay(s,state,rules,dateAt(d),{calendar,actorId:'character'}):getBaselineDay(s,dateAt(d));
 for(let i=0;i<7;i++){
   const d=first+i,box=element('div',undefined,'day'+(d===day?' selected':''));for(const e of get(d)){const start=Math.max(e.start,d*DAY)-d*DAY,end=Math.min(e.end,(d+1)*DAY)-d*DAY;const event=element('div',undefined,'event '+e.kind+' '+(e.status??''));event.style.top=(start/2)+'px';event.style.height=Math.max(2,(end-start)/2)+'px';event.title=clock(start)+'–'+(end===DAY?'24:00':clock(end))+' '+e.label+(e.status?' · '+e.status:'');event.append(element('b',clock(start)+' '+e.label));box.append(event)}cal.append(box);
 }
 table($('hobbies'),['Activity','Commitment','Target / week','Duration','Booked / 3 weeks'],s.hobbies.map(h=>[h.label,title(h.commitment)+(h.practice_type==='class'?' · class':''),h.frequency_per_week,h.minutes+' min',h.booked_event_ids.length]));
 renderAppointments();
 table($('daylist'),['Start','End','Activity','State'],get(day).map(e=>[clock(Math.max(e.start,day*DAY)),e.end>=(day+1)*DAY?'24:00':clock(e.end),e.label,title(e.status??'baseline')]));
}
$('date').onchange=()=>{week=Math.floor(dateIndex(date())/7);renderAgenda()};$('time').onchange=renderAgenda;$('view').onchange=renderAgenda;
$('prevWeek').onclick=()=>{week--;renderAgenda()};$('nextWeek').onclick=()=>{week++;renderAgenda()};$('thisWeek').onclick=()=>{week=Math.floor(dateIndex(date())/7);renderAgenda()};
$('holiday').onchange=()=>{const d=date();if(Object.keys(state.overrides).length||state.added.length||Object.keys(calendar.appointments).length){$('holiday').checked=state.holidays.includes(d);error(new Error('Reset test state before changing holidays after an applied plan change.'));return}state.holidays=state.holidays.filter(x=>x!==d);if($('holiday').checked)state.holidays.push(d); // explicitly reset natural test outcomes on calendar change
 state.natural={};state.decisions={};state.event_log=[];latest=null;$('apply').disabled=true;put($('decisionResult'),'Holiday calendar changed. Previous decisions cleared.');put($('decisionTrace'),'');renderAgenda();refreshLogs();okay('Holiday calendar updated; natural events recalculated with same seeds')};
$('action').onchange=()=>$('rescheduleFields').classList.toggle('hidden',$('action').value!=='reschedule');
function showDecision(x){latest=x.id;put($('decisionResult'),title(x.outcome)+' · '+(x.probability??0).toFixed(1)+'%'+(x.modifiers?'\nDiscipline '+x.modifiers.discipline+' · resistance '+x.modifiers.resistance+' · motivation '+x.modifiers.motivation.toFixed(1):''));put($('decisionTrace'),json(x));$('apply').disabled=!x.accepted||x.applied||!['meet','reschedule'].includes(x.proposal?.action);refreshLogs()}
function testCharacter(){const c=character();return $('disciplineTest').value==='original'?c:{...c,personality:{...c.personality,discipline:Number($('disciplineTest').value)}}}
$('roll').onclick=()=>{try{setMeters(state,meterValues());const p={id:'tester-'+(++sequence),date:date(),minute:minute('time'),action:$('action').value,duration:Number($('length').value),context:{critical_task:$('critical').checked,can_leave:!$('cannotLeave').checked}};if(p.action==='reschedule'){p.new_date=$('newDate').value;p.new_minute=minute('newTime')}showDecision(evaluateDecision(testCharacter(),schedule(),state,rules,p))}catch(e){error(e)}};
$('spontaneous').onclick=()=>{try{setMeters(state,meterValues());showDecision(spontaneousProposal(testCharacter(),schedule(),state,rules,{date:date(),minute:minute('time')}))}catch(e){error(e)}};
$('apply').onclick=()=>{try{showDecision(applyDecision(schedule(),state,rules,latest,{calendar,actorId:'character'}));$('view').value='actual';renderAgenda()}catch(e){error(e)}};
function refreshLogs(){if(!data)return;put($('characterLog'),json(data.creation_log??[]));put($('scheduleLog'),json(schedule().generation_log));put($('stateLog'),json(state));put($('json'),json({...data,test_state:state,appointment_calendar:calendar,appearance_state:appearanceState,current_appearance:appearanceState?.current}))}
$('batch').onclick=async()=>{const b=$('batch'),withSchedules=$('batchSchedules').checked;b.disabled=true;const counts={},errors=[];try{for(const mode of ['quick','story']){counts[mode]={};for(let seed=1;seed<=1000;seed++){try{const x=generate(catalog,{seed,mode,scheduleRules:withSchedules?rules:null});const group=x.creation_log.find(x=>x.key==='category').selected;counts[mode][group]=(counts[mode][group]??0)+1}catch(e){errors.push({mode,seed,error:e.message})}if(seed%25===0){put($('batchStatus'),mode+' · '+seed+'/1000');await new Promise(r=>setTimeout(r,0))}}}put($('batchResult'),json({counts,errors}));put($('batchStatus'),'Finished · '+errors.length+' errors')}finally{b.disabled=false}};
function options(id,values,selected){$(id).replaceChildren(...values.map(v=>{const o=element('option',title(v));o.value=v;return o}));$(id).value=selected}
options('appearanceCategory',Object.keys(categories),'casual');options('alternativeCategory',['none',...Object.keys(categories)],'none');
for(const k of ['environment','temperature','protection','channel','posture','expression','gaze'])options(k,vocabulary[k],'unknown');
function saveJSON(value,name){const blob=new Blob([json(value)],{type:'application/json'}),a=element('a');a.href=URL.createObjectURL(blob);a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000)}
function renderAppearance(){
 const a=appearanceState?.current;$('exportAppearance').disabled=!a;
 put($('appearanceResult'),a?a.selection.reference+' · '+title(a.selection.resolution)+' · '+title(a.presentation.level)+' · revision '+a.revision:'No current appearance.');
 table($('garmentList'),['Garment','Type','State'],(a?.wardrobe.items??[]).map(i=>[i.description,title(i.type),title(i.status)+' / '+title(i.condition)]));
 put($('appearanceTrace'),a?json({ai:a.ai,log:a.generation_log,context:a.context}):'');
 table($('gapsList'),['Kind','Requested','Fallback','Missing','Count'],(appearanceState?.gaps.entries??[]).map(g=>[title(g.kind),title(g.requested),title(g.fallback),title(g.missing),g.count]));
}
$('quickScene').onclick=()=>{try{const result=selectQuickSituation(catalog,character(),{seed:(data.seed+ ++sceneSequence)>>>0,interaction:data.interaction??'any'});gameContext=result.context;put($('sceneDescription'),result.scene?.description??'No compatible predefined scene; generic fallback.');$('appearanceCategory').value=gameContext.category in categories?gameContext.category:'casual';$('channel').value=gameContext.channel;okay('Quick Game context selected; profile unchanged')}catch(e){error(e)}};
$('useStory').onclick=()=>{gameContext=null;put($('sceneDescription'),'Story Mode: use the context controls or interpreter JSON.');okay('Story context enabled')};
function storyContext(){const raw=$('interpreterJSON').value.trim();if(raw)return raw;return {category:$('unknownCategory').value.trim()||$('appearanceCategory').value,alternative_category:$('alternativeCategory').value,...Object.fromEntries(['environment','temperature','protection','channel','posture','expression','gaze'].map(k=>[k,$(k).value]))}}
let appearanceEvent=0;
async function rollAppearance(change='none'){
 try{const event={seed:data.seed,event_id:'lab-'+appearanceSession+'-'+(++appearanceEvent),event_type:change==='none'?'new_interaction':'appearance_change',change,meters:meterValues()};const result=gameContext?generateAppearance(catalog,wardrobeData,character(),appearanceState,{...event,context:gameContext}):await resolveStoryAppearance(catalog,wardrobeData,character(),appearanceState,event,{response:storyContext()});appearanceState=result.state;persistGapLog(appearanceState.gaps,localStore());renderAppearance();refreshLogs();okay('Appearance resolved; profile unchanged')}catch(e){error(e)}
}
$('appearanceRoll').onclick=()=>rollAppearance();$('appearanceChange').onclick=()=>rollAppearance('outfit');$('groomChange').onclick=()=>rollAppearance('grooming');
$('exportAppearance').onclick=()=>saveJSON({character:character(),current_appearance:appearanceState.current},'character-appearance-'+data.seed+'.json');
$('exportGaps').onclick=()=>saveJSON(exportGapLog(appearanceState.gaps),'catalog-gaps.json');
$('clearGaps').onclick=()=>{appearanceState.gaps=createGapLog();persistGapLog(appearanceState.gaps,localStore());renderAppearance();refreshLogs()};
// Appointment controls reuse the existing weekly calendar and export.
const apId=()=>crypto.randomUUID?.()??('ap-'+Date.now()+'-'+Math.random().toString(36).slice(2));
function apEnv(){return {now:gameMinute(date()+'T'+$('time').value),rules,actors:{player:{},character:{profile:testCharacter(),schedule:schedule(),runtime:state}},routeFeasible:()=>true,canDisplace:(_,e)=>$('apDisplace').checked&&e.critical_on_task!==true,isAtLocation:()=>true,canStartEncounter:()=>true}}
function apTerms(){const start=gameMinute($('apDate').value+'T'+$('apTime').value),duration=Number($('apDuration').value),travel=Number($('apTravel').value);return {start,end:start+duration,location:{cityId:'lab-city',placeId:'lab-place',label:$('apPlace').value},travel:{player:{before:travel,after:travel},character:{before:travel,after:travel}}}}
function apApply(event){try{const result=appointmentEvent(calendar,{id:apId(),...event},apEnv());calendar=result.calendar;$('view').value='actual';put($('apFeedback'),json(result.effects));renderAgenda();refreshLogs()}catch(e){put($('apFeedback'),e.message);error(e)}}
function apRespond(a,actor){try{if(actor==='character'){setMeters(state,meterValues());const decision=evaluateAppointmentResponse(calendar,a.id,actor,apEnv(),'decision:'+a.id+':'+a.history.length+':'+actor);if(decision.outcome==='unavailable'){put($('apFeedback'),'Character cannot reply yet');return}if(!decision.accepted){apApply({type:'reject',appointmentId:a.id,actorId:actor});return}}apApply({type:'accept',appointmentId:a.id,actorId:actor})}catch(e){put($('apFeedback'),e.message);error(e)}}
function renderAppointments(){
 const box=$('apList');box.replaceChildren();
 for(const a of Object.values(calendar.appointments)){
  const row=element('div',undefined,'actions'),term=a.pending?.terms??a.terms;row.append(element('b',gameISO(term.start)+' · '+term.location.label+' · '+a.status+(a.pending?' (modification pending)':'')));
  const button=(label,fn)=>{const b=element('button',label);b.onclick=fn;row.append(b)};
  const action=(type,actorId,extra={})=>apApply({type,appointmentId:a.id,actorId,...extra});
  if(a.status==='proposed'||a.pending){for(const id of a.participants.filter(x=>!(a.pending??a).accepted.includes(x))){button('Accept as '+id,()=>apRespond(a,id));button('Reject as '+id,()=>action('reject',id))}}
  if(['proposed','confirmed'].includes(a.status)){button('Propose change',()=>action('modify','player',{terms:apTerms()}));}
  if(['proposed','confirmed','travelling'].includes(a.status))button('Cancel',()=>action('cancel','player'));
  if(['confirmed','travelling'].includes(a.status)){for(const id of a.participants.filter(x=>!Object.hasOwn(a.arrivals,x)))button('Simulate arrival: '+id,()=>action('arrive',id));button('Start encounter',()=>action('start','player'))}
  if(a.status==='in_progress'){button('Extend 30 min',()=>action('extend','player',{end:a.terms.end+30}));button('Finish encounter',()=>action('finish','player'));}
  box.append(row);
 }
}
$('apPropose').onclick=()=>apApply({type:'propose',appointmentId:apId(),actorId:$('apProposer').value,participants:['player','character'],terms:apTerms()});
$('apTick').onclick=()=>apApply({type:'tick'});
$('settings').requestSubmit();
if(location.hash==='#appearance')document.querySelector('[data-tab="appearance"]').click();

