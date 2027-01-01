import {generateSchedule} from './schedule.mjs';
import {dice} from './dice.mjs';
export function generate(c, {seed=1, mode='quick', gender='random', minAge=18,maxAge=65,interaction='any', scheduleRules=null}={}) {
 if(!Number.isInteger(seed)||seed<0||seed>4294967295||!Number.isInteger(minAge)||!Number.isInteger(maxAge)||minAge<18||maxAge<minAge||maxAge>120||!['quick','story'].includes(mode)||!['random','female','male'].includes(gender)||!['any','Chat','In Person'].includes(interaction)) throw Error('Invalid settings');
 const log=[]; const {pick}=dice(seed,log);
 const range=(a,b)=>Array.from({length:b-a+1},(_,i)=>a+i), clamp=(x,l)=>Math.max(-l,Math.min(l,x)), center=x=>(x-3)/2;
 const g=c.game,k=c.character,r=k.generation_rules,traits={};
 const sex=gender==='random'?pick('gender',['female','male']):gender,age=pick('age',range(minAge,maxAge)),name=pick('name',c.names[sex]);
 const groups={strangers:['strangers'],acquaintances:['acquaintances','neighbors','classmates'],friends:['friends','close_friends','online_friends','friends_with_benefits'],partners:['romantic_partners','spouses']};groups.other=g.relationships.map(x=>x.id).filter(x=>!Object.values(groups).flat().includes(x));
 const category=mode==='quick'?pick('category',['strangers','acquaintances','friends','other','partners']):pick('category',['strangers','other','partners'],[90,9,1]);
 const ids=mode==='story'&&category==='other'?[...groups.other,...groups.friends,...groups.acquaintances]:groups[category];
 const outfitMap=new Map(g.outfits.map(o=>[o.id,o]));
 const valid=o=>o&&['U',sex==='female'?'F':'M'].includes(o.gender);
 const outfitsFor=(s,role)=>s.outfit_options.filter(o=>valid(outfitMap.get(o.outfit_id))&&(!o.role||o.role===role)&&(!o.condition||(s.default_wardrobe_conditions??[]).includes(o.condition)));
 const rolesFor=s=>(s.participant_roles?.length?s.participant_roles:[null]).filter(role=>outfitsFor(s,role).length);
 const scenes=g.situations.filter(s=>(interaction==='any'||s.interaction_type===r.interaction_type_map[interaction])&&rolesFor(s).length);
 const match=(s,id,d)=>s.compatible_relationships.find(x=>x.relationship===id&&x.nsfw_score!=null&&d>=(x.min_acquaintance_minutes??0)&&d<=(x.max_acquaintance_minutes??Infinity));
 const durations=k.acquaintance_duration_options; const allowed=k.metadata.coverage_policy.valid_relationship_duration_options; const eligible=id=>durations.filter(d=>d.minutes<=age*525600 && allowed[id]?.includes(d.id) && scenes.some(s=>match(s,id,d.minutes)));
 const rel=pick('relationship',g.relationships.filter(x=>ids.includes(x.id)&&eligible(x.id).length));const ds=eligible(rel.id);const known=pick('known_for',ds,ds.map(d=>r.duration_selection.weights_by_mode.nsfw[durations.indexOf(d)]));
 const physical={};for(const [key,values] of Object.entries(c.physical))if(!(key==='facialHair'&&sex!=='male')&&!(key==='breastSize'&&sex!=='female'))physical[key]=pick(key,values);
 const pressure=co=>Object.entries(co??{}).reduce((a,[id,v])=>a+v*center(traits[id]),0);
 const tr=r.trait_generation;for(const id of tr.order){const levels=range(1,5),base=tr.weights_by_mode.nsfw[id]??tr.default_weights,co=id==='sexual_openness'?tr.dependency_coefficients_by_mode.nsfw.sexual_openness:{};traits[id]=pick(id,levels,levels.map((n,i)=>base[i]*Math.exp(center(n)*clamp(pressure(co),tr.strength_limit))),{coefficients:co,pressure:clamp(pressure(co),tr.strength_limit)});}
 const preferences={};const multi=r.multiselect_generation;for(const [id,values] of Object.entries(k.multiselect_options)){const n=pick(id+'_count',multi.range,multi.range.map((x,i)=>multi.base_weights[i]*Math.exp((x-5)/2*clamp(pressure(multi.count_coefficients[id]),multi.strength_limit))),{coefficients:multi.count_coefficients[id],pressure:clamp(pressure(multi.count_coefficients[id]),multi.strength_limit)});const pool=[...values];preferences[id]=Array.from({length:n},()=>{const v=pick(id,pool);pool.splice(pool.indexOf(v),1);return v});}
 const peculiarity=pick('peculiarity',k.peculiarities),occupation=pick('occupation',c.occupations);
 const w=r.wardrobe_generation, weight=o=>Math.exp((o.sexy_level-5.5)/4.5*clamp(w.mode_sexy_bias.nsfw+pressure(w.sexy_coefficients),w.pressure_limit)+(o.formality_level-5.5)/4.5*clamp(pressure(w.formality_coefficients),w.pressure_limit));
 const styles=g.general_style_outfits.filter(x=>valid(outfitMap.get(x.outfit_id)));const style=pick('style',styles,styles.map(x=>weight(outfitMap.get(x.outfit_id))));
 const ss=scenes.filter(s=>match(s,rel.id,known.minutes));const situation=pick('situation',ss,ss.map(s=>(.25+4*(match(s,rel.id,known.minutes).nsfw_score/10)**2)*(s.content_type==='nsfw_only'?1.75:1)));
 const role=pick('scenario_role',rolesFor(situation));
 const outfitOptions=outfitsFor(situation,role);
 const situationOutfit=pick('situation_outfit',outfitOptions,outfitOptions.map(x=>weight(outfitMap.get(x.outfit_id))));
 const relationshipRoles=g.metadata.wardrobe.relationship_roles[rel.id]??[];
 const relationshipRole=relationshipRoles.length?pick('relationship_role',relationshipRoles):null;
 const result={version:'1.1.0',seed,mode,interaction,character:{name,gender:sex,age,occupation,physical,personality:traits,personality_labels:Object.fromEntries(Object.entries(traits).map(([id,v])=>[id,k.personality_traits.find(t=>t.id===id).levels.find(l=>l.value===v).label])),preferences,peculiarity,relationship:rel,known_for:known,general_outfit_style:{...style,outfit:outfitMap.get(style.outfit_id)},initial_situation:{id:situation.id,description:situation.situation,interaction_type:situation.interaction_type,role,relationship_role:relationshipRole},situation_wardrobe:{...situationOutfit,outfit:outfitMap.get(situationOutfit.outfit_id)}},creation_log:log};
 if(scheduleRules) result.character.schedule=generateSchedule(result.character,scheduleRules,seed);
 return result;
}
