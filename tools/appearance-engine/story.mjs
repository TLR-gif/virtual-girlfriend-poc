import {interpreterRequest,vocabulary,categories} from './context.mjs';
import {generateAppearance} from './appearance.mjs';

// Host adapter. Can reuse the context JSON from the conversation response to avoid a second AI call.
// An optional provider callback never receives the character profile or a private gap log.
function parse(response){
 if(typeof response==='string')response=JSON.parse(response.trim().replace(/^\x60\x60\x60(?:json)?\s*/i,'').replace(/\s*\x60\x60\x60$/,''));
 if(!response||Array.isArray(response)||typeof response!=='object'||typeof response.category!=='string')throw Error('Missing context category');
 const category=response.category;
 if(!Object.hasOwn(categories,category)&&!/^[a-z][a-z0-9_]{0,59}$/.test(category))throw Error('Invalid context category');
 const result={category,source:'story'};
 if(Object.hasOwn(categories,response.alternative_category))result.alternative_category=response.alternative_category;
 for(const [key,values] of Object.entries(vocabulary))if(key!=='category'&&values.includes(response[key]))result[key]=response[key];
 return result;
}
export async function resolveStoryContext({response,narrative='',invoke,previous=null,timeoutMs=2500}={}){
 let timer, controller;
 try{
  if(response!==undefined)return {context:parse(response),preserve_wardrobe:false,source:'existing_response'};
  if(typeof invoke!=='function')throw Error('No interpreter configured');
  controller=new AbortController();
  const limit=Math.max(50,Math.min(15000,Number.isFinite(timeoutMs)?timeoutMs:2500));
  const timeout=new Promise((_,reject)=>{timer=setTimeout(()=>{controller.abort();reject(Error('Interpreter timeout'))},limit)});
  const answer=await Promise.race([Promise.resolve().then(()=>invoke(interpreterRequest(narrative),{signal:controller.signal})),timeout]);
  return {context:parse(answer),preserve_wardrobe:false,source:'provider'};
 }catch{
  // Fail closed to the last actual wardrobe. New characters use a provisional generic context.
  const context={...(previous??{}),source:'story',scene_id:null,role:null,category:'interpreter_unavailable',alternative_category:previous?.category??'casual'};
  return {context,preserve_wardrobe:!!previous,source:'fallback'};
 }finally{clearTimeout(timer)}
}
export async function resolveStoryAppearance(catalog,data,character,state,event,interpreter={}){
 if(state.processed?.includes(event.event_id))return {state,appearance:state.current,replayed:true};
 const classified=await resolveStoryContext({...interpreter,previous:state.current?.context??null});
 return generateAppearance(catalog,data,character,state,{...event,context:classified.context,preserve_wardrobe:classified.preserve_wardrobe});
}
