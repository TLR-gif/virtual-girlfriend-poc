/* VG chat coordinator 0.1.0. The central Game State owns all committed state.
   The validated Chat Engine owns generation, dice, relationship changes and its independent affinity counters. */
(function(g){
"use strict";
const VERSION="0.1.0";
function fail(code,message){const e=new Error(message);e.code=code;return e;}
function create({engineApi,generateText,rng,timeoutMs,maxAttempts,monitor,appearanceContext,stageWardrobe}={}){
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
   const r={name:p.name,gender:p.gender,relationship_id:p.relationship?.id||p.relationship_id,acquaintance_duration_id:p.known_for?.id||p.acquaintance_duration_id,traits:p.personality||p.personality_traits||{},peculiarity:typeof p.peculiarity==="object"?p.peculiarity.label||p.peculiarity.id:p.peculiarity||""};
   for(const group of ["interests","loves","hates","kinks"])r[group]=p.preferences?.[group]||[];
   for(const key of ["initial_rapport","initial_sexual_attraction","initial_romantic_interest","initial_engagement"])if(p[key]!=null)r[key]=p[key];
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
 async function run(store,token,session,scene,interaction_context){
   const trace=monitor?.enabled?event=>{try{monitor.record({...event,reviewOnly:event.reviewOnly||["turn context","rapport / affinity validation","session result"].includes(event.event),turnId:token.id,characterId:token.characterId});}catch(_){} }:undefined;
   if(trace)trace.review=!!monitor.reviewEnabled;
   const event=(name,details={})=>trace?.({module:"chat",event:name,details});
   const evidence=(name,details)=>{if(trace?.review)trace({module:"Game State",event:name,details,reviewOnly:true});};
   evidence(session.pending?"turn retried":"turn begun",{clock:store.getClock(),scene});
   event(session.pending?"retry":"begin");
   const original=engine.serializeSession(session);
   let durable=original;
   // send() prepares the same dice synchronously before its first await.
   // Capture the promise outcome immediately so a checkpoint error cannot
   // turn a rejected provider request into an unhandled rejection.
   const request=session.pending?engine.retry(session,trace):engine.send(session,token.playerMessage,{channel:scene.channel,situation:scene.situation,interaction_context,memory_context:store.getMemoryContext?.(token.characterId,token.playerMessage),...(appearanceContext?{appearance_context:appearanceContext(store.getSnapshot(),token.characterId)}:{}),appointment_context:store.getAppointmentContext?.(token.characterId)},trace);
   const outcome=Promise.resolve(request).then(turn=>({ok:true,turn}),error=>({ok:false,error}));
   try{
     if(session.pending){
       const candidate=engine.serializeSession(session);
       store.checkpointTurn(token.id,candidate);
       durable=candidate;event("checkpointed");
     }
   }catch(error){
     await outcome;
     // Keep the last successfully validated pending snapshot if the local
     // checkpoint itself failed. Do not commit outside the central store.
     store.saveFailedTurn(token.id,durable);
     event("checkpoint_failed",{code:"CHECKPOINT_FAILED"});
     throw fail("CHECKPOINT_FAILED","Could not checkpoint the turn: "+error.message);
   }
   const result=await outcome;
   if(!result.ok){
     // The engine has not committed; preserve its pending dice/plan.
     store.saveFailedTurn(token.id,engine.serializeSession(session));
     event("failed",{code:result.error?.code||"PROVIDER_ERROR"});
     throw result.error;
   }
   try{
     const appearanceUpdate=stageWardrobe?stageWardrobe(store.getSnapshot(),token.characterId,result.turn.wardrobe_changes):null;
     if(result.turn.wardrobe_changes?.length)event("wardrobe_validated",{applied:!!appearanceUpdate,count:result.turn.wardrobe_changes.length});
     const committed=store.commitChatTurn(token.id,{turn:result.turn,serializedSession:engine.serializeSession(session),appearanceUpdate});
     evidence("turn committed",{clock:store.getClock(),committed});
     if(committed.appointmentFeedback)trace?.({module:"calendar",event:"appointment evaluated",details:committed.appointmentFeedback});
     event("committed",{elapsedMinutes:committed.elapsedMinutes,sceneRevision:committed.sceneRevision});
     return {turn:result.turn,committed};
   }catch(error){
     // The engine committed only in the temporary session; central state
     // remains unchanged on a rejected commit. Recover using its checkpoint.
     store.saveFailedTurn(token.id,durable);
     event("commit_failed",{code:"COMMIT_FAILED"});
     throw fail("COMMIT_FAILED","Could not commit the response: "+error.message);
   }
 }
 async function send(store,value,context={}){
   idle(store);if(store.getPendingTurn())throw fail("PENDING_TURN","Retry or discard the pending turn first.");
   const text=message(value);const {scene,id}=active(store);
   const conversation=ensureConversation(store);
   const session=engine.restoreSession(conversation.engineSession);
   const last=conversation.transcript.at(-1);
   const snapshot=store.getSnapshot();
   const attention=scene.context?.availability?.attention;
   const discipline=snapshot.sceneRuntime?.profiles?.[id]?.schedule?.discipline;
   const interaction_context={...(Number.isFinite(attention)?{availability:attention}:{}),...(Number.isInteger(discipline)?{discipline}:{}),...context,idle_minutes:last?store.getClock().elapsedMinutes-last.gameMinute:0};
   engineApi.validateInteractionContext(interaction_context);
   busy.add(store);
   try{
     const token=store.beginTurn({characterId:id,playerMessage:text});
     return await run(store,token,session,scene,interaction_context);
   }finally{busy.delete(store);}
 }
 async function retry(store){
   idle(store);const token=store.getPendingTurn();
   if(!token)throw fail("NO_PENDING_TURN","No turn to retry.");
   const {scene,id}=active(store);
   if(token.characterId!==id)throw fail("STALE_TURN","Pending turn does not belong to this scene.");
   const session=engine.restoreSession(store.getConversation(id).engineSession);
   busy.add(store);
   try{return await run(store,token,session,scene);}finally{busy.delete(store);}
 }
 function discard(store){
   idle(store);const token=store.getPendingTurn();if(!token)return false;
   const session=engine.restoreSession(store.getConversation(token.characterId).engineSession);
   engine.discardPending(session);
   store.discardPendingTurn(token.id,engine.serializeSession(session));
   if(monitor?.enabled)try{monitor.record({module:"chat",event:"discarded",turnId:token.id,characterId:token.characterId});}catch(_){}
   return true;
 }
 return Object.freeze({adaptProfile,ensureConversation,send,retry,discard,isBusy:store=>!!store&&busy.has(store)});
}
const api=Object.freeze({VERSION,create});
if(typeof module==="object"&&module.exports)module.exports=api;else g.VGChatCoordinator=api;
})(globalThis);
