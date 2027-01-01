import {dice,hashSeed} from '../character-engine/dice.mjs';

// Controlled vocabulary used by the game and by the optional narrative interpreter.
export const categories=Object.freeze({
 casual:'casual',smart_casual:'casual',business:'work',formal:'formal',evening:'formal',
 sportswear:'sport',outdoor:'casual',winter:'cold',extreme_weather:'cold',
 workwear:'work',uniform:'work',swimwear:'beach',homewear:'home',sleepwear:'sleep',
 lingerie:'home',costume:'casual',bath:'bath'
});
export const vocabulary=Object.freeze({
 category:Object.keys(categories),
 environment:['indoor','outdoor','water','unknown'],
 temperature:['hot','mild','cold','extreme_cold','unknown'],
 protection:['none','rain','snow','technical','uniform','unknown'],
 posture:['standing','sitting','walking','lying','unknown'],
 expression:['neutral','smiling','serious','surprised','sad','unknown'],
 gaze:['toward_player','away','at_activity','unknown'],
 channel:['chat','in_person','unknown']
});
const choose=(v,list,fallback)=>list.includes(v)?v:fallback;
const token=v=>typeof v==='string'&&/^[a-z][a-z0-9_]{0,59}$/.test(v)?v:'unknown';
export function normalizeContext(raw={}){
 if(!raw||typeof raw!=='object'||Array.isArray(raw))raw={};
 const known=Object.hasOwn(categories,raw.category),requested=known?raw.category:token(raw.category);
 const alternative=Object.hasOwn(categories,raw.alternative_category)?raw.alternative_category:null;
 let category=known?requested:alternative??'casual';
 const environment=choose(raw.environment,vocabulary.environment,'unknown'),temperature=choose(raw.temperature,vocabulary.temperature,'unknown');
 const protection=choose(raw.protection,vocabulary.protection,'unknown');
 // Hard environmental requirements outrank an interpreter's category choice.
 if(environment==='outdoor'&&temperature==='extreme_cold')category='extreme_weather';
 else if(environment==='outdoor'&&temperature==='cold'&&protection==='snow')category='winter';
 else if(environment==='outdoor'&&protection==='rain'&&!['winter','extreme_weather'].includes(category))category='outdoor';
 return {category,requested_category:requested,classification:known?'exact':alternative?'equivalent':'not_cataloged',
  environment,temperature,protection,channel:choose(raw.channel,vocabulary.channel,'unknown'),
  posture:choose(raw.posture,vocabulary.posture,'unknown'),expression:choose(raw.expression,vocabulary.expression,'unknown'),gaze:choose(raw.gaze,vocabulary.gaze,'unknown'),
  source:raw.source==='quick'?'quick':'story',scene_id:typeof raw.scene_id==='string'?raw.scene_id:null,role:typeof raw.role==='string'?raw.role:null};
}
export function interpreterRequest(narrative){
 if(typeof narrative!=='string')throw Error('Narrative must be text');
 return {instructions:'Classify the character’s CURRENT actual environment and activity, not proposed future plans or the subject of a chat. Return only the controlled enum fields in the schema. Select one category, or an unknown snake_case category with the nearest alternative_category. Do not select garments, colors, attractiveness, or change identity. Do not interpret suggestions as completed changes. Use unknown if uncertain. No prose.',
 schema:{...vocabulary,category:[...vocabulary.category,'<unmapped_snake_case>'],alternative_category:vocabulary.category},narrative};
}
// Game-owned scene selection; depends on the existing relationship, never changes the profile.
export function selectQuickSituation(catalog,character,{seed=1,interaction='any',situationId=null}={}){
 const log=[],{pick}=dice(hashSeed(seed,'quick-scene'),log),g=catalog.game;
 const match=s=>s.compatible_relationships.find(x=>x.relationship===character.relationship?.id&&x.nsfw_score!=null&&character.known_for?.minutes>=(x.min_acquaintance_minutes??0)&&character.known_for?.minutes<=(x.max_acquaintance_minutes??Infinity));
 const channel=catalog.character.generation_rules.interaction_type_map[interaction];
 const scenes=g.situations.filter(s=>(interaction==='any'||s.interaction_type===channel)&&match(s)&&(!situationId||s.id===situationId));
 if(!scenes.length)return {scene:null,context:{source:'quick',category:'unknown',alternative_category:'casual',channel:interaction==='Chat'?'chat':interaction==='In Person'?'in_person':'unknown'},log,unavailable:true};
 const scene=pick('situation',scenes,scenes.map(s=>(.25+4*(match(s).nsfw_score/10)**2)*(s.content_type==='nsfw_only'?1.75:1)));
 const role=pick('scenario_role',scene.participant_roles?.length?scene.participant_roles:[null]);
 const groupMap={casual_everyday:'casual',elegant_business_formal:'smart_casual',outdoor_weather_travel:'outdoor',sports_dance_fitness:'sportswear',beach_swimming_spa:'swimwear',professional_uniforms_workwear_fittings:'workwear',sleepwear_underwear_loungewear:'homewear',costumes_performers_alternative:'costume'};
 const counts={};
 for(const option of scene.outfit_options){const o=g.outfits.find(x=>x.id===option.outfit_id);if(!o||!['U',character.gender==='female'?'F':'M'].includes(o.gender)||option.role&&option.role!==role)continue;const category=groupMap[o.category]??'casual';counts[category]=(counts[category]??0)+1;}
 const category=Object.keys(counts).sort((a,b)=>counts[b]-counts[a])[0]??'casual';
 const roles=g.metadata.wardrobe.relationship_roles[character.relationship.id]??[];
 const relationship_role=roles.length?pick('relationship_role',roles):null;
 return {scene:{id:scene.id,description:scene.situation,interaction_type:scene.interaction_type,role,relationship_role},context:{source:'quick',category,scene_id:scene.id,role,channel:scene.interaction_type==='chat_only'?'chat':'in_person'},log};
}
