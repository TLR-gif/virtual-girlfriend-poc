/* Wardrobe engine 0.1.0 — pure operations; central Game State owns persistence. */
(function(root,factory){const api=factory();if(typeof module==="object"&&module.exports)module.exports=api;else root.VGWardrobe=api;})(globalThis,function(){
"use strict";
const VERSION="0.1.0",SCHEMA="vg-wardrobe-1";
const clone=x=>JSON.parse(JSON.stringify(x));
function check(ok,code,message){if(!ok)throw Object.assign(new Error(message),{code});}
const record=x=>x&&typeof x==="object"&&!Array.isArray(x);
const text=(x,max=200)=>typeof x==="string"&&x.trim().length<=max?x.trim():"";
const identifier=x=>typeof x==="string"&&/^[a-zA-Z0-9][a-zA-Z0-9_-]{0,79}$/.test(x);
const norm=x=>String(x).trim().toLowerCase().replace(/\s+/g," ");
const statuses=["worn","removed","destroyed"], conditions=["intact","wet","dirty","damaged","destroyed"], configs=["normal","open","closed","unfastened","rolled","adjusted"];
const empty=()=>({schema:SCHEMA,initialized:false,revision:0,items:[],history:[]});
function create(catalog){
 check(record(catalog)&&Array.isArray(catalog.assets),"CATALOG","Missing asset catalog");
 const assets=new Map(),aliases=new Map();
 for(const a of catalog.assets){check(identifier(a.id)&&!assets.has(a.id)&&identifier(a.category)&&Number.isFinite(a.z),"CATALOG","Invalid or duplicate asset");assets.set(a.id,clone(a));for(const word of [a.id,...a.aliases||[]]){const k=norm(word);if(!aliases.has(k))aliases.set(k,a.id);else if(aliases.get(k)!==a.id)aliases.set(k,null);}}
 const resolve=type=>aliases.get(norm(type))||null;
 function item(raw){
  check(record(raw)&&identifier(raw.id)&&typeof raw.type==="string"&&text(raw.type,80),"ITEM","Invalid item ID/type");
  const type=resolve(raw.type)||norm(raw.type),asset=assets.get(type);
  const status=raw.status??"worn",condition=raw.condition??(status==="destroyed"?"destroyed":"intact"),configuration=raw.configuration??"normal";
  check(statuses.includes(status)&&conditions.includes(condition)&&configs.includes(configuration)&&((status==="destroyed")===(condition==="destroyed")),"ITEM","Invalid item state");
  const placement=raw.placement??(status==="worn"?"body":"unknown");
  check(typeof placement==="string"&&text(placement,120)&&(status==="worn"?placement==="body":placement!=="body"),"ITEM","Invalid placement");
  return {id:raw.id,type,category:asset?.category||"unknown",description:text(raw.description,200)||text(raw.type,80),status,condition,configuration,placement};
 }
 function read(raw){
  if(raw==null||(record(raw)&&Object.keys(raw).length===0))return empty();
  check(record(raw)&&raw.schema===SCHEMA&&typeof raw.initialized==="boolean"&&Number.isSafeInteger(raw.revision)&&raw.revision>=0&&Array.isArray(raw.items)&&raw.items.length<=80&&Array.isArray(raw.history)&&raw.history.length<=200,"SCHEMA","Unrecognized wardrobe; explicit migration required");
  const out={schema:SCHEMA,initialized:raw.initialized,revision:raw.revision,items:raw.items.map(item),history:clone(raw.history)};
  check(new Set(out.items.map(i=>i.id)).size===out.items.length&&(out.initialized||out.items.length===0),"ITEM","Duplicate IDs or uninitialized items");return out;
 }
 function issues(state,{location=""}={}){
  const worn=state.items.filter(i=>i.status==="worn"),out=[],by=c=>worn.filter(i=>i.category===c);
  for(const category of ["footwear","hosiery","underwear_bottom","underwear_top","bottom","one_piece"]){const list=by(category);if(list.length>1)out.push({severity:"error",code:"DUPLICATE_SLOT",ids:list.map(i=>i.id),message:"Multiple worn items: "+category});}
  const dress=by("one_piece").filter(i=>["dress","nightgown","swimsuit"].includes(i.type)),bottom=by("bottom");
  if(dress.length&&bottom.length)out.push({severity:"error",code:"DRESS_BOTTOM",ids:[...dress,...bottom].map(i=>i.id),message:"One-piece and separate bottom overlap"});
  for(const i of worn){if(!assets.has(i.type))out.push({severity:"warning",code:"UNMAPPED",ids:[i.id],message:"Unmapped type: "+i.type});if(i.type==="coat"&&/bedroom|dormitorio/i.test(location))out.push({severity:"warning",code:"CONTEXT",ids:[i.id],message:"Coat unusual in bedroom"});}
  return out;
 }
 function valid(s,context){const errors=issues(s,context).filter(x=>x.severity==="error");check(!errors.length,"INCOMPATIBLE",errors.map(x=>x.message).join("; "));}
 function log(s,action,id,detail){s.history.push({revision:s.revision+1,action,itemId:id,detail});s.history=s.history.slice(-200);}
 function initialize(raw,items,context={}){
  const s=read(raw);check(!s.initialized,"ALREADY_INITIALIZED","Wardrobe already initialized");check(Array.isArray(items)&&items.length<=80,"ITEM","Invalid initial list");
  s.items=items.map(item);check(new Set(s.items.map(x=>x.id)).size===s.items.length,"ITEM","Duplicate IDs");s.initialized=true;valid(s,context);log(s,"initialize",null,"Initial wardrobe");s.revision++;return s;
 }
 function apply(raw,changes,context={}){
  const s=read(raw);check(s.initialized,"UNINITIALIZED","Initialize wardrobe first");check(Array.isArray(changes)&&changes.length>0&&changes.length<=40,"ACTION","Invalid change batch");
  for(const a of changes){check(record(a)&&typeof a.action==="string","ACTION","Invalid action");const action=a.action;
   if(action==="add"){check(s.items.length<80,"ITEM","Wardrobe full");const n=item(a.item);check(!s.items.some(x=>x.id===n.id),"ITEM","Duplicate item ID");s.items.push(n);log(s,action,n.id,n.description);continue;}
   const i=s.items.find(x=>x.id===a.id);check(i,"UNKNOWN_ITEM","Unknown item ID");check(i.status!=="destroyed","DESTROYED","Destroyed item cannot change");
   switch(action){
    case "wear":check(i.status==="removed","ACTION","Already worn");i.status="worn";i.placement="body";break;
    case "remove":check(i.status==="worn","ACTION","Not worn");i.status="removed";i.placement=text(a.placement,120)||"unknown";break;
    case "configure":check(configs.includes(a.configuration),"ACTION","Invalid configuration");i.configuration=a.configuration;break;
    case "condition":check(conditions.includes(a.condition)&&a.condition!=="destroyed","ACTION","Invalid condition");i.condition=a.condition;break;
    case "destroy":i.status="destroyed";i.condition="destroyed";i.placement=text(a.placement,120)||"unknown";break;
    case "move":check(i.status==="removed"&&text(a.placement,120),"ACTION","Only removed items can move");i.placement=a.placement;break;
    default:check(false,"ACTION","Unknown action");
   }
   Object.assign(i,item(i));log(s,action,i.id,i.description);
  }
  valid(s,context);s.revision++;return s;
 }
 function fromPreset(preset){check(record(preset)&&Array.isArray(preset.asset_ids),"PRESET","Invalid preset");check(preset.status!=="partial","PRESET","Partial outfit requires manual clarification");return preset.asset_ids.map((type,n)=>({id:"item-"+(n+1),type,description:assets.get(type)?.label_es||type}));}
 const templates={casual:[["tshirt","trousers","sneakers"],["shirt","trousers","shoes"]],formal:[["shirt","trousers","jacket","shoes"],["dress","shoes"]],sport:[["tshirt","shorts","sneakers"],["tank","trousers","sneakers"]],home:[["tshirt","trousers","slippers"],["hoodie","trousers","socks"]],beach:[["swim_top","swim_bottom","sandals"],["swim_bottom","tshirt","sandals"]],cold:[["shirt","sweater","trousers","coat","boots","scarf"],["hoodie","trousers","coat","boots"]]};
 function generate({situation="casual",style="",rng=Math.random}={}){const options=templates[situation];check(options,"PRESET","Unknown situation");const pref=style==="dress"&&situation==="formal"?1:style==="classic"&&situation==="casual"?1:null;const r=pref===null?rng():0;check(Number.isFinite(r)&&r>=0&&r<1,"RNG","Invalid random value");return fromPreset({asset_ids:options[pref??Math.floor(r*options.length)]});}
 function commit(store,actor,token,transform){const snap=store.getSnapshot();check(snap.scene?.participants.includes(actor),"ACTOR","Actor not in active scene");const revision=store.getSceneToken();check(token&&token.sceneId===revision.sceneId&&token.sceneRevision===revision.sceneRevision,"STALE_SCENE","Scene revision changed");const state=transform(snap.wardrobe[actor],{location:snap.scene.location});store.setWardrobe(actor,state,token);return state;}
 function wornDescription(raw){return read(raw).items.filter(i=>i.status==="worn").map(i=>({id:i.id,type:i.type,description:i.description,condition:i.condition,configuration:i.configuration}));}
 return Object.freeze({read,initialize,apply,issues,resolve,fromPreset,generate,wornDescription,commitInitial:(store,actor,token,items)=>commit(store,actor,token,(s,c)=>initialize(s,items,c)),commitChanges:(store,actor,token,changes)=>commit(store,actor,token,(s,c)=>apply(s,changes,c)),assets:()=>[...assets.values()].map(clone)});
}
return Object.freeze({VERSION,SCHEMA,create,empty,configs,conditions});
});
