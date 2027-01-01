/* Wardrobe engine 0.5.0 — pure operations; central Game State owns persistence. */
(function(root,factory){const api=factory(typeof module==="object"&&module.exports?require("../data/wardrobe-rules.json"):null);if(typeof module==="object"&&module.exports)module.exports=api;else root.VGWardrobe=api;})(globalThis,function(defaultRules){
"use strict";
const VERSION="0.5.0",SCHEMA="vg-wardrobe-1";
const clone=x=>JSON.parse(JSON.stringify(x));
function check(ok,code,message){if(!ok)throw Object.assign(new Error(message),{code});}
const record=x=>x&&typeof x==="object"&&!Array.isArray(x);
const text=(x,max=200)=>typeof x==="string"&&x.trim().length<=max?x.trim():"";
const identifier=x=>typeof x==="string"&&/^[a-zA-Z0-9][a-zA-Z0-9_-]{0,79}$/.test(x);
const norm=x=>String(x).trim().toLowerCase().replace(/\s+/g," ");
const statuses=["worn","removed"], conditions=["intact","wet","dirty","damaged"], configs=["normal","open","closed","unfastened","rolled","adjusted"];
const empty=()=>({schema:SCHEMA,initialized:false,revision:0,items:[],history:[]});
function create(catalog,rules=defaultRules){
 check(record(catalog)&&Array.isArray(catalog.assets),"CATALOG","Missing asset catalog");
 check(record(rules)&&record(rules.underwear)&&record(rules.bra)&&record(rules.hosiery),"RULES","Missing wardrobe rules");
 const assets=new Map(),aliases=new Map();
 for(const a of catalog.assets){check(identifier(a.id)&&!assets.has(a.id)&&identifier(a.category)&&Number.isFinite(a.z),"CATALOG","Invalid or duplicate asset");assets.set(a.id,clone(a));for(const word of [a.id,...a.aliases||[]]){const k=norm(word);if(!aliases.has(k))aliases.set(k,a.id);else if(aliases.get(k)!==a.id)aliases.set(k,null);}}
 const resolve=type=>aliases.get(norm(type))||null;
 function item(raw){
  check(record(raw)&&identifier(raw.id)&&typeof raw.type==="string"&&text(raw.type,80),"ITEM","Invalid item ID/type");
  const type=resolve(raw.type)||norm(raw.type),asset=assets.get(type);
  const legacy=raw.status==="destroyed",status=legacy?"removed":raw.status??"worn",condition=legacy||raw.condition==="destroyed"?"damaged":raw.condition??"intact",configuration=raw.configuration??"normal";
  check(statuses.includes(status)&&conditions.includes(condition)&&configs.includes(configuration),"ITEM","Invalid item state");
  const placement=(legacy&&raw.placement==="body"?"unknown":raw.placement)??(status==="worn"?"body":"unknown");
  check(typeof placement==="string"&&text(placement,120)&&(status==="worn"?placement==="body":placement!=="body"),"ITEM","Invalid placement");
  const properties={};for(const k of ["color","material","pattern","cut","footwearStyle"])if(text(raw[k],120))properties[k]=text(raw[k],120);
  return {id:raw.id,type,category:asset?.category||"unknown",description:text(raw.description,200)||asset?.label_es||text(raw.type,80),status,condition,configuration,placement,...properties};
 }
 function withVisibility(s){
  const worn=s.items.filter(i=>i.status==="worn"),has=(...types)=>worn.some(i=>types.includes(i.type)),hasCat=c=>worn.some(i=>i.category===c),closed=i=>!["shirt","jacket","cardigan","coat","robe","vest"].includes(i.type)||!["open","unfastened"].includes(i.configuration);
  const closedUpper=worn.filter(i=>["tshirt","shirt","tank","top_generic","sweater","hoodie","dress","jumpsuit","nightgown","swimsuit"].includes(i.type)||(["jacket","cardigan","coat","robe"].includes(i.type)&&i.configuration==="closed")).filter(closed);
  const fullyCoverLower=has("trousers","shorts","skirt","dress","jumpsuit","nightgown","swimsuit","swim_bottom")||worn.some(i=>["robe","coat"].includes(i.type)&&i.configuration==="closed");
  for(const i of s.items){
   let visibility="visible";
   if(i.status!=="worn")visibility="not_applicable";
   else if(i.category==="underwear_bottom"&&fullyCoverLower)visibility="hidden";
   else if(i.category==="underwear_top"&&closedUpper.length)visibility="hidden";
   else if(i.category==="underwear_top"&&(hasCat("top")||hasCat("outerwear")))visibility="partially_visible";
   else if(i.type==="socks"&&has("boots")&&has("trousers"))visibility="hidden";
   else if(i.category==="hosiery"&&(hasCat("footwear")||hasCat("bottom")||hasCat("one_piece")))visibility="partially_visible";
   else if(i.category==="top"&&worn.some(j=>j.id!==i.id&&(["coat","jacket","cardigan","robe"].includes(j.type)&&j.configuration==="closed"||["sweater","hoodie"].includes(j.type)&&!["sweater","hoodie"].includes(i.type))))visibility="partially_visible";
   i.visibility=visibility;
  }
  return s;
 }
 function read(raw){
  if(raw==null||(record(raw)&&Object.keys(raw).length===0))return empty();
  check(record(raw)&&raw.schema===SCHEMA&&typeof raw.initialized==="boolean"&&Number.isSafeInteger(raw.revision)&&raw.revision>=0&&Array.isArray(raw.items)&&raw.items.length<=80&&Array.isArray(raw.history)&&raw.history.length<=200,"SCHEMA","Unrecognized wardrobe; explicit migration required");
  const out={schema:SCHEMA,initialized:raw.initialized,revision:raw.revision,items:raw.items.map(item),history:clone(raw.history)};
  check(new Set(out.items.map(i=>i.id)).size===out.items.length&&(out.initialized||out.items.length===0),"ITEM","Duplicate IDs or uninitialized items");valid(out,{});return withVisibility(out);
 }
 function issues(state,{location=""}={}){
  const worn=state.items.filter(i=>i.status==="worn"),out=[],by=c=>worn.filter(i=>i.category===c);
  for(const category of ["footwear","underwear_bottom","underwear_top","bottom","one_piece"]){const list=by(category);if(list.length>1)out.push({severity:"error",code:"DUPLICATE_SLOT",ids:list.map(i=>i.id),message:"Multiple worn items: "+category});}
  const dress=by("one_piece").filter(i=>["dress","nightgown","jumpsuit"].includes(i.type)),bottom=by("bottom"),tops=by("top").filter(i=>!["sweater","hoodie"].includes(i.type));
  if(dress.length&&bottom.length)out.push({severity:"error",code:"DRESS_BOTTOM",ids:[...dress,...bottom].map(i=>i.id),message:"One-piece and separate bottom overlap"});
  if(dress.some(i=>["dress","nightgown"].includes(i.type))&&tops.length)out.push({severity:"error",code:"DRESS_TOP",ids:[...dress,...tops].map(i=>i.id),message:"Dress replaces separate main top"});
  const swimsuit=worn.filter(i=>["swim_top","swim_bottom","swimsuit"].includes(i.type)),underwear=worn.filter(i=>["underwear_bottom","underwear_top"].includes(i.category));
  if(swimsuit.length&&underwear.length)out.push({severity:"warning",code:"SWIM_UNDERWEAR",ids:[...swimsuit,...underwear].map(i=>i.id),message:"Swimwear with separate underwear is unusual"});
  if(worn.some(i=>i.type==="swimsuit")&&worn.some(i=>["swim_top","swim_bottom"].includes(i.type)))out.push({severity:"error",code:"SWIM_DUPLICATE",ids:swimsuit.map(i=>i.id),message:"Multiple swimwear bases"});
  for(const group of [["tshirt","tank","top_generic"],["sweater","hoodie"],["coat"],["socks"],["tights"]]){const matching=worn.filter(i=>group.includes(i.type));if(matching.length>1)out.push({severity:"error",code:"DUPLICATE_LAYER",ids:matching.map(i=>i.id),message:"Multiple items in same clothing layer"});}
  for(const i of worn){if(!assets.has(i.type))out.push({severity:"warning",code:"UNMAPPED",ids:[i.id],message:"Unmapped type: "+i.type});if(i.type==="coat"&&/bedroom|dormitorio/i.test(location))out.push({severity:"warning",code:"CONTEXT",ids:[i.id],message:"Coat unusual in bedroom"});}
  return out;
 }
 function valid(s,context){const errors=issues(s,context).filter(x=>x.severity==="error");check(!errors.length,"INCOMPATIBLE",errors.map(x=>x.message).join("; "));}
 function log(s,action,id,detail){s.history.push({revision:s.revision+1,action,itemId:id,detail});s.history=s.history.slice(-200);}
 function initialize(raw,items,context={}){
  const s=read(raw);check(!s.initialized,"ALREADY_INITIALIZED","Wardrobe already initialized");check(Array.isArray(items)&&items.length<=80,"ITEM","Invalid initial list");
  s.items=items.map(item);check(new Set(s.items.map(x=>x.id)).size===s.items.length,"ITEM","Duplicate IDs");s.initialized=true;valid(s,context);log(s,"initialize",null,"Initial wardrobe");s.revision++;return withVisibility(s);
 }
 function apply(raw,changes,context={}){
  const s=read(raw);check(s.initialized,"UNINITIALIZED","Initialize wardrobe first");check(Array.isArray(changes)&&changes.length>0&&changes.length<=40,"ACTION","Invalid change batch");
  for(const a of changes){check(record(a)&&typeof a.action==="string","ACTION","Invalid action");const action=a.action;
   if(action==="add"){check(s.items.length<80,"ITEM","Wardrobe full");const n=item(a.item);check(!s.items.some(x=>x.id===n.id),"ITEM","Duplicate item ID");s.items.push(n);log(s,action,n.id,n.description);continue;}
   const i=s.items.find(x=>x.id===a.id);check(i,"UNKNOWN_ITEM","Unknown item ID");
   switch(action){
    case "wear":check(i.status==="removed","ACTION","Already worn");i.status="worn";i.placement="body";break;
    case "remove":check(i.status==="worn","ACTION","Not worn");i.status="removed";i.placement=text(a.placement,120)||"unknown";break;
    case "configure":check(configs.includes(a.configuration),"ACTION","Invalid configuration");i.configuration=a.configuration;break;
    case "condition":check(conditions.includes(a.condition)||a.condition==="destroyed","ACTION","Invalid condition");i.condition=a.condition==="destroyed"?"damaged":a.condition;break;
    case "destroy":i.status="removed";i.condition="damaged";i.placement=text(a.placement,120)||"unknown";break;
    case "move":check(i.status==="removed"&&text(a.placement,120),"ACTION","Only removed items can move");i.placement=a.placement;break;
    default:check(false,"ACTION","Unknown action");
   }
   Object.assign(i,item(i));log(s,action==="destroy"?"remove":action,i.id,i.description);
  }
  valid(s,context);s.revision++;return withVisibility(s);
 }
 function fromPreset(preset){check(record(preset)&&Array.isArray(preset.asset_ids),"PRESET","Invalid preset");check(preset.status!=="partial","PRESET","Partial outfit requires manual clarification");return preset.asset_ids.map((type,n)=>({id:"item-"+(n+1),type,description:assets.get(type)?.label_es||type}));}
 const templates={casual:[["tshirt","trousers","sneakers"],["shirt","trousers","shoes"]],work:[["shirt","trousers","shoes"],["tshirt","trousers","sneakers"]],formal:[["shirt","trousers","jacket","shoes"],["dress","shoes"]],sport:[["tshirt","shorts","sneakers"],["tank","trousers","sneakers"]],home:[["tshirt","trousers","slippers"],["hoodie","trousers","socks"]],sleep:[["tshirt","shorts"],["nightgown"]],bath:[["robe"],["towel"]],beach:[["swim_top","swim_bottom","sandals"],["swim_bottom","tshirt","sandals"]],cold:[["shirt","sweater","trousers","coat","boots","scarf"],["hoodie","trousers","coat","boots"]]};
 function random(rng){const r=rng();check(Number.isFinite(r)&&r>=0&&r<1,"RNG","Invalid random value");return r;}
 function completePreset(preset,{situation="casual",gender="male",rng=Math.random,style="",location="",footwearStyle=preset.footwear}={}){
  check(Object.hasOwn(templates,situation),"PRESET","Unknown situation");
  const items=fromPreset(preset),log=[{rule:"base",detail:preset.outfit||preset.asset_ids.join(", ")}];
  const has=(...types)=>items.some(x=>types.includes(x.type)),cat=c=>items.find(x=>assets.get(x.type)?.category===c);
  function add(type){if(!has(type))items.push({id:"item-"+(items.length+1),type,description:assets.get(type).label_es});}
  function decide(rule,prob,fn){check(Number.isFinite(prob)&&prob>=0&&prob<=100,"RULES","Invalid probability: "+rule);const roll=Math.floor(random(rng)*100)+1;const added=roll<=prob;log.push({rule,roll,probability:prob,added});if(added)fn();}
  function note(rule,detail){log.push({rule,detail});}
  // Initial generation respects the explicit outfit: no silent removal of a conflicting garment.
  const swim=has("swim_top","swim_bottom","swimsuit");
  check(!swim||situation==="beach"&&!/bedroom|dormitorio|office|oficina|caf[eé]|restaurant|library|biblioteca/i.test(location),"CONTEXT","Swimwear requires an actual beach or water context");
  check(!(has("coat")&&(/bedroom|dormitorio/i.test(location)||situation==="sleep"||situation==="bath")),"CONTEXT","Outdoor coat unsuitable for this initial setting");
  // Add only conventional missing base layers, never extra layers for explicit swim/bath or one-piece.
  if(!swim&&!["bath","sleep"].includes(situation)&&!cat("one_piece")){
   if(!cat("bottom")&&(cat("top")||cat("outerwear"))){add("trousers");note("base bottom","Added missing separate bottom");}
   if(!cat("top")&&cat("bottom")){add(situation==="formal"||situation==="work"?"shirt":"tshirt");note("base top","Added missing separate top");}
  }
  const covered=has("trousers","shorts","skirt","dress","nightgown","jumpsuit")||cat("top");
  if(swim||situation==="bath"){note("underwear","Skipped: swimwear or bathing");check(!cat("underwear_bottom")&&!cat("underwear_top"),"CONTEXT","Separate underwear incompatible with initial swim/bath outfit");}
  else if(covered){
   if(!cat("underwear_bottom"))decide("underwear",rules.underwear[situation],()=>add(gender==="female"?"briefs":"boxers"));
   if(gender==="female"&&!cat("underwear_top"))decide("bra",rules.bra[situation],()=>add("bra"));
  }
  if(!cat("footwear")&&["casual","work","formal","sport","cold","beach"].includes(situation)){
   add(situation==="sport"?"sneakers":situation==="cold"?"boots":situation==="beach"?"sandals":"shoes");note("footwear","Added context-appropriate footwear");
  }
  const footwear=cat("footwear");
  if(footwear&&footwearStyle&&Object.hasOwn(rules.hosiery,footwearStyle))footwear.footwearStyle=footwearStyle;
  if(!cat("hosiery")&&!swim&&situation!=="bath"&&situation!=="sleep"){
   const code=footwear?.footwearStyle||footwear?.type||"barefoot";
   decide("hosiery",rules.hosiery[code],()=>{const dress=has("dress","skirt");if(dress&&["shoes","loafers","heels","boots"].includes(code))decide("tights instead of socks",rules.tightsWithDress,()=>add("tights"));if(!cat("hosiery"))add("socks");});
  }else if(!cat("hosiery"))note("hosiery","Skipped: swimwear, bathing or sleep");
  check(items.length<=rules.maxInitialGarments,"PRESET","Initial outfit exceeds configured garment limit");
  initialize({},items,{location});
  note("validation","PASS: identifiers, slots, layers and initial context");
  return {items,log,context:{situation,gender,style,location}};
 }
 function generateDetailed({situation="casual",style="",gender="male",rng=Math.random,location=""}={}){
  const options=templates[situation];check(options,"PRESET","Unknown situation");
  const pref=style==="dress"&&situation==="formal"?1:style==="classic"&&situation==="casual"?1:null;
  const r=pref===null?random(rng):0;let choice=pref??Math.floor(r*options.length);
  if(gender==="male"&&pref===null&&["formal","sleep"].includes(situation))choice=0;
  if(gender==="male"&&situation==="beach")choice=1;
  const result=completePreset({asset_ids:options[choice]},{situation,style,gender,rng,location});
  result.log.unshift({rule:"template",detail:situation+" #"+(choice+1)+(pref!==null?" · explicit style":" · draw "+Math.floor(r*100+1))});
  return result;
 }
 function generate(options={}){return generateDetailed(options).items;}
 function historicalOptions(situationId){
  const h=catalog.historical_situations,s=h?.situations.find(x=>x.id===situationId);check(s,"PRESET","Unknown historical situation");
  return s.options.map((outfit,index)=>({outfit,index,...h.mappings?.[outfit]}));
 }
 function generateHistorical({situationId,optionIndex,qualifier="",gender="male",style="",rng=Math.random,location=""}={}){
  const options=historicalOptions(situationId);
  let p;
  if(optionIndex!=null){p=options.find(x=>x.index===optionIndex);check(p&&p.status==="mapped_schematic","PRESET","Historical outfit needs manual mapping");}
  else {let eligible=options.filter(x=>x.status==="mapped_schematic"&&(!x.qualifier||x.qualifier===qualifier)&&!(gender==="male"&&x.asset_ids.includes("swim_top"))&&!(gender==="male"&&style!=="dress"&&x.asset_ids.includes("dress")));check(eligible.length,"PRESET","No mapped options for this role/context");const preferred=eligible.filter(x=>style==="dress"?x.asset_ids.includes("dress"):style==="classic"?x.asset_ids.some(t=>["shirt","jacket","trousers"].includes(t)):false);if(preferred.length)eligible=preferred;p=eligible[Math.floor(random(rng)*eligible.length)];}
  if(p.qualifier)check(p.qualifier===qualifier,"CONTEXT","Confirm the original role or timing qualifier first");
  const result=completePreset(p,{situation:p.context,gender,style,rng,location,footwearStyle:p.footwear});
  result.log.unshift({rule:"historical source",detail:situationId+" #"+(p.index+1)+" · "+p.outfit});return result;
 }
 function resetOutfit(raw,items,context={}){const prev=read(raw);const next=initialize({},items,context);next.revision=prev.revision+1;next.history=[{revision:next.revision,action:"new_outfit",itemId:null,detail:"Sandbox outfit replaced; previous inventory discarded"}];return next;}
 function validateMany(count=10000,rng=Math.random){
  check(Number.isInteger(count)&&count>0&&count<=10000,"ACTION","Invalid validation count");
  const contexts=Object.keys(templates),stats={},failures=[],rates={};
  for(let n=0;n<count;n++){const situation=contexts[n%contexts.length],gender=Math.floor(n/contexts.length)%2?"female":"male";stats[situation]??={tested:0,underwear:0,bra:0,hosiery:0};const row=stats[situation];row.tested++;
   try{const run=generateDetailed({situation,gender,rng});const state=initialize({},run.items);check(state.items.every(i=>assets.has(i.type)),"UNMAPPED","Missing SVG mapping");check(state.items.every(i=>i.status==="worn"&&i.placement==="body"),"ITEM","Initial item state");
    if(state.items.some(i=>i.category==="underwear_bottom"))row.underwear++;if(state.items.some(i=>i.category==="underwear_top"))row.bra++;if(state.items.some(i=>i.category==="hosiery"))row.hosiery++;
    for(const entry of run.log.filter(x=>x.probability!==undefined)){const key=entry.rule+" @ "+entry.probability+"%";rates[key]??={trials:0,added:0};rates[key].trials++;if(entry.added)rates[key].added++;}
   }catch(e){if(failures.length<20)failures.push({n,situation,gender,error:e.message});row.failed=(row.failed||0)+1;}
  }
  const failed=Object.values(stats).reduce((n,x)=>n+(x.failed||0),0);return {tested:count,passed:count-failed,failed,stats,rates,failures};
 }
 function commit(store,actor,token,transform){const snap=store.getSnapshot();check(snap.scene?.participants.includes(actor),"ACTOR","Actor not in active scene");const revision=store.getSceneToken();check(token&&token.sceneId===revision.sceneId&&token.sceneRevision===revision.sceneRevision,"STALE_SCENE","Scene revision changed");const state=transform(snap.wardrobe[actor],{location:snap.scene.location});store.setWardrobe(actor,state,token);return state;}
 function wornDescription(raw){return read(raw).items.filter(i=>i.status==="worn").map(i=>({id:i.id,type:i.type,description:i.description,condition:i.condition,configuration:i.configuration,visibility:i.visibility,color:i.color,material:i.material,pattern:i.pattern,cut:i.cut}));}
 return Object.freeze({read,initialize,apply,issues,resolve,fromPreset,generate,generateDetailed,completePreset,historicalOptions,generateHistorical,validateMany,resetOutfit,wornDescription,commitInitial:(store,actor,token,items)=>commit(store,actor,token,(s,c)=>initialize(s,items,c)),commitReset:(store,actor,token,items)=>commit(store,actor,token,(s,c)=>resetOutfit(s,items,c)),commitChanges:(store,actor,token,changes)=>commit(store,actor,token,(s,c)=>apply(s,changes,c)),assets:()=>[...assets.values()].map(clone)});
}
return Object.freeze({VERSION,SCHEMA,create,empty,configs,conditions,statuses});
});
