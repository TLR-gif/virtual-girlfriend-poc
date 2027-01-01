// Bounded, deduplicated diagnostics. No names, transcript text, location, URLs or player IDs.
const MAX=250,MAX_EVENTS=5000;
const safe=x=>typeof x==='string'&&/^[a-zA-Z0-9_-]{1,100}$/.test(x)?x:'unknown';
export function createGapLog(){return {schema:'vg-catalog-gaps-1',entries:[],seen:[]}}
export function recordGap(log,gap,eventId){
 if(!log||log.schema!=='vg-catalog-gaps-1')throw Error('Invalid gap log');
 const entry={kind:safe(gap.kind),requested:safe(gap.requested),category:safe(gap.category),fallback:safe(gap.fallback),missing:safe(gap.missing)};
 const key=Object.values(entry).join('|'),event=key+'|'+safe(eventId);
 if(log.seen.includes(event))return;
 log.seen.push(event);if(log.seen.length>MAX_EVENTS)log.seen.shift();
 let existing=log.entries.find(e=>e.key===key);
 if(existing){existing.count++;return}
 if(log.entries.length>=MAX)log.entries.shift();
 log.entries.push({key,...entry,count:1});
}
export function readGapLog(storage,key='vg-dev-catalog-gaps-v1'){
 try{const x=JSON.parse(storage?.getItem(key)??'null');if(x?.schema==='vg-catalog-gaps-1'&&Array.isArray(x.entries)&&Array.isArray(x.seen))return {schema:x.schema,entries:x.entries.slice(-MAX),seen:x.seen.slice(-MAX_EVENTS)};}catch{}
 return createGapLog();
}
export function persistGapLog(log,storage,key='vg-dev-catalog-gaps-v1'){try{storage?.setItem(key,JSON.stringify(log));return true}catch{return false}}
export function exportGapLog(log){return {schema:log.schema,entries:log.entries.map(({key,...e})=>e)}}
