/*
 * Virtual Girlfriend APP - Game State v0.1.0
 * Browser: window.VGGameState. Node: require().
 * No DOM, network, AI, IndexedDB or dependencies. The host owns these.
 */
(function (root, factory) {
  "use strict";
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.VGGameState = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";
  const VERSION = "0.1.0";
  const SCHEMA = "vg-game-1";
  const CHAT_SCHEMA = "vg-chat-1";
  const MODES = ["quick", "story"];
  const CHANNELS = ["chat", "in_person", "webcam"];
  const RESERVED = new Set(["__proto__", "constructor", "prototype"]);
  const has = (obj, key) => Object.prototype.hasOwnProperty.call(obj, key);
  const object = v => v !== null && typeof v === "object" && !Array.isArray(v)
    && (Object.getPrototypeOf(v) === Object.prototype || Object.getPrototypeOf(v) === null);
  const integer = (v, min = 0) => Number.isSafeInteger(v) && v >= min;
  class StateError extends Error {
    constructor(code, message) { super(message); this.name = "VGStateError"; this.code = code; }
  }
  function check(condition, code, message) {
    if (!condition) throw new StateError(code, message);
  }
  function json(value, seen = new Set()) {
    if (value === null || typeof value === "string" || typeof value === "boolean") return;
    if (typeof value === "number") {
      check(Number.isFinite(value), "INVALID_DATA", "Non-finite number"); return;
    }
    check(Array.isArray(value) || object(value), "INVALID_DATA", "Only plain JSON data are supported");
    check(!seen.has(value), "INVALID_DATA", "Circular reference");
    seen.add(value);
    if (Array.isArray(value)) {
      for (let i = 0; i < value.length; i++) {
        check(has(value, i), "INVALID_DATA", "Sparse array"); json(value[i], seen);
      }
    } else for (const [k,v] of Object.entries(value)) {
      check(!RESERVED.has(k), "INVALID_DATA", "Reserved property: " + k); json(v, seen);
    }
    seen.delete(value);
  }
  function copy(value) { json(value); return JSON.parse(JSON.stringify(value)); }
  function parse(value) {
    try { return copy(typeof value === "string" ? JSON.parse(value) : value); }
    catch (e) { if (e instanceof StateError) throw e; throw new StateError("INVALID_DATA", "Invalid JSON"); }
  }
  function eq(a,b) {
    if (a === b) return true;
    if (a === null || b === null || typeof a !== "object" || typeof b !== "object") return false;
    if (Array.isArray(a) !== Array.isArray(b)) return false;
    const aa=Object.keys(a).sort(), bb=Object.keys(b).sort();
    return aa.length===bb.length && aa.every((k,i)=>k===bb[i] && eq(a[k],b[k]));
  }
  function text(v, name, max=6000) {
    check(typeof v === "string" && v.trim().length > 0 && v.length <= max,
      "INVALID_DATA", "Invalid " + name); return v.trim();
  }
  function id(v, name="id") {
    check(typeof v === "string" && /^[A-Za-z0-9][A-Za-z0-9_.:-]{0,99}$/.test(v) && !RESERVED.has(v),
      "INVALID_ID", "Invalid " + name); return v;
  }
  function uniqueId(prefix) {
    const uuid = typeof globalThis.crypto?.randomUUID === "function" ? globalThis.crypto.randomUUID()
      : Date.now().toString(36) + "-" + Math.random().toString(36).slice(2);
    return prefix + "-" + uuid;
  }
  function profile(value) {
    const p = copy(value);
    check(object(p), "INVALID_PROFILE", "Profile must be an object");
    id(p.id, "profile id"); p.name = text(p.name, "name", 200);
    if (typeof p.age === "number") check(integer(p.age, 18), "INVALID_PROFILE", "Adult profiles only");
    return p;
  }
  // Floating game calendar: UTC arithmetic used solely to avoid real timezone/DST effects.
  // Never interpret these times as real-world appointments or change time on page reload.
  function dateMinute(v) {
    check(typeof v === "string" && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(v),
      "INVALID_TIME", "Use YYYY-MM-DDTHH:mm (game time, no timezone)");
    const ms = Date.parse(v + ":00Z");
    check(Number.isFinite(ms) && new Date(ms).toISOString().slice(0,16) === v,
      "INVALID_TIME", "Invalid game date"); return ms;
  }
  function clockNow(clock) {
    const ms=dateMinute(clock.startAt)+clock.elapsedMinutes*60000;
    check(integer(clock.elapsedMinutes) && Number.isFinite(ms) && Math.abs(ms) <= 8640000000000000,
      "INVALID_TIME", "Invalid elapsed game time");
    const result = new Date(ms).toISOString().slice(0,16);
    dateMinute(result); return result;
  }
  function session(value) {
    const s = parse(value);
    check(object(s) && s.schema === CHAT_SCHEMA && object(s.profile) && object(s.relationship_state)
      && CHANNELS.includes(s.channel) && typeof s.situation === "string" && Array.isArray(s.history)
      && (s.pending === null || object(s.pending)), "INVALID_SESSION", "Unsupported or incomplete chat session");
    const r=s.relationship_state;
    check(integer(r.turns) && integer(r.elapsed_minutes) && integer(r.initial_known_minutes)
      && integer(r.known_minutes) && r.known_minutes===r.initial_known_minutes+r.elapsed_minutes,
      "INVALID_SESSION", "Invalid chat counters");
    for (const k of ["rapport","sexual_attraction","romantic_interest"]) {
      check(typeof r[k] === "number" && Number.isFinite(r[k]) && r[k]>=0 && r[k]<=100,
        "INVALID_SESSION","Invalid relationship value: "+k);
    }
    if(Object.hasOwn(r,"engagement"))check(integer(r.engagement)&&r.engagement<=100,"INVALID_SESSION","Invalid engagement");
    check(s.history.length%2===0 && s.history.every((m,i)=>object(m)
      && m.role===(i%2?"character":"protagonist") && typeof m.content==="string" && m.content.trim()),
      "INVALID_SESSION","Invalid chat history");
    // Full personality/evidence validation belongs to VGChatEngine.restoreSession.
    return s;
  }
  function actorExists(s,a) { return s.player.id===a || has(s.characters,a); }
  function sceneExists(s) { check(s.scene!==null,"NO_SCENE","Start a scene first"); return s.scene; }
  function sceneActor(s,a) {
    id(a,"actor"); check(sceneExists(s).participants.includes(a),"NOT_PRESENT","Actor not in active scene");
  }
  function advance(s, minutes) {
    check(integer(minutes,1), "INVALID_TIME", "Advance by a positive whole number of game minutes");
    s.clock.elapsedMinutes += minutes; clockNow(s.clock);
  }
  function touchScene(s) { if (s.scene) s.scene.revision++; }
  function unlocked(s) { check(s.game.pendingTurn===null,"TURN_ACTIVE","Complete or discard the pending turn first"); }
  function sameScene(s,expected) {
    const sc=sceneExists(s);
    check(object(expected) && sc.id===expected.sceneId && sc.revision===expected.sceneRevision,
      "STALE_SCENE","Scene has changed"); return sc;
  }
  function pending(s,token) {
    const p=s.game.pendingTurn;
    check(p && p.id===token,"STALE_TURN","Missing or outdated pending turn");
    sameScene(s,p); return p;
  }
  function conversation(s,characterId) {
    id(characterId,"characterId");
    check(has(s.conversations,characterId),"NO_CONVERSATION","Conversation does not exist");
    return s.conversations[characterId];
  }
  function stateOf(s) { return s.relationship_state; }
  function samePrevious(before,after) {
    check(eq(before.profile,after.profile),"PROFILE_CHANGED","Chat session profile changed");
    check(eq(stateOf(before),stateOf(after)) && eq(before.history,after.history),
      "TURN_MISMATCH","Failed or discarded turn cannot change committed history or relationship");
  }
  function asRecord(value,label) {
    const v=copy(value); check(object(v),"INVALID_DATA",label+" must be an object"); return v;
  }

  function validate(s) {
    json(s);
    check(object(s) && s.schema===SCHEMA,"UNSUPPORTED_SCHEMA","Unsupported Game State format");
    check(integer(s.revision),"INVALID_STATE","Invalid state revision");
    profile(s.player);
    for(const k of ["characters","relationships","wardrobe","visualState","conversations","memories","images","calendar"]) {
      check(object(s[k]),"INVALID_STATE","Missing state block: "+k);
    }
    check(object(s.game) && MODES.includes(s.game.mode),"INVALID_STATE","Invalid game mode");
    id(s.game.id,"game id");
    check(object(s.clock),"INVALID_STATE","Missing game clock"); clockNow(s.clock);
    for(const [k,v] of Object.entries(s.characters)) {
      id(k); check(profile(v).id===k && k!==s.player.id,"INVALID_PROFILE","Character id conflict");
    }
    for(const k of Object.keys(s.wardrobe).concat(Object.keys(s.visualState))) {
      check(actorExists(s,k),"INVALID_STATE","Unknown actor in visual data");
    }
    for(const k of Object.keys(s.wardrobe)) check(object(s.wardrobe[k]),"INVALID_STATE","Invalid wardrobe");
    for(const k of Object.keys(s.visualState)) check(object(s.visualState[k]),"INVALID_STATE","Invalid visual state");
    if(s.scene!==null) {
      const sc=s.scene;
      check(object(sc)&&integer(sc.revision,1)&&CHANNELS.includes(sc.channel)
        &&typeof sc.situation==="string"&&typeof sc.location==="string"&&Array.isArray(sc.participants)
        &&sc.participants.length===2&&sc.participants[0]===s.player.id&&has(s.characters,sc.participants[1]),
        "INVALID_STATE","Invalid one-character scene");
      id(sc.id,"scene id");
    }
    for(const [k,c] of Object.entries(s.conversations)) {
      check(has(s.characters,k)&&object(c)&&c.characterId===k&&c.playerId===s.player.id,
        "INVALID_STATE","Invalid conversation participants");
      const chat=session(c.engineSession);
      check(Array.isArray(c.transcript)&&c.transcript.length===chat.relationship_state.turns,
        "INVALID_STATE","Transcript and engine turn counter differ");
      let lastMinute=0;
      for(let i=0;i<c.transcript.length;i++){
        const t=c.transcript[i];
        check(object(t)&&t.turnId===i+1&&typeof t.playerMessage==="string"&&t.playerMessage.trim()
          &&typeof t.characterResponse==="string"&&t.characterResponse.trim()
          &&integer(t.gameMinute)&&t.gameMinute>=lastMinute&&t.gameMinute<=s.clock.elapsedMinutes,
          "INVALID_STATE","Invalid transcript turn"); lastMinute=t.gameMinute;
        id(t.sceneId,"transcript scene id");
      }
      check(has(s.relationships,k)&&s.relationships[k].characterId===k
        &&s.relationships[k].playerId===s.player.id&&s.relationships[k].conversationKey===k,
        "INVALID_STATE","Missing or invalid relationship reference");
      // A pending engine turn can only exist in the active host pending turn.
      if(chat.pending) check(s.game.pendingTurn?.characterId===k,"INVALID_STATE","Orphan pending engine turn");
    }
    for(const k of Object.keys(s.relationships)) check(has(s.conversations,k),"INVALID_STATE","Orphan relationship");
    const p=s.game.pendingTurn;
    if(p!==null){
      check(object(p)&&["awaiting","retryable"].includes(p.status),"INVALID_STATE","Invalid pending turn");
      id(p.id); id(p.characterId); text(p.playerMessage,"pending message");
      const sc=sameScene(s,p); check(sc.participants[1]===p.characterId,"INVALID_STATE","Wrong pending participant");
      const c=conversation(s,p.characterId);
      if(c.engineSession.pending) {
        const ep=c.engineSession.pending;
        check(ep.turn_id===c.engineSession.relationship_state.turns+1
          &&ep.snapshot?.message===p.playerMessage,"INVALID_STATE","Engine pending turn mismatch");
      }
    }
    for(const [k,img] of Object.entries(s.images)){
      check(object(img)&&img.id===k&&["pending","ready","failed"].includes(img.status)
        &&integer(img.sceneRevision,1)&&integer(img.gameMinute)&&img.gameMinute<=s.clock.elapsedMinutes,
        "INVALID_STATE","Invalid image entry"); id(k); id(img.sceneId);
      if(img.status==="ready") text(img.assetRef,"asset reference",2048);
    }
    return s;
  }

  function createInitial({player,mode="quick",startAt,gameId=uniqueId("game")}={}) {
    const p=profile(player);
    check(MODES.includes(mode),"INVALID_MODE","Use quick or story");
    dateMinute(startAt);
    return validate({schema:SCHEMA,coreVersion:VERSION,revision:0,player:p,characters:{},relationships:{},
      game:{id:id(gameId),mode,pendingTurn:null},clock:{startAt,elapsedMinutes:0},
      scene:null,wardrobe:{},visualState:{},conversations:{},memories:{},images:{},calendar:{}});
  }

  function createStore(source,sceneController) {
    let current=validate(parse(source));
    check(!current.sceneRuntime||sceneController?.reduce,"SCENE_CONTROLLER_REQUIRED","Restore integrated saves with the scene controller");
    const listeners=new Set();
    function mutate(type,fn) {
      const draft=copy(current);
      const result=fn(draft);
      draft.revision++;
      validate(draft); current=draft;
      for(const listener of [...listeners]) {
        try {listener(copy(current),type);} catch(_) { /* Listener errors cannot undo an accepted operation. */ }
      }
      return result===undefined ? copy(current) : copy(result);
    }
    const api={
      getSnapshot:()=>copy(current),
      serialize:()=>JSON.stringify(current),
      getClock:()=>({...copy(current.clock),now:clockNow(current.clock),
        weekday:new Date(dateMinute(clockNow(current.clock))).getUTCDay()}),
      getRelationship(characterId) {
        // The serialized chat session is the one authoritative source of affinity.
        return copy(conversation(current,characterId).engineSession.relationship_state);
      },
      getConversation(characterId){return copy(conversation(current,characterId));},
      getPendingTurn:()=>copy(current.game.pendingTurn),
      getSceneToken(){const sc=sceneExists(current);return {sceneId:sc.id,sceneRevision:sc.revision};},
      getCurrentImages(){
        const sc=current.scene;
        return copy(sc ? Object.values(current.images).filter(i=>i.status==="ready"
          && i.sceneId===sc.id&&i.sceneRevision===sc.revision) : []);
      },
      subscribe(listener){
        check(typeof listener==="function","INVALID_DATA","Listener must be a function");
        listeners.add(listener);return ()=>listeners.delete(listener);
      },
      addCharacter(character){
        return mutate("character:add",s=>{
          unlocked(s);const p=profile(character);
          check(!actorExists(s,p.id),"DUPLICATE_ID","Actor id already exists");
          s.characters[p.id]=p; s.wardrobe[p.id]={};s.visualState[p.id]={};
        });
      },
      startScene({characterId,channel="chat",situation="",location="",context,sceneId=uniqueId("scene")}={}){
        return mutate("scene:start",s=>{
          unlocked(s);id(characterId);
          check(has(s.characters,characterId),"UNKNOWN_CHARACTER","Character not registered");
          check(CHANNELS.includes(channel),"INVALID_CHANNEL","Invalid conversation channel");
          check(typeof location==="string"&&typeof situation==="string"&&situation.length<=6000,"INVALID_DATA","Invalid scene description");
          if(sceneController)return sceneController.reduce(s,{type:"open",characterId,channel,situation,location,...(context?{context}:{})});
          const used = s.scene?.id===sceneId || Object.values(s.images).some(i=>i.sceneId===sceneId)
            || Object.values(s.conversations).some(c=>c.transcript.some(t=>t.sceneId===sceneId));
          check(!used,"DUPLICATE_ID","Scene id already used");
          s.scene={id:id(sceneId),revision:1,participants:[s.player.id,characterId],channel,situation:situation.trim(),location:location.trim()};
        });
      },
      sceneEvent(event){
        return mutate("scene:event",s=>{unlocked(s);check(sceneController?.reduce,"SCENE_CONTROLLER_REQUIRED","Scene controller unavailable");return sceneController.reduce(s,asRecord(event,"Scene event"));});
      },
      updateScene(patch,expected){
        return mutate("scene:update",s=>{
          unlocked(s);const sc=sameScene(s,expected);
          check(object(patch)&&Object.keys(patch).every(k=>["location","situation","channel"].includes(k)),
            "INVALID_DATA","Only location, situation and channel may change here");
          if(has(patch,"channel"))check(CHANNELS.includes(patch.channel),"INVALID_CHANNEL","Invalid channel");
          for(const k of ["location","situation"])if(has(patch,k))check(typeof patch[k]==="string"&&(k!=="situation"||patch[k].length<=6000),"INVALID_DATA","Invalid "+k);
          if(sceneController&&has(patch,"channel"))return sceneController.reduce(s,{type:"open",characterId:sc.participants[1],channel:patch.channel,situation:patch.situation??sc.situation,location:sc.location});
          const normalized=copy(patch);
          for(const k of ["location","situation"])if(has(normalized,k))normalized[k]=normalized[k].trim();
          Object.assign(sc,normalized);touchScene(s);
        });
      },
      setWardrobe(actor,record,expected){
        return mutate("wardrobe:replace",s=>{
          unlocked(s);sameScene(s,expected);sceneActor(s,actor);
          // Caller must use the future Wardrobe Engine to validate clothing rules first.
          s.wardrobe[actor]=asRecord(record,"Wardrobe");touchScene(s);
        });
      },
      setVisualState(actor,record,expected){
        return mutate("visual:replace",s=>{
          unlocked(s);sameScene(s,expected);sceneActor(s,actor);
          s.visualState[actor]=asRecord(record,"Visual state");touchScene(s);
        });
      },
      advanceClock(minutes){
        return mutate("clock:advance",s=>{unlocked(s);advance(s,minutes);touchScene(s);});
      },
      registerConversation(characterId,serializedSession){
        return mutate("conversation:register",s=>{
          unlocked(s);id(characterId);check(has(s.characters,characterId),"UNKNOWN_CHARACTER","Character not registered");
          check(!has(s.conversations,characterId),"DUPLICATE_CONVERSATION","Reuse this player-character pair");
          const c=session(serializedSession);
          check(c.pending===null&&c.relationship_state.turns===0&&c.relationship_state.elapsed_minutes===0
            &&c.history.length===0,"INVALID_SESSION","Register a fresh session; restore full Game State for existing games");
          s.conversations[characterId]={playerId:s.player.id,characterId,engineSession:c,transcript:[]};
          s.relationships[characterId]={playerId:s.player.id,characterId,conversationKey:characterId};
        });
      },
      beginTurn({characterId,playerMessage,requestId=uniqueId("request")}={}){
        return mutate("turn:begin",s=>{
          unlocked(s);const sc=sceneExists(s);sceneActor(s,characterId);
          check(sc.participants[1]===characterId,"INVALID_TURN","Choose the active character");
          check(sc.status!=="suspended","NO_SCENE","Resume the scene first");
          const c=conversation(s,characterId);
          check(c.engineSession.pending===null,"TURN_ACTIVE","Restore or discard engine pending turn");
          s.game.pendingTurn={id:id(requestId),characterId,sceneId:sc.id,sceneRevision:sc.revision,
            playerMessage:text(playerMessage,"player message"),status:"awaiting"};
          return s.game.pendingTurn;
        });
      },
      checkpointTurn(token,serializedSession){
        return mutate("turn:checkpoint",s=>{
          const p=pending(s,token),c=conversation(s,p.characterId),after=session(serializedSession);
          samePrevious(c.engineSession,after);
          check(after.pending!==null&&after.pending.turn_id===after.relationship_state.turns+1
            &&after.pending.snapshot?.message===p.playerMessage,"TURN_MISMATCH","Wrong pending engine turn");
          check(after.channel===s.scene.channel&&after.situation===s.scene.situation,"TURN_MISMATCH","Wrong pending engine context");
          c.engineSession=after;p.status="awaiting";
        });
      },
      saveFailedTurn(token,serializedSession){
        return mutate("turn:failed",s=>{
          const p=pending(s,token),c=conversation(s,p.characterId),after=session(serializedSession);
          samePrevious(c.engineSession,after);
          if(after.pending) {
            check(after.pending.turn_id===after.relationship_state.turns+1
              &&after.pending.snapshot?.message===p.playerMessage,"TURN_MISMATCH","Wrong failed engine turn");
          }
          c.engineSession=after;p.status="retryable";
        });
      },
      discardPendingTurn(token,serializedSession){
        return mutate("turn:discard",s=>{
          const p=pending(s,token),c=conversation(s,p.characterId),after=session(serializedSession);
          samePrevious(c.engineSession,after);
          check(after.pending===null,"TURN_ACTIVE","First call chatEngine.discardPending(session)");
          c.engineSession=after;s.game.pendingTurn=null;
        });
      },
      commitChatTurn(token,{turn,serializedSession}={}){
        return mutate("turn:commit",s=>{
          const p=pending(s,token),sc=sceneExists(s),c=conversation(s,p.characterId);
          const before=c.engineSession,after=session(serializedSession);
          const b=stateOf(before),a=stateOf(after);
          check(object(turn)&&after.pending===null&&turn.turn_id===b.turns+1&&a.turns===b.turns+1
            &&eq(a,turn.relationship_state)&&eq(before.profile,after.profile),"TURN_MISMATCH","Mismatched completed engine turn");
          check(after.channel===sc.channel&&after.situation===sc.situation,"TURN_MISMATCH","Engine context differs from active scene");
          if(before.pending)check(before.pending.turn_id===turn.turn_id,"TURN_MISMATCH","Unexpected retry turn");
          const reply=text(turn.character_response,"character reply");
          const h=after.history;
          check(h.length>=2&&h[h.length-2].content===p.playerMessage&&h[h.length-1].content===reply,
            "TURN_MISMATCH","Engine history does not match message and reply");
          const delta=a.elapsed_minutes-b.elapsed_minutes;
          check(integer(delta,1),"INVALID_TIME","Invalid engine elapsed time delta");
          advance(s,delta);
          c.engineSession=after;
          c.transcript.push({turnId:turn.turn_id,sceneId:sc.id,channel:sc.channel,
            gameMinute:s.clock.elapsedMinutes,playerMessage:p.playerMessage,characterResponse:reply,...(sc.encounterId?{encounterId:sc.encounterId}:{})});
          s.game.pendingTurn=null;
          if(sceneController)sceneController.reduce(s,{type:"state_change"});else touchScene(s);
          return {turnId:turn.turn_id,elapsedMinutes:delta,clockNow:clockNow(s.clock),sceneId:sc.id,sceneRevision:sc.revision};
        });
      },
      beginSceneImage({imageId=uniqueId("image"),parameters={}}={}){
        return mutate("image:begin",s=>{
          const sc=sceneExists(s);id(imageId);check(!has(s.images,imageId),"DUPLICATE_ID","Image id already used");
          const snapshot={scene:copy(sc),clock:{...s.clock,now:clockNow(s.clock)},
            actors:sc.participants.map(a=>({profile:copy(a===s.player.id?s.player:s.characters[a]),
              wardrobe:copy(s.wardrobe[a]||{}),visualState:copy(s.visualState[a]||{})}))};
          s.images[imageId]={id:imageId,sceneId:sc.id,sceneRevision:sc.revision,gameMinute:s.clock.elapsedMinutes,
            status:"pending",parameters:asRecord(parameters,"Image parameters"),snapshot};
          return s.images[imageId];
        });
      },
      finishSceneImage(imageId,{assetRef,error}={}){
        return mutate("image:finish",s=>{
          id(imageId);check(has(s.images,imageId)&&s.images[imageId].status==="pending","STALE_IMAGE","No pending image");
          const img=s.images[imageId];
          check((assetRef!==undefined)!==(error!==undefined),"INVALID_DATA","Provide assetRef or error, not both");
          if(error!==undefined){img.status="failed";img.error=text(error,"image error",2048);}
          else {img.status="ready";img.assetRef=text(assetRef,"asset reference",2048);}
          const sc=s.scene;
          return {image:img,isCurrent:img.status==="ready"&&!!sc&&sc.id===img.sceneId&&sc.revision===img.sceneRevision};
        });
      }
    };
    return Object.freeze(api);
  }

  return Object.freeze({VERSION,SCHEMA,CHAT_SCHEMA,StateError,
    createGame:options=>createStore(createInitial(options),options?.sceneController),
    restoreGame:(serialized,options)=>createStore(serialized,options?.sceneController),
    validateSnapshot:serialized=>copy(validate(parse(serialized)))});
});
