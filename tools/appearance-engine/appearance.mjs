import {dice,hashSeed} from '../character-engine/dice.mjs';
import {categories,normalizeContext} from './context.mjs';
import {createGapLog,recordGap} from './gaps.mjs';
import VGWardrobe from './wardrobe-core.mjs';

const ids=s=>s.split(' ').map(x=>'outfit_'+x);
const pools={
 casual:ids('teejeans graphic teejog hoodie sweat cardigan henley tank shorts cargos skirtcas monochrome casblouse tankjeans chambray flannel denim leather bomber boho street rock'),
 smart_casual:ids('polo linen button smart blazer vest blouse pleated knitdress carddress rollsleeve business oxford dressshirt blackdress'),
 business:ids('button smart blazer suit suitskirt vest blouse silkblouse pencil business formalshirt dressshirt officevest smartdress'),
 formal:ids('suit suitskirt tux formalshirt evening cocktail jumpsuit wrapdress silkshirt'),
 evening:ids('cocktail evening jumpsuit wrapdress blackdress suit silkshirt tux'),
 sportswear:ids('tracksuit active gymtank gymlegg yoga bike dance warmup trail athleisure running leggings trainers'),
 outdoor:ids('fleece hike hshort shell wind rain rainboots poncho field headlamp'),
 winter:ids('winter parka wool puffer ski thermal'),
 extreme_weather:ids('ski winter'),
 workwear:ids('workwear utility mechanic overwork artist apron chef bakery animal smock washable lift'),
 uniform:ids('uniformhotel uniformtailor uniformspa uniformdriver uniformdelivery uniformsupport uniformretail guide scrubs'),
 swimwear:ids('bikini tankini onepiece trunks board rash swimshirt sarong kaftan coverup swimbrief rashone swimshorttop'),
 homewear:ids('lounge knitlounge sweatpants socks slippers softshirt sleepcard dayrobe bodysuit silkcami'),
 sleepwear:ids('pjcot pjsatin flannelpj shortpj nightshirt nightgown sleeptee sleepjog pyjarobe'),
 lingerie:ids('lingerie undercami underwear boxers'),
 costume:ids('stage performer vintage retro masquerade goth fantasy disco pirate band'),
 bath:ids('robe waffle satinrobe linenrobe towel hotelrobe')
};

