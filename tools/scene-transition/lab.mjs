import {generate} from '../character-engine/generator.mjs';
import {createState} from '../character-engine/state.mjs';
import {createSceneState,applyEvent} from './engine.mjs';
import {timeline,toTime,formatTime,DAY_SECONDS} from './routine.mjs';
const $=id=>document.getElementById(id);
let state,env,seq=0,last=null;
const fetchJSON=async path=>{const r=await fetch(path);if(!r.ok)throw Error('Cannot load '+path);return r.json()};
const [catalog,rules]=await Promise.all([fetchJSON('../character-engine/catalogs.json'),fetchJSON('../character-engine/schedule-rules.json')]);
const parse=s=>{const [date,time]=s.split('T');const [h,m,ss=0]=time.split(':').map(Number);return toTime(date,h*60+m,ss)};
const inputTime=t=>formatTime(t).replace(' ','T');
const map=loc=>({cityId:'lab-city',placeId:'lab:'+loc.key,roomId:loc.room?'lab:'+loc.key+':'+loc.room:null});
const show=(text,error=false)=>{$('status').textContent=text;$('status').classList.toggle('error',error)};
function cell(row,text){const c=document.createElement('td');c.textContent=text;row.append(c);return c}
function row(parent,values){const r=document.createElement('tr');values.forEach(v=>cell(r,v));parent.append(r);return r}
function render(){
 $('clock').textContent=formatTime(state.now);
 const id=$('contact').value,c=env.characters[id],runtime=env.runtimes[id],t=parse($('at').value),start=Math.floor(t/DAY_SECONDS)*DAY_SECONDS;
 $('profile').textContent=c.name+' · '+c.occupation+' · Discipline '+c.personality.discipline;
 $('routine').replaceChildren();
 const r=timeline(c,structuredClone(runtime),rules,id,start,start+DAY_SECONDS-1,{resolveLocation:$('maps').checked?map:undefined});
 for(const x of r){const tr=row($('routine'),[formatTime(x.start).slice(11,16)+'–'+formatTime(x.end).slice(11,16),x.label,x.location.key+(x.location.room?' / '+x.location.room:''),x.availability.chat]);if(x.start<=t&&t<x.end)tr.classList.add('current')}
 $('scenes').replaceChildren();
 for(const x of [...state.scenes].reverse()){const tr=row($('scenes'),[x.id+' / '+x.encounterId,env.characters[x.characterId].name+' · '+x.channel+' · '+x.context.label+' @ '+x.context.location.key,x.status]);tr.lastElementChild.className=x.status}
 $('history').replaceChildren();
 for(const x of [...state.log].reverse())row($('history'),[x.type,x.action+' · '+x.reason,formatTime(x.at)]);
 $('result').textContent=last?JSON.stringify(last,null,2):'No events';
 $('export').disabled=false;
}
function reset(){
 const seed=Number($('seed').value),mode=$('mode').value,t=parse($('initial').value);
 const ids=mode==='story'?['a','b']:['a'];
 const characters={},runtimes={};
 ids.forEach((id,i)=>{characters[id]=generate(catalog,{seed:seed+i,mode,scheduleRules:rules}).character;runtimes[id]=createState(seed+i)});
 env={characters,runtimes,scheduleRules:rules};
 state=createSceneState(t,mode);seq=0;last=null;
 $('contact').replaceChildren();
 for(const id of ids){const option=document.createElement('option');option.value=id;option.textContent=characters[id].name+' · '+characters[id].occupation;$('contact').append(option)}
 $('at').value=inputTime(t);show('Game ready. Select an interaction and open it.');render();
}
function run(type){
 try{
  const at=parse($('at').value),e={id:'lab-event-'+(++seq),type,at};
  env.mapsReady=$('maps').checked;env.resolveLocation=env.mapsReady?map:undefined;
  if(type==='open')Object.assign(e,{characterId:$('contact').value,channel:$('channel').value});
  if(type==='transition'){const label=$('activity').value.trim(),key=$('location').value.trim();Object.assign(e,{confirmed:true,reason:$('reason').value,context:{activityId:label.toLowerCase().replace(/\s+/g,'_'),label,location:{key,kind:'venue',room:$('room').value.trim()||null,cityId:null,placeId:null,roomId:null}}})}
  const out=applyEvent(state,e,env);state=out.state;env.runtimes=out.runtimes;last=out.result;show(last.action.toUpperCase()+' · '+last.reason+'\nAppearance: '+last.appearance+' · Offscreen slots: '+last.intermediate.length);render();
 }catch(e){show(e.message,true)}
}
$('reset').addEventListener('click',()=>{try{reset()}catch(e){show(e.message,true)}});
document.querySelectorAll('[data-event]').forEach(b=>b.onclick=()=>run(b.dataset.event));
document.querySelectorAll('[data-min]').forEach(b=>b.onclick=()=>{try{$('at').value=inputTime(parse($('at').value)+Number(b.dataset.min)*60);render()}catch(e){show(e.message,true)}});
for(const id of ['at','contact','maps'])$(id).onchange=()=>{try{render()}catch(e){show(e.message,true)}};
$('export').onclick=()=>{const blob=new Blob([JSON.stringify({state,characters:env.characters,runtimes:env.runtimes},null,2)],{type:'application/json'});const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download='scene-transition-lab.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)};
reset();
