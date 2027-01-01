(function(root,factory){const api=factory();if(typeof module==="object"&&module.exports)module.exports=api;else root.VGWardrobeLabImport=api;})(globalThis,function(){
"use strict";
const obj=x=>x!==null&&typeof x==="object"&&!Array.isArray(x);
const copy=x=>JSON.parse(JSON.stringify(x));
const own=(o,k)=>obj(o)&&Object.hasOwn(o,k)?o[k]:undefined;
function candidates(input){
 let data=input;if(typeof data==="string")data=JSON.parse(data);
 if(!obj(data)&&!Array.isArray(data))throw Error("JSON must contain profiles or a game snapshot");
 if(obj(data.snapshot))data=data.snapshot;else if(obj(data.game)&&data.game.schema==="vg-game-1")data=data.game;
 const result=[];
 function add(raw,role,key,wardrobe){
  if(!obj(raw)||typeof raw.name!=="string"||!raw.name.trim())return;
  const age=Number(raw.age??raw.physical?.age);if(!Number.isInteger(age)||age<18||age>120)return;
  const gender=String(raw.gender??raw.physical?.gender??"").toLowerCase();
  if(!["male","female","m","f"].includes(gender))return;
  const profile={name:raw.name.trim().slice(0,120),age,gender:gender==="m"?"male":gender==="f"?"female":gender,outfit:typeof raw.outfit==="string"?raw.outfit.slice(0,1000):""};
  result.push({key:"import-"+result.length,role:role||"character",sourceId:String(raw.id??key??"").slice(0,120),profile,wardrobe:wardrobe===undefined?undefined:copy(wardrobe)});
 }
 const collection=(values,role,wardrobes)=>{if(Array.isArray(values))values.forEach(p=>add(p,role,p?.id,own(wardrobes,p?.id)));else if(obj(values))Object.entries(values).forEach(([k,p])=>add(p,role,k,own(wardrobes,k)));};
 if(Array.isArray(data))collection(data,"character");
 else if(data.schema==="vg-game-1"||data.player||data.characters||data.players){add(data.player,"player",data.player?.id,own(data.wardrobe,data.player?.id));collection(data.players,"player",data.wardrobe);collection(data.characters,"character",data.wardrobe);}
 else if(obj(data.profile))add(data.profile,data.profile.profile_type||data.role,data.profile.id,data.wardrobe);
 else add(data,data.profile_type,data.id,data.wardrobe);
 if(!result.length)throw Error("No valid adult profiles found (name, age 18–120, gender male/female)");
 return result;
}
function prepare(entry,engine,catalog){
 const profile=copy(entry.profile);let log;let state=engine.empty?engine.empty():{schema:"vg-wardrobe-1",initialized:false,revision:0,items:[],history:[]},note="";
 if(entry.wardrobe!==undefined){try{state=engine.read(entry.wardrobe);if(state.initialized){note="Structured wardrobe copied; source unchanged.";return {profile,state,note,log};}}catch(e){note="Legacy wardrobe not imported: "+e.message+". ";}}
 const outfit=profile.outfit.trim();if(outfit){const matches=catalog.presets.filter(x=>x.outfit.trim().toLowerCase()===outfit.toLowerCase());const p=matches.find(x=>x.status!=="partial");if(p){const run=engine.completePreset(p,{gender:profile.gender,rng:()=>0});state=engine.initialize({},run.items);log=run.log;note+="Initial outfit mapped from catalog and completed with default rules (not live wardrobe).";}else note+="Outfit text not mapped; initialize manually. No garments inferred.";}else note+="No recorded wardrobe; initialize manually or generate a demo outfit.";
 return {profile,state,note,log};
}
return Object.freeze({candidates,prepare});
});