const clamp=(v,l=2.4)=>Math.max(-l,Math.min(l,v));
const centered=v=>(Number.isFinite(v)?v:3)-3;
const meter=(m,k)=>Math.max(0,Math.min(100,Number.isFinite(m?.[k])?m[k]:50));
const copy=x=>JSON.parse(JSON.stringify(x));
const signature=c=>[c.source,c.source==='quick'?c.scene_id:null,c.role,c.category,c.environment,c.temperature,c.protection].join('|');
const isAdult=c=>c&&typeof c.name==='string'&&Number.isInteger(c.age)&&c.age>=18&&['male','female'].includes(c.gender);
const valid=(o,c)=>o&&['U',c.gender==='female'?'F':'M'].includes(o.gender);
function mapping(data,o){
 const raw=data.catalog.historical_situations?.mappings?.[o.description];
 if(raw?.status==='mapped_schematic')return {...raw,outfit:o.description};
 const preset=data.catalog.presets?.find(p=>p.outfit===o.description&&p.status!=='partial');
 return preset?{...preset,outfit:o.description}:null;
}
function visualTemplates(ctx,c){
 // Explicit generic alternatives, not assertions about missing specialist equipment.
 const gender=c.gender;
 const options={casual:['tshirt','trousers','sneakers'],smart_casual:['shirt','trousers','shoes'],business:['shirt','trousers','jacket','shoes'],formal:['shirt','trousers','jacket','shoes'],evening:gender==='female'?['dress','shoes']:['shirt','trousers','jacket','shoes'],sportswear:['tshirt','shorts','sneakers'],outdoor:['shirt','trousers','jacket','boots'],winter:['shirt','sweater','trousers','coat','boots','scarf'],extreme_weather:['shirt','sweater','trousers','coat','boots','gloves','hat'],workwear:['shirt','trousers','boots'],uniform:['shirt','trousers','shoes'],swimwear:gender==='female'?['swimsuit','sandals']:['swim_bottom','sandals'],homewear:['tshirt','trousers','slippers'],sleepwear:['tshirt','shorts'],lingerie:['tshirt','shorts'],costume:['shirt','trousers','shoes'],bath:['robe']};
 return {asset_ids:options[ctx.category]??options.casual,context:categories[ctx.category],outfit:'Generic '+ctx.category.replaceAll('_',' ')+' clothing'};
}
function pressures(c,m,r){
 const t=c.personality??{},sum=co=>Object.entries(co??{}).reduce((a,[id,v])=>a+v*centered(t[id])/2,0);
 const attraction=(meter(m,'sexual_attraction')-50)/50,romance=(meter(m,'romantic_interest')-50)/50,rapport=(meter(m,'rapport')-50)/50,engagement=(meter(m,'engagement')-50)/50;
 const relationship=c.relationship?.id, familiarity=['friends','close_friends','spouses','romantic_partners'].includes(relationship)?.12:0;
 return {sexy:clamp(r.mode_sexy_bias.nsfw+sum(r.sexy_coefficients)+.35*attraction),formal:clamp(sum(r.formality_coefficients)+.2*romance),
 presentation:clamp(.65*attraction+.65*romance+.45*engagement-.22*rapport-familiarity+.35*centered(t.discipline)/2),practicality:clamp(.65*centered(t.discipline)/2)};
}
function rate(o,c,p){
 const usual=c.general_outfit_style?.outfit;
 const practicalScore=['outdoor_weather_travel','sports_dance_fitness','professional_uniforms_workwear_fittings'].includes(o.category)?8:o.category==='casual_everyday'?6:4;
 const affinity=usual?(o.id===usual.id?.65:0)+(o.category===usual.category?.3:0)-.025*(Math.abs(o.sexy_level-usual.sexy_level)+Math.abs(o.formality_level-usual.formality_level)):0;
 return Math.exp((o.sexy_level-5.5)/4.5*p.sexy+(o.formality_level-5.5)/4.5*p.formal+affinity+((practicalScore-5.5)/4.5)*p.practicality);
}
function pickPool(catalog,c,ctx){
 const outfitMap=new Map(catalog.game.outfits.map(o=>[o.id,o]));
 const scene=ctx.source==='quick'&&catalog.game.situations.find(s=>s.id===ctx.scene_id);
 if(scene&&!['extreme_weather','winter'].includes(ctx.category)&&ctx.protection!=='rain'){
  if(ctx.role&&!(scene.participant_roles??[]).includes(ctx.role))return [];
  return scene.outfit_options.filter(g=>valid(outfitMap.get(g.outfit_id),c)&&(!g.role||g.role===ctx.role)&&(!g.condition||(scene.default_wardrobe_conditions??[]).includes(g.condition))).map(g=>outfitMap.get(g.outfit_id));
 }
 let requested=pools[ctx.category]??[];
 if(ctx.category==='outdoor'&&ctx.protection==='rain')requested=ids('rain rainboots shell poncho');
 // No arbitrary profession uniforms: use generic workwear if occupation match is not established.
 if(ctx.category==='uniform'){
  const occupation=String(c.occupation??'').toLowerCase();
  const matches=[['hotel','uniformhotel'],['tailor','uniformtailor'],['spa','uniformspa'],['driver','uniformdriver'],['delivery','uniformdelivery'],['retail','uniformretail'],['doctor','scrubs'],['nurse','scrubs']];
  requested=matches.filter(([name])=>occupation.includes(name)).map(([,id])=>'outfit_'+id);
 }
 return requested.map(id=>outfitMap.get(id)).filter(o=>valid(o,c));
}
export function createAppearanceState(){return {schema:'vg-appearance-state-1',current:null,last_event:null,revision:0,processed:[],gaps:createGapLog()}}
export function generateAppearance(catalog,data,character,state,{event_id,event_type='new_interaction',context={},meters={},seed=1,change='none',wardrobe_changes=[],preserve_wardrobe=false}={}){
 if(!isAdult(character)||state?.schema!=='vg-appearance-state-1'||typeof event_id!=='string'||!/^[a-zA-Z0-9_-]{1,80}$/.test(event_id)||!['new_interaction','appearance_change'].includes(event_type)||!['none','outfit','grooming','both'].includes(change)||!Array.isArray(wardrobe_changes))throw Error('Invalid appearance event');
 if(state.processed.includes(event_id))return {state,appearance:state.current,replayed:true};
 if(event_type==='appearance_change'&&!state.current)throw Error('Initialize appearance first');
 const ctx=normalizeContext(event_type==='appearance_change'&&state.current?{...state.current.context,...context}:context),next=copy(state),log=[],{pick,random}=dice(hashSeed(seed,'appearance',event_id),log);
 const engine=VGWardrobe.create(data.catalog,data.rules),prev=state.current;
 const gap=(kind,requested,fallback,missing)=>recordGap(next.gaps,{kind,requested,category:ctx.category,fallback,missing},event_id);
 if(ctx.classification!=='exact')gap('context',ctx.requested_category,ctx.category,'logical');
 if(ctx.source==='quick'&&!ctx.scene_id)gap('scene','quick_no_compatible_scene',ctx.category,'logical');
 const p=pressures(character,meters,catalog.character.generation_rules.wardrobe_generation);
 const changedContext=prev&&signature(ctx)!==(prev.selection.context_signature??signature(prev.context));
 const reroll=!prev||change==='outfit'||change==='both'||(event_type==='new_interaction'&&!preserve_wardrobe&&changedContext&&(ctx.channel!=='chat'||ctx.classification==='exact'||ctx.category==='extreme_weather'));
 // A classified current chat context may change clothing; an unknown chat subject never does. Explicit changes still apply.
 let wardrobe=prev?.wardrobe,selection=prev?.selection,presentation=prev?.presentation;
 if(reroll){
  const pool=pickPool(catalog,character,ctx);
  const options=pool.filter(o=>mapping(data,o));
  // Draw from the full logical pool first. Missing visual mappings must not silently distort the probability distribution.
  const desired=pool.length?pick('outfit',pool,pool.map(o=>rate(o,character,p)),p):null;
  let offer=desired,preset=offer?mapping(data,offer):null,level='exact',resolved=offer?.id??'generic_'+ctx.category;
  if(!preset){
   level=ctx.classification==='not_cataloged'?'not_cataloged':'equivalent';
   const equivalents=options.filter(o=>o.id!==desired?.id);
   if(equivalents.length){offer=pick('equivalent_outfit',equivalents,equivalents.map(o=>rate(o,character,p)),p);preset=mapping(data,offer);resolved=offer.id}
   else {offer=null;resolved='generic_'+ctx.category;preset=visualTemplates(ctx,character)}
   gap('outfit',desired?.id??ctx.requested_category,resolved,'logical_and_visual');
  }
  if(ctx.category==='extreme_weather'){
   level='equivalent';gap('specialist_gear','extreme_weather_equipment',resolved,'logical_and_visual');
   preset=visualTemplates(ctx,character);resolved='generic_extreme_weather';
  }
  if(ctx.classification==='not_cataloged')level='not_cataloged';
  else if(ctx.classification==='equivalent'&&level==='exact')level='equivalent';
  // Reject mismatched or internally incompatible mappings atomically; use explicit generic template instead.
  let run;
  const complete=pr=>engine.completePreset(pr,{gender:character.gender,situation:pr.context??categories[ctx.category],rng:random,footwearStyle:pr.footwear});
  try{run=complete(preset)}catch(e){
   gap('outfit',offer?.id??ctx.requested_category,'generic_'+ctx.category,'logical_and_visual');
   if(level!=='not_cataloged')level='equivalent';resolved='generic_'+ctx.category;preset=visualTemplates(ctx,character);run=complete(preset);
  }
  // Existing generic visuals may represent a specialised garment, without claiming exact visual detail.
  if(preset.status==='mapped_schematic'&&offer&&['extreme_weather','winter','uniform','costume'].includes(ctx.category))gap('visual_mapping',offer.id,resolved,'visual_detail');
  log.push(...run.log);
  const levels=['well_worn','everyday','well_presented','carefully_styled'];
  const presentationLevel=pick('presentation',levels,levels.map((_,i)=>Math.exp((i-1.5)/1.5*p.presentation)),p);
  presentation={level:presentationLevel,practicality:ctx.category==='extreme_weather'||ctx.category==='winter'?'required':p.practicality>.2?'prioritized':'normal',grooming:prev?.presentation?.grooming??'usual'};
  // Preserve actual garment inventory and identities; the wearable generic visual is never a separate truth.
  const descriptors={well_worn:'Well-worn',everyday:'Everyday',well_presented:'Well-presented',carefully_styled:'Carefully styled'};
  const items=run.items.map((item,i)=>({...item,id:'g-'+(state.revision+1)+'-'+(i+1),description:['coat','jacket','dress','shirt','sweater','trousers','shoes','boots'].includes(item.type)?descriptors[presentationLevel]+' '+item.description:item.description}));
  if(prev?.wardrobe){
   // State supports max 80 inventory items; archive beyond limit outside current appearance snapshot.
   const old=engine.read(prev.wardrobe),prior=old.items.map(i=>({...i,status:'removed',placement:i.status==='worn'?'wardrobe':i.placement}));
   const keep=80-items.length, archived=prior.slice(-keep);next.archived_wardrobe=[...(next.archived_wardrobe??[]),...prior.slice(0,Math.max(0,prior.length-keep))];
   wardrobe=engine.initialize({},[...archived,...items]);wardrobe.revision=old.revision+1;wardrobe.history=[...old.history,{revision:wardrobe.revision,action:'new_outfit',itemId:null,detail:'New interaction / explicit clothing change'}].slice(-200);
  }else wardrobe=engine.initialize({},items);
  selection={resolution:level,requested_outfit_id:desired?.id??null,outfit_id:resolved,reference:resolved===offer?.id?offer.description:preset.outfit,category:ctx.category,context_signature:signature(ctx),provisional:level!=='exact'};
 }
 if(wardrobe_changes.length){
  // The host only invokes this on completed events, never on a proposed change.
  const known=wardrobe_changes.filter(a=>{if(a.action==='add'&&!engine.resolve(a.item?.type)){gap('garment','unmapped_garment','unchanged','logical_and_visual');return false}return true});
  if(known.length){try{wardrobe=engine.apply(wardrobe,known);log.push({rule:'explicit garment changes',count:known.length})}catch(e){gap('garment_change','invalid_change_batch','unchanged','logical');log.push({rule:'explicit garment changes',detail:'Incompatible batch; existing wardrobe retained'})}}
 }
 if(change==='grooming'||change==='both'){
  const grooming=pick('grooming',['usual','neat','carefully_arranged'],[1,Math.exp(p.presentation*.5),Math.exp(p.presentation)],p);
  presentation={...presentation,grooming};
 }
 const appearance={schema:'vg-current-appearance-1',revision:state.revision+1,identity:{name:character.name,age:character.age,gender:character.gender,physical:copy(character.physical??{})},context:ctx,
  presentation,selection,wardrobe,ai:{name:character.name,age:character.age,gender:character.gender,physical:copy(character.physical??{}),presentation,clothing:engine.wornDescription(wardrobe),outfit_reference:selection.reference,provisional:selection.provisional,posture:ctx.posture,expression:ctx.expression,gaze:ctx.gaze},generation_log:log};
 next.current=appearance;next.last_event=event_id;next.revision++;next.processed.push(event_id);
 return {state:next,appearance,replayed:false};
}
