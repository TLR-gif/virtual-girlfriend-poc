// Seeded, independent streams. No random calls outside the supplied dice.
export function hashSeed(...parts) {
  let h=2166136261;
  for(const ch of JSON.stringify(parts)){h^=ch.charCodeAt(0); h=Math.imul(h,16777619)}
  return h>>>0;
}
export function dice(seed,log=[]) {
  let state=seed>>>0;
  const random=()=>{state=(state+0x6D2B79F5)>>>0;let t=state;t=Math.imul(t^(t>>>15),t|1);t^=t+Math.imul(t^(t>>>7),t|61);return ((t^(t>>>14))>>>0)/4294967296};
  function pick(key,items,weights=items.map(()=>1),modifiers={}) {
    const total=weights.reduce((a,b)=>a+b,0);
    if(!items.length||weights.length!==items.length||weights.some(w=>!Number.isFinite(w)||w<0)||!(total>0))throw Error('Invalid pool: '+key);
    const roll=random()*total;let x=roll,i=0;while(i<items.length-1&&x>=weights[i])x-=weights[i++];
    const label=v=>v?.id??v?.outfit_id??v;
    log.push({key,options:items.map(label),weights,roll,total,selected:label(items[i]),modifiers});return items[i];
  }
  const int=(key,min,max,step=1)=>pick(key,Array.from({length:Math.floor((max-min)/step)+1},(_,i)=>min+i*step));
  const chance=(key,p,modifiers={})=>pick(key,[true,false],[Math.max(0,Math.min(100,p)),100-Math.max(0,Math.min(100,p))],modifiers);
  return {pick,int,chance,random,log};
}
