import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {generate} from './generator.mjs';
import {selectQuickSituation} from '../appearance-engine/context.mjs';
import {generateSchedule,validateSchedule,getBaselineDay,dateAt,DAY} from './schedule.mjs';
import {createState,actualDay,evaluateDecision,applyDecision,availability,setMeters,spontaneousProposal} from './state.mjs';
const catalog=JSON.parse(readFileSync(new URL('./catalogs.json',import.meta.url)));
const rules=JSON.parse(readFileSync(new URL('./schedule-rules.json',import.meta.url)));
const count=Number(process.env.SAMPLES??10000), summary={};
for(const mode of ['quick','story']){
 const groups={},discipline=[0,0,0,0,0];
 for(let seed=1;seed<=count;seed++){
  const gender=seed%2?'female':'male',interaction=seed%3===0?'Chat':seed%3===1?'In Person':'any';
  const x=generate(catalog,{seed,mode,gender,interaction,minAge:18,maxAge:35}),c=x.character;
  const cat=x.creation_log.find(x=>x.key==='category').selected;groups[cat]=(groups[cat]??0)+1;discipline[c.personality.discipline-1]++;
  assert(c.age>=18&&c.age<=35);assert.equal(c.gender,gender);assert.equal(Object.keys(c.personality).length,13);
  assert(!('facialHair' in c.physical)||gender==='male');assert(!('breastSize' in c.physical)||gender==='female');
  for(const list of Object.values(c.preferences)){assert(list.length>=3&&list.length<=7);assert.equal(new Set(list.map(x=>x.id)).size,list.length)}
  assert(!('initial_situation' in c));assert(!('situation_wardrobe' in c));
  assert(['U',gender==='male'?'M':'F'].includes(c.general_outfit_style.outfit.gender));
  if(mode==='quick'){
   const q=selectQuickSituation(catalog,c,{seed,interaction});
   if(q.scene){const scene=catalog.game.situations.find(s=>s.id===q.scene.id);
   assert(scene.compatible_relationships.some(r=>r.relationship===c.relationship.id&&c.known_for.minutes>=(r.min_acquaintance_minutes??0)&&c.known_for.minutes<=(r.max_acquaintance_minutes??Infinity)));
   if(interaction!=='any')assert.equal(scene.interaction_type,catalog.character.generation_rules.interaction_type_map[interaction]);}
   else assert(q.unavailable);
  }
  if(cat==='partners')assert(['romantic_partners','spouses'].includes(c.relationship.id));
  if(cat==='strangers')assert.equal(c.relationship.id,'strangers');
  if(mode==='story'&&cat==='other')assert(!['romantic_partners','spouses','strangers'].includes(c.relationship.id));
 }
 const expected=mode==='quick'?{friends:.2,strangers:.2,acquaintances:.2,partners:.2,other:.2}:{strangers:.9,other:.09,partners:.01};
 for(const [key,p] of Object.entries(expected))assert(Math.abs(groups[key]/count-p)<Math.max(.015,5*Math.sqrt(p*(1-p)/count)),key);
 summary[mode]={count,groups,discipline};
}
const meters={engagement:100,rapport:100,sexual_attraction:100,romantic_interest:100};
let agendaCount=0,actualDays=0;
for(let i=0;i<catalog.occupations.length*10;i++){
 const c=generate(catalog,{seed:i}).character;c.occupation=catalog.occupations[i%catalog.occupations.length];
 const s=generateSchedule(c,rules,i);assert.deepEqual(validateSchedule(s),[]);agendaCount++;
 const state=createState(i,meters,['2027-01-04']);
 for(let d=-1;d<22;d++){
  const events=actualDay(s,state,rules,dateAt(d));
  for(let j=1;j<events.length;j++)assert(events[j-1].end<=events[j].start,JSON.stringify({occupation:c.occupation,seed:i,d,events:[events[j-1],events[j]]}));
  assert.deepEqual(actualDay(s,state,rules,dateAt(d)),events);
  actualDays++;
 }
 if(s.work.holidays_free)assert(!actualDay(s,state,rules,'2027-01-04').some(e=>e.work_date==='2027-01-04'&&e.kind==='work'));
}
const a=generate(catalog,{seed:123,scheduleRules:rules}),b=generate(catalog,{seed:123,scheduleRules:rules});assert.deepEqual(a,b);
const c=a.character,s=c.schedule,state=createState(123,meters);
const day='2027-01-04',work=actualDay(s,state,rules,day).find(e=>e.kind==='work');
const start=work?Math.max(0,work.start):720; // day zero
const proposal={id:'work-1',action:'message',date:day,minute:Math.floor(start),context:{}};
const low=evaluateDecision({...c,personality:{...c.personality,discipline:1}},s,state,rules,proposal);
const high=evaluateDecision({...c,personality:{...c.personality,discipline:5}},s,state,rules,{...proposal,id:'work-2'});
assert(low.probability>=high.probability);
assert.deepEqual(evaluateDecision(c,s,state,rules,proposal),low);
const blocked=evaluateDecision(c,s,state,rules,{...proposal,id:'blocked',context:{critical_task:true}});assert.equal(blocked.probability,0);assert.equal(blocked.accepted,false);
const immutable=JSON.stringify(s);
const state2=createState(555,meters);
let placed=false;
for(let m=0;m<DAY-60;m+=15){if(actualDay(s,state2,rules,day).some(e=>e.start<m+60&&m<e.end))continue;const decision=evaluateDecision(c,s,state2,rules,{id:'meet-'+m,action:'meet',date:day,minute:m,duration:60});if(decision.accepted){applyDecision(s,state2,rules,decision.id);assert.equal(decision.outcome,'applied');assert(actualDay(s,state2,rules,day).some(e=>e.kind==='meeting'));assert.deepEqual(applyDecision(s,state2,rules,decision.id),decision);placed=true;break}}
assert(placed);assert.equal(JSON.stringify(s),immutable);
assert.equal(availability({kind:'sleep'}).phone_possible,false);
assert.equal(availability({kind:'work',phone_access:'none'}).phone_possible,false);
assert.throws(()=>setMeters(state,{engagement:101}));
assert.deepEqual(actualDay(s,JSON.parse(JSON.stringify(state2)),rules,day),actualDay(s,state2,rules,day));
const unknown=generate(catalog,{seed:99}).character;unknown.occupation='Uncatalogued occupation';unknown.preferences.interests.push({id:'new_hobby',label:'New hobby'});const provisional=generateSchedule(unknown,rules,99);assert.deepEqual(validateSchedule(provisional),[]);assert(provisional.catalog_gaps.some(g=>g.kind==='occupation'));assert(provisional.catalog_gaps.some(g=>g.kind==='hobby'));
console.log(JSON.stringify({summary,agendaCount,actualDays,determinism:'pass',decisionChecks:'pass',errors:0},null,2));

