/* VG chat coordinator 0.1.0. The central Game State owns all committed state.
   The validated Chat Engine owns generation, dice, relationship changes and turn duration. */
(function(g){
"use strict";
const VERSION="0.1.0";
const safeObserver=fn=>typeof fn==="function"?(...args)=>{try{fn(...args);}catch(_){}}:undefined;
function fail(code,message){const e=new Error(message);e.code=code;return e;}
function create({engineApi,generateText,rng,timeoutMs,maxAttempts,appearanceContext,stageWardrobe}={}){
 if(!engineApi?.createEngine||engineApi.VERSION!=="1.0.0")throw fail("ENGINE_VERSION","Expected VGChatEngine 1.0.0.");
 const engine=engineApi.createEngine({generateText,rng,timeoutMs,maxAttempts});
 const busy=new WeakSet();
 function active(store){
   const snap=store.getSnapshot(),scene=snap.scene;
   if(!scene)throw fail("NO_SCENE","Start a conversation first.");
   const id=scene.participants[1];const profile=snap.characters[id];
   if(!profile||!Number.isInteger(profile.age)||profile.age<18||profile.age>120)throw fail("INVALID_PROFILE","An adult character profile is required.");
   if(!Number.isInteger(snap.player.age)||snap.player.age<18||snap.player.age>120)throw fail("INVALID_PROFILE","An adult player profile is required.");
   return {snap,scene,id,profile};
 }
 function adaptProfile(p){
   if(!p||!Number.isInteger(p.age)||p.age<18||p.age>120)throw fail("INVALID_PROFILE","An adult character profile is required.");
   const r={name:p.name,gender:p.gender,relationship_id:p.relationship?.id||p.relationship_id,acquaintance_duration_id:p.known_for?.id||p.acquaintance_duration_id,traits:p.personality||p.personality_traits||{},peculiarity:p.peculiarity||""};
   for(const group of ["interests","loves","hates","kinks"])r[group]=p.preferences?.[group]||[];
   for(const key of ["initial_rapport","initial_sexual_attraction","initial_romantic_interest"])if(p[key]!=null)r[key]=p[key];
   // Reject unknown IDs, never silently reinterpret trait or preference data.
   return engineApi.normalizeProfile(r);
 }
 function ensureConversation(store){
   const {snap,scene,id,profile}=active(store);
   if(!Object.hasOwn(snap.conversations,id)){
     if(store.getPendingTurn())throw fail("TURN_ACTIVE","Finish the current turn first.");
     const session=engine.createSession({profile:adaptProfile(profile),channel:scene.channel,situation:scene.situation,mode:"combined"});
     store.registerConversation(id,engine.serializeSession(session));
   }
   return store.getConversation(id);
 }
 function idle(store){
   if(busy.has(store))throw fail("TURN_BUSY","Please wait for the current response.");
 }
 function message(value){
   const t=typeof value==="string"?value.trim():"";
   if(!t||t.length>6000)throw fail("INVALID_MESSAGE","Write a message of 1–6000 characters.");
   return t;
 }
 async function run(store,token,session,scene,trace){
   const original=engine.serializeSession(session);
   let durable=original;
   // send() prepares the same dice synchronously before its first await.
   // Capture the promise outcome immediately so a checkpoint error cannot
   // turn a rejected provider request into an unhandled rejection.
   const request=session.pending?engine.retry(session,trace):engine.send(session,token.playerMessage,{channel:scene.channel,situation:scene.situation,...(appearanceContext?{appearance_context:appearanceContext(store.getSnapshot(),token.characterId)}:{})},trace);
   const outcome=Promise.resolve(request).then(turn=>({ok:true,turn}),error=>({ok:false,error}));
   try{
     if(session.pending){
       const candidate=engine.serializeSession(session);
       store.checkpointTurn(token.id,candidate);
       durable=candidate;
       if(trace)trace("Game State","pending turn checkpoint",{id:token.id,clock:store.getClock()});
     }
   }catch(error){
     await outcome;
     // Keep the last successfully validated pending snapshot if the local
     // checkpoint itself failed. Do not commit outside the central store.
     store.saveFailedTurn(token.id,durable);
     if(trace)trace("Game State","checkpoint rejected",{error:error.message});
     throw fail("CHECKPOINT_FAILED","Could not checkpoint the turn: "+error.message);
   }
   const result=await outcome;
   if(!result.ok){
     // The engine has not committed; preserve its pending dice/plan.
     store.saveFailedTurn(token.id,engine.serializeSession(session));
     if(trace)trace("Game State","turn failed; checkpoint retained",{clock:store.getClock(),error:String(result.error?.message||result.error)});
     throw result.error;
   }
   try{
     const appearanceUpdate=stageWardrobe?stageWardrobe(store.getSnapshot(),token.characterId,result.turn.wardrobe_changes):null;
     if(trace&&result.turn.wardrobe_changes?.length)trace("Wardrobe Core",appearanceUpdate?"clothing changes validated":"clothing changes not applied",appearanceUpdate?.events||[]);
     const committed=store.commitChatTurn(token.id,{turn:result.turn,serializedSession:engine.serializeSession(session),appearanceUpdate});
     if(trace)trace("Game State","turn committed",{clock:store.getClock(),committed});
     return {turn:result.turn,committed};
   }catch(error){
     // The engine committed only in the temporary session; central state
     // remains unchanged on a rejected commit. Recover using its checkpoint.
     store.saveFailedTurn(token.id,durable);
     if(trace)trace("Game State","commit rejected",{error:error.message});
     throw fail("COMMIT_FAILED","Could not commit the response: "+error.message);
   }
 }
 async function send(store,value,trace){
   if(trace)trace=safeObserver(trace);
   idle(store);if(store.getPendingTurn())throw fail("PENDING_TURN","Retry or discard the pending turn first.");
   const text=message(value);const {scene,id}=active(store);
   const conversation=ensureConversation(store);
   const session=engine.restoreSession(conversation.engineSession);
   busy.add(store);
   try{
     const token=store.beginTurn({characterId:id,playerMessage:text});
     if(trace)trace("Game State","turn begun",{id:token.id,clock:store.getClock(),scene});
     return await run(store,token,session,scene,trace);
   }finally{busy.delete(store);}
 }
 async function retry(store,trace){
   if(trace)trace=safeObserver(trace);
   idle(store);const token=store.getPendingTurn();
   if(!token)throw fail("NO_PENDING_TURN","No turn to retry.");
   const {scene,id}=active(store);
   if(token.characterId!==id)throw fail("STALE_TURN","Pending turn does not belong to this scene.");
   const session=engine.restoreSession(store.getConversation(id).engineSession);
   busy.add(store);
   try{if(trace)trace("Game State","turn retried",{id:token.id,clock:store.getClock(),scene});return await run(store,token,session,scene,trace);}finally{busy.delete(store);}
 }
 function discard(store){
   idle(store);const token=store.getPendingTurn();if(!token)return false;
   const session=engine.restoreSession(store.getConversation(token.characterId).engineSession);
   engine.discardPending(session);
   store.discardPendingTurn(token.id,engine.serializeSession(session));
   return true;
 }
 return Object.freeze({adaptProfile,ensureConversation,send,retry,discard,isBusy:store=>!!store&&busy.has(store)});
}
const api=Object.freeze({VERSION,TRACE_VERSION:"0.2.0",create});
if(typeof module==="object"&&module.exports)module.exports=api;else g.VGChatCoordinator=api;
})(globalThis);
