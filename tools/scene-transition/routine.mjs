import {actualDay, availability} from '../character-engine/state.mjs';
import {DAY,dateAt,dateIndex} from '../character-engine/schedule.mjs';
import {dice,hashSeed} from '../character-engine/dice.mjs';
export const DAY_SECONDS=DAY*60;
export const toTime=(date,minute=0,second=0)=>{
  if(!Number.isInteger(minute)||minute<0||minute>=DAY||!Number.isInteger(second)||second<0||second>=60)throw Error('Invalid clock');
  return dateIndex(date)*DAY_SECONDS+minute*60+second;
};
export function formatTime(t){
  if(!Number.isSafeInteger(t))throw Error('Invalid seconds');
  const day=Math.floor(t/DAY_SECONDS),s=t-day*DAY_SECONDS;
  return dateAt(day)+' '+[Math.floor(s/3600),Math.floor(s%3600/60),s%60].map(x=>String(x).padStart(2,'0')).join(':');
}
// Editorial defaults, not demographic estimates. External activity slots already
// come from the existing schedule engine; free intervals stay at the prior anchor.
export const FREE_ACTIVITIES=[
 {id:'rest',label:'Resting',min:20,max:90,weight:5,room:'living_room',interests:[]},
 {id:'watch_tv',label:'Watching TV',min:30,max:120,weight:5,room:'living_room',interests:['cinema','science_fiction']},
 {id:'read',label:'Reading',min:20,max:90,weight:3,room:'living_room',interests:['literature','romance_novels','history']},
 {id:'music',label:'Listening to music',min:15,max:75,weight:3,room:'living_room',interests:['music','singing']},
 {id:'games',label:'Playing games',min:25,max:90,weight:2,room:'living_room',interests:['video_games','board_games','chess']},
 {id:'creative',label:'Creative hobby',min:30,max:90,weight:1,room:'living_room',interests:['painting','drawing','writing','knitting','sewing']},
 {id:'phone',label:'Browsing phone',min:10,max:40,weight:4,room:'living_room',interests:['technology']},
 {id:'personal_care',label:'Personal care',min:10,max:30,weight:1,room:'bathroom',interests:['fashion']},
 {id:'cook',label:'Preparing food',min:15,max:45,weight:1,room:'kitchen',interests:['cooking','baking']}
];
const homeHobbies=new Set(['baking','board_games','calligraphy','chess','collecting','cooking','drawing','gardening','knitting','language_learning','literature','meditation','model_building','music','painting','philosophy','romance_novels','science_fiction','sewing','singing','stamp_collecting','video_games','writing']);
const venueTypes={fitness:'gym',dance:'dance_studio',cycling:'park',running:'park',hiking:'park',nature_watching:'park',cinema:'cinema',theatre:'theatre',food_and_wine:'restaurant',sports:'sports_center',photography:'park'};
export function locationFor(characterId,character,event){
 const home=(room)=>({key:'home:'+characterId,kind:'home',room,cityId:null,placeId:null,roomId:null});
 if(event.kind==='work')return character.schedule.work.remote?home('workspace'):{key:'work:'+characterId,kind:'work',room:null,cityId:null,placeId:null,roomId:null};
 if(event.kind==='commute')return {key:'transit:'+event.id,kind:'transit',room:null,cityId:null,placeId:null,roomId:null};
 if(event.kind==='meeting')return event.location??{key:'meeting:'+event.id,kind:'meeting',room:null,cityId:null,placeId:null,roomId:null};
 if(event.kind==='hobby'&&!homeHobbies.has(event.hobby_id))return {key:'hobby:'+characterId+':'+event.hobby_id,kind:'venue',venueType:venueTypes[event.hobby_id]??'hobby',room:null,cityId:null,placeId:null,roomId:null};
 return home(event.room??({sleep:'bedroom',meal:'kitchen',preparation:'bathroom',wind_down:'bedroom',chores:'living_room',hobby:'living_room'}[event.kind]??'living_room'));
}
export function attachMap(location,resolveLocation){
 const mapped=resolveLocation?.({...location});
 // A mapping attaches canonical IDs to an already stable logical key.
 if(!mapped)return {...location};
 return {...location,cityId:mapped.cityId??location.cityId,placeId:mapped.placeId??location.placeId,roomId:mapped.roomId??location.roomId};
}
function fillGap(character,state,characterId,start,end,anchor){
 const key=JSON.stringify([start,end,anchor?.key??null,anchor?.room??null]);
 state.freeSlots??={};
 if(Object.hasOwn(state.freeSlots,key))return state.freeSlots[key];
 const d=dice(hashSeed(state.seed,'free-time-v1',characterId,key));
 const interests=new Set((character.preferences?.interests??[]).map(x=>x.id));
 const initiative=character.personality?.initiative??3,curiosity=character.personality?.curiosity??3;
 const away=anchor&&anchor.kind!=='home';
 const pool=away?[{id:'break',label:'Taking a break',min:15,max:60,weight:1,interests:[]}]:FREE_ACTIVITIES;
 let t=start;const slots=[];
 while(t<end){
  const weights=pool.map(a=>a.weight*(1+2*a.interests.filter(x=>interests.has(x)).length)*(a.id==='creative'?1+0.15*(curiosity-3):a.id==='rest'?1-0.1*(initiative-3):1));
  const a=d.pick('activity@'+t,pool,weights);
  const duration=Math.min(end-t,d.int('duration@'+t,a.min,a.max,5)*60);
  slots.push({id:'free:'+characterId+':'+t,kind:'free',activityId:a.id,label:a.label,start:t,end:t+duration,room:a.room??null,location:away?anchor:null});
  t+=duration;
 }
 state.freeSlots[key]=slots;return slots;
}
// Return complete slot intervals covering [from,to], without simulating every second.
// Dates are game-local and existing date-specific schedule decisions are cached.
export function timeline(character,state,rules,characterId,from,to,{resolveLocation,calendar}={}){
 if(!character.schedule||!state||!Number.isSafeInteger(from)||!Number.isSafeInteger(to)||from>to)throw Error('Invalid simulation range');
 const result=[];
 for(let day=Math.floor(from/DAY_SECONDS);day<=Math.floor(to/DAY_SECONDS);day++){
  const start=day*DAY_SECONDS,end=start+DAY_SECONDS;
  const events=actualDay(character.schedule,state,rules,dateAt(day),{calendar,actorId:characterId}).map(e=>({...e,start:e.start*60,end:e.end*60,activityId:e.kind}));
  let cursor=start,anchor=null;
  for(const [index,e] of events.entries()){
   if(e.start>cursor){
    // Gaps during a work shift remain at work. Other gaps default home,
    // unless a preceding external hobby/meeting has established a location.
    const next=locationFor(characterId,character,e);
    const keep=anchor?.kind==='work'&&next.kind==='work'||anchor?.kind==='venue'||anchor?.kind==='meeting';
    result.push(...fillGap(character,state,characterId,cursor,Math.min(e.start,end),keep?anchor:null));
   }
   if(e.end>cursor){
    const next=events[index+1];
    const loc=e.kind==='meal'&&anchor?.kind==='work'&&next?.kind==='work'?{...anchor,room:'canteen'}:locationFor(characterId,character,e);
    result.push({...e,location:loc});cursor=Math.max(cursor,e.end);anchor=loc;
   }
  }
  if(cursor<end)result.push(...fillGap(character,state,characterId,cursor,end,anchor?.kind==='venue'||anchor?.kind==='meeting'?anchor:null));
 }
 const unique=new Map();
 for(const e of result.filter(e=>e.end>from&&e.start<=to)){
  const location=attachMap(e.location??locationFor(characterId,character,e),resolveLocation);
  const av=availability(e,{driving:e.kind==='commute'});
  unique.set(e.id,{...e,location,availability:{chat:av.availability,attention:av.attention,phonePossible:av.phone_possible,inPerson:e.kind==='sleep'||e.kind==='commute'?'none':e.kind==='work'?'conditional':'possible'}});
 }
 return [...unique.values()].sort((a,b)=>a.start-b.start);
}

