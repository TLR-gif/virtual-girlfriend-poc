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
  const VERSION = "0.2.0";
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
    const seconds=clock.elapsedSeconds??clock.elapsedMinutes*60;
    check(integer(seconds)&&Math.floor(seconds/60)===clock.elapsedMinutes,"INVALID_TIME","Inconsistent clock seconds");
    const ms=dateMinute(clock.startAt)+seconds*1000;
    check(integer(clock.elapsedMinutes) && Number.isFinite(ms) && Math.abs(ms) <= 8640000000000000,
      "INVALID_TIME", "Invalid elapsed game time");
    const result = new Date(ms).toISOString().slice(0,16);
    dateMinute(result); return result;
  }
  const ROMANTIC_STATUSES=["none","romantic_partners","spouses","ex_partners"];
  const COMMITMENTS=["unspecified","exclusive","open","nonexclusive"];
  const RELATIONSHIP_KINDS=["start_relationship","reconcile","breakup","set_commitment","end_friendship"];
  const BONDS=["strangers","acquaintances","friends","close_friends"];
  function partnered(status){return status==="romantic_partners"||status==="spouses";}
  function lifecycle(r){
    const value=has(r,"lifecycle")?r.lifecycle:{romantic_status:ROMANTIC_STATUSES.includes(r.original_relationship_id)?r.original_relationship_id:"none",
      commitment:"unspecified",former_friends:r.original_relationship_id==="former_friends"};
    check(object(value)&&ROMANTIC_STATUSES.includes(value.romantic_status)&&COMMITMENTS.includes(value.commitment)
      &&typeof value.former_friends==="boolean"&&(partnered(value.romantic_status)||value.commitment==="unspecified"),
      "INVALID_SESSION","Invalid relationship lifecycle");
    return value;
  }
  function sourceQuote(quote,source){return typeof quote==="string"&&quote.length>=2&&quote.length<=260&&quote.trim()===quote&&source.includes(quote);}
  function checkRelationshipEvent(event,before,after,playerMessage,reply,turnId){
    const from=lifecycle(before),to=lifecycle(after);
    if(!event){
      check(from.romantic_status===to.romantic_status&&from.commitment===to.commitment
        &&(from.former_friends===to.former_friends||from.former_friends&&!to.former_friends&&["friends","close_friends"].includes(after.bond_id)),
        "TURN_MISMATCH","Relationship changed without a confirmed event"); return;
    }
    check(object(event)&&RELATIONSHIP_KINDS.includes(event.kind)&&event.turn===turnId
      &&eq(event.from,from)&&eq(event.to,to)&&typeof event.reason==="string"&&event.reason.trim()&&event.reason.length<=300,
      "TURN_MISMATCH","Invalid relationship event");
    const p=sourceQuote(event.player_evidence,playerMessage),c=sourceQuote(event.character_evidence,reply);
    check((p||event.player_evidence==="")&&(c||event.character_evidence===""),"TURN_MISMATCH","Unverified relationship evidence");
    const ordinaryFriendship=from.former_friends===to.former_friends||from.former_friends&&!to.former_friends&&["friends","close_friends"].includes(after.bond_id);
    const kind=event.kind;
    const valid=kind==="start_relationship"?p&&c&&from.romantic_status==="none"&&to.romantic_status==="romantic_partners"&&ordinaryFriendship:
      kind==="reconcile"?p&&c&&from.romantic_status==="ex_partners"&&to.romantic_status==="romantic_partners"&&ordinaryFriendship:
      kind==="breakup"?(p||c)&&partnered(from.romantic_status)&&to.romantic_status==="ex_partners"&&to.commitment==="unspecified"&&ordinaryFriendship:
      kind==="set_commitment"?p&&c&&partnered(from.romantic_status)&&to.romantic_status===from.romantic_status&&to.commitment!=="unspecified"&&to.commitment!==from.commitment&&ordinaryFriendship:
      (p||c)&&["friends","close_friends"].includes(before.bond_id)&&after.bond_id==="acquaintances"&&to.former_friends
        &&from.romantic_status===to.romantic_status&&from.commitment===to.commitment;
    check(valid,"TURN_MISMATCH","Invalid relationship transition");
  }
  function relationshipMemory(s,characterId,turn,scene,before,after){
    const explicit=turn.changes?.relationship_event??null,bond=turn.changes?.bond_transition??null;
    const source=s.conversations[characterId].transcript.at(-1);
    checkRelationshipEvent(explicit,before,after,source.playerMessage,source.characterResponse,turn.turn_id);
    if(bond)check(bond.turn===turn.turn_id&&bond.from===before.bond_id&&bond.to===after.bond_id&&BONDS.includes(bond.from)&&BONDS.includes(bond.to)&&bond.from!==bond.to
      &&typeof bond.reason==="string"&&bond.reason.trim(),"TURN_MISMATCH","Invalid bond transition");
    check(before.bond_id===after.bond_id||!!bond,"TURN_MISMATCH","Social bond changed without a confirmed transition");
    if(!explicit&&!bond)return;
    const bucket=s.memories[characterId]??(s.memories[characterId]={});
    check(object(bucket),"INVALID_STATE","Invalid memory bucket");
    if(!has(bucket,"relationshipEvents"))bucket.relationshipEvents=[];
    check(Array.isArray(bucket.relationshipEvents),"INVALID_STATE","Invalid relationship memories");
    // Stable per-game/per-character/turn IDs, stored atomically with the transcript.
    for(const [kind,event] of [["relationship",explicit],["social_bond",bond]]){
      if(!event||(kind==="social_bond"&&explicit?.kind==="end_friendship"))continue;
      const eventId="relationship:"+turn.turn_id+":"+kind;
      check(!bucket.relationshipEvents.some(e=>e.id===eventId),"TURN_MISMATCH","Duplicate relationship memory");
      bucket.relationshipEvents.push({id:eventId,category:"relationship",milestone:true,characterId,playerId:s.player.id,gameId:s.game.id,
        sourceTurnId:turn.turn_id,sceneId:scene.id,...(source.encounterId?{encounterId:source.encounterId}:{}),channel:scene.channel,gameMinute:s.clock.elapsedMinutes,kind,event:copy(event)});
    }
  }
  function session(value) {
    const s = parse(value);
    check(object(s) && s.schema === CHAT_SCHEMA && object(s.profile) && object(s.relationship_state)
      && CHANNELS.includes(s.channel) && typeof s.situation === "string" && Array.isArray(s.history)
      && (s.pending === null || object(s.pending)), "INVALID_SESSION", "Unsupported or incomplete chat session");
    const r=s.relationship_state;
    lifecycle(r);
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
  function elapsed(s){return s.clock.elapsedSeconds??s.clock.elapsedMinutes*60;}
  function advance(s, seconds) {
    check(integer(seconds), "INVALID_TIME", "Advance by whole nonnegative game seconds");
    s.clock.elapsedSeconds=elapsed(s)+seconds;
    s.clock.elapsedMinutes=Math.floor(s.clock.elapsedSeconds/60);
    clockNow(s.clock);
  }
  // Word duration belongs to the game clock; the chat engine retains its own
  // affinity/session counters for backward compatibility.
  function visibleWords(value){return (value.match(/[\p{L}\p{N}]+(?:['’\-][\p{L}\p{N}]+)*/gu)||[]).length;}
  function clockDisplay(clock){const now=clockNow(clock);return now.slice(8,10)+"/"+now.slice(5,7)+"/"+now.slice(2,4)+" "+now.slice(11,16);}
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

  // Memory & Knowledge v0.2. The Game State transaction owns all writes.
  // Records carry knowledge provenance; conversation text/history remains authoritative.
  const MEMORY_KINDS=["experience","fact","assumption","secret"];
  const memoryWords=v=>new Set(String(v).toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g,"").match(/[\p{L}\p{N}]{3,}/gu)||[]);
  function memoryOwner(s,owner) {
    id(owner,"memory owner");check(has(s.characters,owner),"UNKNOWN_CHARACTER","Unknown memory owner");
    return s.memories[owner]?.records||[];
  }
  function validateMemory(s) {
    for(const [owner,bucket] of Object.entries(s.memories)){
      check(object(bucket),"INVALID_MEMORY","Invalid memory bucket");
      const records=memoryOwner(s,owner);
      if(bucket.appointmentEvents!==undefined)check(Array.isArray(bucket.appointmentEvents)&&bucket.appointmentEvents.every(m=>object(m)&&m.characterId===owner&&m.playerId===s.player.id&&m.gameId===s.game.id&&integer(m.gameMinute)&&m.gameMinute<=s.clock.elapsedMinutes&&typeof m.id==="string"&&typeof m.type==="string"&&object(m.terms)&&object(m.terms.location)&&typeof m.terms.location.label==="string"),"INVALID_MEMORY","Invalid appointment memory provenance");
      check(Array.isArray(records),"INVALID_MEMORY","Invalid memory records");
      const ids=new Set();
      for(const r of records){
        check(object(r)&&r.owner===owner&&MEMORY_KINDS.includes(r.kind)&&!ids.has(r.id)
          &&typeof r.topic==="string"&&r.topic.length<=80&&r.topic.trim()&&typeof r.content==="string"&&r.content.length<=500&&r.content.trim()
          &&integer(r.gameMinute)&&r.gameMinute<=s.clock.elapsedMinutes&&integer(r.importance,1)&&r.importance<=5
          &&integer(r.frequency,1)&&Array.isArray(r.observations)&&r.observations.length===r.frequency&&r.observations.every(x=>typeof x==="string"&&x.length<=200)&&new Set(r.observations).size===r.frequency&&integer(r.certainty)&&r.certainty<=100&&typeof r.private==="boolean"
          &&["current","disputed","superseded"].includes(r.status)&&object(r.source)
          &&["turn","event"].includes(r.source.type),"INVALID_MEMORY","Invalid memory record");
        id(r.id);ids.add(r.id);
        check(r.kind!=="assumption"||r.certainty<100,"INVALID_MEMORY","Assumption cannot be certain");
        if(r.source.type==="turn"){
          const t=s.conversations[owner]?.transcript?.find(t=>t.turnId===r.source.turnId);
          check(t&&t.sceneId===r.source.sceneId&&["player","character"].includes(r.source.speaker)
            &&typeof r.source.evidence==="string"&&r.source.evidence.length>0&&r.source.evidence.length<=500
            &&(r.source.speaker==="player"?t.playerMessage:t.characterResponse).includes(r.source.evidence),
            "INVALID_MEMORY","Memory evidence does not belong to owner");
        }else id(r.source.eventId,"memory event");
      }
    }
  }
  function addMemory(s,owner,input,source) {
    const records=memoryOwner(s,owner);
    check(object(input)&&MEMORY_KINDS.includes(input.kind),"INVALID_MEMORY","Unknown memory kind");
    const topic=text(input.topic,"memory topic",80).toLowerCase().replace(/\s+/g," ");
    const content=text(input.content,"memory content",500);
    const importance=input.importance??3;
    check(integer(importance,1)&&importance<=5,"INVALID_MEMORY","Invalid importance");
    const certainty=input.kind==="assumption"?Math.min(70,input.certainty??50):input.certainty??100;
    check(integer(certainty)&&certainty<=100,"INVALID_MEMORY","Invalid certainty");
    const privateRecord=input.kind==="secret"||input.private===true;
    const observation=source.type==="turn"?"turn:"+source.turnId+":"+source.speaker:"event:"+source.eventId;
    const correction=input.correction===true&&input.kind==="fact";
    const existing=records.find(r=>r.kind===input.kind&&r.topic===topic&&r.content===content&&r.private===privateRecord&&r.status!=="superseded");
    if(existing){
      if(existing.observations.includes(observation))return existing;
      existing.observations.push(observation);existing.frequency++;existing.gameMinute=s.clock.elapsedMinutes;existing.importance=Math.max(existing.importance,importance);
      if(correction){
        existing.status="current";
        for(const r of records)if(r!==existing&&r.kind==="fact"&&r.topic===topic)r.status="superseded";
      }
      return existing;
    }
    const conflicts=records.filter(r=>r.kind===input.kind&&r.topic===topic&&r.status!=="superseded"&&r.content!==content);
    // Only explicit corrections replace facts; contradictory statements remain visible as disputed.
    const disputed=input.kind==="fact"&&conflicts.length>0&&!correction;
    if(input.kind==="fact")for(const r of conflicts)r.status=correction?"superseded":"disputed";
    const record={id:"memory-"+(records.length+1),owner,kind:input.kind,topic,content,gameMinute:s.clock.elapsedMinutes,
      source:copy(source),importance,frequency:1,observations:[observation],certainty,private:privateRecord,status:disputed?"disputed":"current"};
    if(!has(s.memories,owner))s.memories[owner]={};
    if(!has(s.memories[owner],"records"))s.memories[owner].records=records;
    records.push(record);return record;
  }
  function captureMemory(s,owner,t,events) {
    if(!Array.isArray(events))return;
    for(const e of events.slice(0,4)){
      if(!object(e)||!MEMORY_KINDS.includes(e.kind)||typeof e.topic!=="string"||!e.topic.trim()||e.topic.length>80
        ||typeof e.evidence!=="string"||!e.evidence.trim()||e.evidence.length>500
        ||!["player","character"].includes(e.speaker))continue;
      const utterance=e.speaker==="player"?t.playerMessage:t.characterResponse;
      if(!utterance.includes(e.evidence))continue;
      // Do not turn the model's paraphrase into a confirmed fact. Store the witnessed quotation.
      // Character-generated statements are experiences/reported statements, not facts about the player.
      if(e.kind==="fact"&&e.speaker!=="player")continue;
      const content=e.kind==="assumption"?e.content:e.evidence;
      if(typeof content!=="string"||!content.trim()||content.length>500)continue;
      // Explicit correction must be grounded in the actual player wording, not just model classification.
      const correction=e.correction===true&&e.speaker==="player"&&/\b(actually|correction|instead|no longer|sorry|rather|en realidad|rectifico|corrijo|ya no|me equivoqu[eé]|perd[oó]n)\b/i.test(e.evidence);
      addMemory(s,owner,{kind:e.kind,topic:e.topic,content,private:e.private===true,importance:integer(e.importance,1)&&e.importance<=5?e.importance:3,
        correction,certainty:e.kind==="assumption"?50:100},{type:"turn",turnId:t.turnId,sceneId:t.sceneId,speaker:e.speaker,evidence:e.evidence});
    }
  }
  function knownMemories(s,owner) {
    const records=memoryOwner(s,owner);
    const privateTurns=new Set(records.filter(r=>r.private).flatMap(r=>(r.observations||[]).filter(o=>o.startsWith("turn:")).map(o=>Number(o.split(":")[1]))));
    // Relationship Engine keeps the validated canonical milestone; project it into the same retrieval model.
    const milestones=(s.memories[owner]?.relationshipEvents||[]).map(m=>{
      const e=m.event;
      const content=m.kind==="relationship"?
        e.kind.replaceAll("_"," ")+": "+e.to.romantic_status.replaceAll("_"," ")+", commitment "+e.to.commitment:
        "Social bond changed from "+e.from+" to "+e.to;
      return {id:m.id,owner,kind:"experience",topic:"relationship",content,gameMinute:m.gameMinute,
        source:{type:"event",eventId:m.id},importance:5,frequency:1,certainty:100,
        private:privateTurns.has(m.sourceTurnId),status:"current"};
    });
    const appointments=(s.memories[owner]?.appointmentEvents||[]).map(m=>({
      id:m.id,owner,kind:"experience",topic:"appointment",
      content:(m.type.replaceAll("_"," ")+" at "+m.terms.location.label).slice(0,500),
      gameMinute:m.gameMinute,source:{type:"event",eventId:m.id},importance:4,frequency:1,certainty:100,private:false,status:"current"
    }));
    return [...records,...milestones,...appointments];
  }
  function memoryContext(s,owner,query="") {
    const records=knownMemories(s,owner),words=memoryWords(query),now=s.clock.elapsedMinutes;
    const relevance=r=>{
      const matches=[...memoryWords(r.topic+" "+r.content)].filter(w=>words.has(w)).length;
      return r.importance*3+Math.log2(1+r.frequency)*2+8/(1+Math.max(0,now-r.gameMinute)/1440)+matches*8;
    };
    const selected=records.filter(r=>!r.private&&r.status!=="superseded")
      .sort((a,b)=>relevance(b)-relevance(a)||b.gameMinute-a.gameMinute||a.id.localeCompare(b.id)).slice(0,8);
    const facts=[],assumptions=[],experiences=[];
    for(const r of selected){
      const entry={topic:r.topic,content:r.content,status:r.status,certainty:r.certainty,gameMinute:r.gameMinute,
        source:r.source.type==="turn"?"reported by "+r.source.speaker:"confirmed game event"};
      (r.kind==="fact"?facts:r.kind==="assumption"?assumptions:experiences).push(entry);
    }
    // Extractive scene summaries are derived from the canonical transcript, never a second transcript.
    // Exclude any turn marked private; the recent engine history already contains only this pair.
    const privateTurns=new Set(records.filter(r=>r.private).flatMap(r=>(r.observations||[]).filter(o=>o.startsWith("turn:")).map(o=>Number(o.split(":")[1]))));
    const groups=new Map();
    for(const t of s.conversations[owner]?.transcript||[]){
      if(t.sceneId===s.scene?.id||privateTurns.has(t.turnId))continue;
      const g=groups.get(t.sceneId)||{sceneId:t.sceneId,channel:t.channel,firstTurn:t.turnId,turns:0,lastTurn:t.turnId,gameMinute:t.gameMinute,excerpt:""};
      g.turns++;g.lastTurn=t.turnId;g.gameMinute=t.gameMinute;
      const excerpt="Player: "+t.playerMessage.slice(0,140)+" / Character: "+t.characterResponse.slice(0,140);
      if(!g.excerpt||[...memoryWords(excerpt)].some(w=>words.has(w)))g.excerpt=excerpt;
      groups.set(t.sceneId,g);
    }
    const summaries=[...groups.values()].sort((a,b)=>b.gameMinute-a.gameMinute).slice(0,3);
    const context={facts,assumptions,experiences,summaries};
    while(JSON.stringify(context).length>11000){
      const largest=[facts,assumptions,experiences,summaries].sort((a,b)=>JSON.stringify(b).length-JSON.stringify(a).length)[0];
      if(!largest.length)break;
      largest.pop();
    }
    return context;
  }
  function rememberAppointments(s,effects,eventId){
    for(const effect of effects){
      if(!["appointment_confirmed","appointment_cancelled","appointment_rejected","appointment_started","appointment_finished","appointment_missed"].includes(effect.type))continue;
      const a=s.calendar.appointments[effect.appointmentId];
      const characterId=a?.participants.find(x=>x!==s.player.id);
      if(!characterId||!has(s.characters,characterId))continue;
      const bucket=s.memories[characterId]??(s.memories[characterId]={});
      const list=bucket.appointmentEvents??(bucket.appointmentEvents=[]);
      const eventKey="appointment:"+eventId+":"+effect.type+":"+a.id;
      if(!list.some(m=>m.id===eventKey))list.push({id:eventKey,category:"appointment",characterId,playerId:s.player.id,gameId:s.game.id,gameMinute:s.clock.elapsedMinutes,type:effect.type,appointmentId:a.id,terms:copy(a.terms)});
    }
  }
  function validateCalendarBlock(s,c){
    if(Object.keys(c).length===0)return; // support existing vg-game-1 snapshots
    check(c.version===1&&object(c.appointments)&&object(c.events),"INVALID_CALENDAR","Invalid Schedule Engine calendar");
    function terms(t,actors){
      check(object(t)&&Number.isSafeInteger(t.start)&&Number.isSafeInteger(t.end)&&t.end>t.start&&t.end-t.start<=1440&&object(t.location)&&object(t.travel),"INVALID_CALENDAR","Invalid appointment terms");
      check([t.location.cityId,t.location.placeId].every(x=>typeof x==="string"&&/^[A-Za-z0-9][A-Za-z0-9_.:/-]{0,199}$/.test(x)),"INVALID_CALENDAR","Invalid map identifiers");text(t.location.label,"place label",6000);
      for(const actor of actors)check(object(t.travel[actor])&&integer(t.travel[actor].before)&&integer(t.travel[actor].after)&&t.travel[actor].before<=1440&&t.travel[actor].after<=1440,"INVALID_CALENDAR","Invalid travel estimate");
    }
    for(const [k,a] of Object.entries(c.appointments)){
      id(k);
      check(object(a)&&a.id===k&&Array.isArray(a.participants)&&a.participants.length===2&&new Set(a.participants).size===2&&a.participants.includes(s.player.id)&&a.participants.every(x=>actorExists(s,x)),"INVALID_CALENDAR","Unknown appointment participant");
      check(["proposed","confirmed","travelling","in_progress","completed","cancelled","rejected","missed"].includes(a.status),"INVALID_CALENDAR","Invalid appointment status");
      terms(a.terms,a.participants);
      check(Array.isArray(a.accepted)&&a.accepted.every(x=>a.participants.includes(x))&&object(a.arrivals)&&Array.isArray(a.history),"INVALID_CALENDAR","Invalid appointment history");
      if(a.pending){terms(a.pending.terms,a.participants);check(Array.isArray(a.pending.accepted)&&a.pending.accepted.every(x=>a.participants.includes(x)),"INVALID_CALENDAR","Invalid amendment");}
    }
    for(const [k,e] of Object.entries(c.events)){id(k);check(object(e)&&object(e.event)&&e.event.id===k&&Number.isSafeInteger(e.at),"INVALID_CALENDAR","Invalid agenda event");}
    if(has(c,"lastAt"))check(Number.isSafeInteger(c.lastAt),"INVALID_CALENDAR","Invalid agenda clock");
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
    validateCalendarBlock(s,s.calendar);
    for(const k of Object.keys(s.wardrobe).concat(Object.keys(s.visualState))) {
      check(actorExists(s,k),"INVALID_STATE","Unknown actor in visual data");
    }
    validateCalendarBlock(s,s.calendar);
    for(const k of Object.keys(s.wardrobe)) check(object(s.wardrobe[k]),"INVALID_STATE","Invalid wardrobe");
    for(const k of Object.keys(s.visualState)) check(object(s.visualState[k]),"INVALID_STATE","Invalid visual state");
    // Optional on old vg-game-1 snapshots; a removed contact remains a world character.
    if(has(s,"removedContacts")){
      check(object(s.removedContacts),"INVALID_STATE","Invalid removed contacts");
      for(const [k,v] of Object.entries(s.removedContacts)){
        check(has(s.characters,k)&&object(v)&&integer(v.gameMinute)&&v.gameMinute<=s.clock.elapsedMinutes,"INVALID_STATE","Invalid removed contact");
        check(s.scene?.participants[1]!==k,"CONTACT_REMOVED","Removed contact cannot have a current scene");
        check(!Object.values(s.calendar.appointments??{}).some(a=>a.participants.includes(k)&&["proposed","confirmed","travelling","in_progress"].includes(a.status)),"CONTACT_REMOVED","Removed contact cannot have a live appointment");
      }
    }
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
      const events=s.memories[k]?.relationshipEvents;
      if(events!==undefined){
        check(Array.isArray(events),"INVALID_STATE","Invalid relationship memories");
        const seen=new Set();
        for(const m of events){
          const source=c.transcript[m?.sourceTurnId-1];
          check(object(m)&&source&&m.id==="relationship:"+source.turnId+":"+m.kind&&!seen.has(m.id)&&m.category==="relationship"&&m.milestone===true
            &&m.characterId===k&&m.playerId===s.player.id&&m.gameId===s.game.id&&m.sceneId===source.sceneId&&m.encounterId===source.encounterId&&m.channel===source.channel
            &&m.gameMinute===source.gameMinute&&object(m.event)&&m.event.turn===source.turnId,"INVALID_STATE","Invalid relationship memory provenance");
          if(m.kind==="relationship"){
            const e=m.event;
            check(RELATIONSHIP_KINDS.includes(e.kind)&&object(e.from)&&object(e.to)&&typeof e.reason==="string"&&e.reason.trim()
              &&(e.player_evidence===""||sourceQuote(e.player_evidence,source.playerMessage))
              &&(e.character_evidence===""||sourceQuote(e.character_evidence,source.characterResponse)),
              "INVALID_STATE","Invalid relationship memory evidence");
          }else check(m.kind==="social_bond"&&BONDS.includes(m.event.from)&&BONDS.includes(m.event.to)&&m.event.from!==m.event.to,"INVALID_STATE","Invalid bond memory");
          seen.add(m.id);
        }
      }
      check(has(s.relationships,k)&&s.relationships[k].characterId===k
        &&s.relationships[k].playerId===s.player.id&&s.relationships[k].conversationKey===k,
        "INVALID_STATE","Missing or invalid relationship reference");
      // A pending engine turn can only exist in the active host pending turn.
      if(chat.pending) check(s.game.pendingTurn?.characterId===k,"INVALID_STATE","Orphan pending engine turn");
    }
    for(const k of Object.keys(s.relationships)) check(has(s.conversations,k),"INVALID_STATE","Orphan relationship");
    validateMemory(s);
    for(const [k,v] of Object.entries(s.memories))if(v?.relationshipEvents!==undefined)check(has(s.conversations,k),"INVALID_STATE","Orphan relationship memory");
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

  function createInitial({player,mode="quick",startAt="2026-12-31T23:55",gameId=uniqueId("game")}={}) {
    const p=profile(player);
    check(MODES.includes(mode),"INVALID_MODE","Use quick or story");
    dateMinute(startAt);
    return validate({schema:SCHEMA,coreVersion:VERSION,revision:0,player:p,characters:{},relationships:{},
      game:{id:id(gameId),mode,pendingTurn:null},clock:{startAt,elapsedMinutes:0,elapsedSeconds:0},
      scene:null,wardrobe:{},visualState:{},conversations:{},memories:{},images:{},calendar:{},removedContacts:{}});
  }

  function createStore(source,sceneController) {
    let current=validate(parse(source));
    check(!current.sceneRuntime||sceneController?.reduce,"SCENE_CONTROLLER_REQUIRED","Restore integrated saves with the scene controller");
    sceneController?.validateMovement?.(current);
    const listeners=new Set();
    function tick(s){
      const arrivals=sceneController?.tickMovement?.(s)??[];
      const calendar=sceneController?.tickCalendar?.(s);
      if(calendar)rememberAppointments(s,calendar.effects,calendar.eventId);
      return arrivals;
    }
    function advanceAndTick(s,seconds){
      check(integer(seconds),"INVALID_TIME","Invalid seconds");
      const end=elapsed(s)+seconds, arrivals=[];
      check(Number.isSafeInteger(end),"INVALID_TIME","Elapsed time out of range");
      // Process arrival at its precise game second before applying remaining
      // time; multiple travellers share this same clock.
      let next=sceneController?.nextMovementArrival?.(s);
      while(next!=null&&next<=end){
        check(integer(next)&&next>=elapsed(s),"INVALID_TIME","Overdue journey");
        advance(s,next-elapsed(s));arrivals.push(...tick(s));
        const following=sceneController?.nextMovementArrival?.(s);
        check(following==null||following>next,"INVALID_TIME","Movement failed to consume arrival");
        next=following;
      }
      if(elapsed(s)<end){advance(s,end-elapsed(s));arrivals.push(...tick(s));}
      return arrivals;
    }
    function mutate(type,fn) {
      const draft=copy(current);
      const result=fn(draft);
      draft.revision++;
      validate(draft); sceneController?.validateMovement?.(draft); current=draft;
      for(const listener of [...listeners]) {
        try {listener(copy(current),type);} catch(_) { /* Listener errors cannot undo an accepted operation. */ }
      }
      return result===undefined ? copy(current) : copy(result);
    }
    function applyAppearance(s,actor,wardrobe,visual,metadata){
      s.wardrobe[actor]=asRecord(wardrobe,"Wardrobe");
      s.visualState[actor]=asRecord(visual,"Visual state");
      if(metadata!==undefined){
        if(s.sceneRuntime){s.sceneRuntime.appearance??={};s.sceneRuntime.appearance[actor]=asRecord(metadata,"Appearance metadata");delete s.visualState[actor].appearanceState;}
        else s.visualState[actor].appearanceState=asRecord(metadata,"Appearance metadata");
      }
    }
    function applyCalendar(s,next,eventId){
          const value=copy(next);
          check(value.version===1,"INVALID_CALENDAR","Expected Schedule Engine calendar");
          validateCalendarBlock(s,value);
          // When the host supplies a new event ID, dispatch its persisted scene
          // effects atomically with the calendar, never replay historical events.
          if(eventId!==null){
            id(eventId);
            check(!has(s.calendar.events??{},eventId)&&has(value.events,eventId),"STALE_CALENDAR","Expected a new agenda event");
            const effects=value.events[eventId].effects??[];
            check(Array.isArray(effects),"INVALID_CALENDAR","Invalid agenda effects");
            const event=value.events[eventId].event;
            if(event.type==="arrive"&&sceneController?.isAtLocation){
              const a=value.appointments[event.appointmentId];
              check(a&&sceneController.isAtLocation(s,event.actorId,a.terms.location),"INVALID_CALENDAR","Arrival requires actual mapped position");
            }
            s.calendar=value;
            for(const effect of effects){
              if(effect.type==="appointment_cancelled"){
                sceneController?.cancelAppointmentTravel?.(s,value.appointments[effect.appointmentId]);continue;
              }
              if(effect.type!=="appointment_started"&&effect.type!=="appointment_finished")continue;
              check(sceneController?.reduce,"SCENE_CONTROLLER_REQUIRED","Appointment requires Scene Transition");
              const a=value.appointments[effect.appointmentId];
              check(a&&a.participants.includes(s.player.id),"INVALID_CALENDAR","Unknown appointment effect");
              if(effect.type==="appointment_started"){
                check(a.status==="in_progress"&&s.scene?.channel!=="in_person","INVALID_CALENDAR","Another in-person encounter is active");
                const loc=a.terms.location;
                if(sceneController.isAtLocation)check(a.participants.every(actor=>sceneController.isAtLocation(s,actor,loc)),"INVALID_CALENDAR","Both participants must have arrived");
                sceneController.reduce(s,{type:"open",characterId:a.participants.find(x=>x!==s.player.id),channel:"in_person",situation:"Appointment at "+loc.label,location:loc.label,context:{activityId:"meeting",label:loc.label,location:{key:"meeting:"+a.id,kind:"meeting",cityId:loc.cityId,placeId:loc.placeId,roomId:loc.roomId??null}}});
                a.encounterId=s.scene.encounterId;
              }else if(a.encounterId&&s.scene?.encounterId===a.encounterId)sceneController.reduce(s,{type:"finish"});
            }
            rememberAppointments(s,effects,eventId);
          }else s.calendar=value;

    }
    const api={
      getSnapshot:()=>copy(current),
      serialize:()=>JSON.stringify(current),
      getClock:()=>({...copy(current.clock),elapsedSeconds:elapsed(current),now:clockNow(current.clock),display:clockDisplay(current.clock),
        weekday:new Date(dateMinute(clockNow(current.clock))).getUTCDay()}),
      // Schedule Engine is the only producer of the next validated calendar.
      // Compare-and-swap prevents stale asynchronous responses from replacing
      // concurrent updates. All changes obey the existing pending-turn lock.
      commitCalendar(next,expectedRevision,eventId=null){
        return mutate("calendar:commit",s=>{
          unlocked(s);
          check(s.revision===expectedRevision,"STALE_CALENDAR","Game changed; recompute calendar event");
          applyCalendar(s,next,eventId);
        });
      },
      enterAppointment(appointmentId){
        return mutate("appointment:enter",s=>{
          unlocked(s);check(s.game.mode==="story"&&sceneController?.planAppointmentEntry,"SCENE_CONTROLLER_REQUIRED","Story appointment requires the scene controller");
          const plan=sceneController.planAppointmentEntry(s,appointmentId);
          if(plan.seconds>0)advanceAndTick(s,plan.seconds);
          for(const actor of plan.participants){const {event,r}=sceneController.appointmentAction(s,appointmentId,"arrive",actor);applyCalendar(s,r.calendar,event.id);}
          const {event,r}=sceneController.appointmentAction(s,appointmentId,"start",s.player.id);applyCalendar(s,r.calendar,event.id);
        });
      },
      finishAppointment(appointmentId){
        return mutate("appointment:finish",s=>{
          unlocked(s);check(sceneController?.appointmentAction,"SCENE_CONTROLLER_REQUIRED","Story appointment requires the scene controller");
          const {event,r}=sceneController.appointmentAction(s,appointmentId,"finish",s.player.id);applyCalendar(s,r.calendar,event.id);
        });
      },
      getAppointmentContext(characterId){return copy(sceneController?.appointmentContext?.(current,characterId)??null)??undefined;},
      getRelationship(characterId) {
        // The serialized chat session is the one authoritative source of affinity.
        return copy(conversation(current,characterId).engineSession.relationship_state);
      },
      getConversation(characterId){return copy(conversation(current,characterId));},
      getPendingTurn:()=>copy(current.game.pendingTurn),
      getMemories(owner){return copy(knownMemories(current,owner));},
      getMemoryContext(owner,query){return copy(memoryContext(current,owner,query));},
      recordMemory(owner,input,{eventId}={}){
        return mutate("memory:record",s=>{
          unlocked(s);id(eventId,"memory event");
          // Trusted orchestrator events only: caller explicitly identifies the actual witness.
          return addMemory(s,owner,asRecord(input,"Memory"),{type:"event",eventId});
        });
      },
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
      setProfileAvatar(actorId,assetRef){
        return mutate("profile:avatar",s=>{
          id(actorId);check(actorExists(s,actorId),"UNKNOWN_CHARACTER","Unknown actor");
          check(typeof assetRef==="string"&&/^sha256:[a-f0-9]{64}$/.test(assetRef),"INVALID_DATA","Invalid saved image reference");
          const p=actorId===s.player.id?s.player:s.characters[actorId];p.avatarRef=assetRef;
        });
      },
      addCharacter(character){
        return mutate("character:add",s=>{
          unlocked(s);const p=profile(character);
          check(!actorExists(s,p.id),"DUPLICATE_ID","Actor id already exists");
          s.characters[p.id]=p; s.wardrobe[p.id]={};s.visualState[p.id]={};
        });
      },
      removeContact(characterId){
        id(characterId);
        check(current.game.mode==="story","INVALID_MODE","Only Story contacts can be removed");
        check(has(current.characters,characterId),"UNKNOWN_CHARACTER","Character not registered");
        if(has(current.removedContacts??{},characterId))return copy(current);
        return mutate("contact:remove",s=>{
          unlocked(s);
          const appointments=Object.values(s.calendar.appointments??{}).filter(a=>a.participants.includes(characterId));
          check(!(s.scene?.participants[1]===characterId&&s.scene.channel==="in_person")&&!appointments.some(a=>a.status==="in_progress"),"ACTIVE_ENCOUNTER","Finish the in-person encounter before removing this contact");
          const pending=appointments.filter(a=>["proposed","confirmed","travelling"].includes(a.status));
          if(pending.length){
            check(sceneController?.cancelContactAppointments,"SCENE_CONTROLLER_REQUIRED","Schedule controller required to cancel pending appointments");
            for(const result of sceneController.cancelContactAppointments(s,characterId))rememberAppointments(s,result.effects,result.eventId);
          }
          if(sceneController&&(s.sceneRuntime||s.scene))sceneController.reduce(s,{type:"remove_contact",characterId});
          else if(s.scene?.participants[1]===characterId)s.scene=null;
          (s.removedContacts??={})[characterId]={gameMinute:s.clock.elapsedMinutes};
        });
      },
      startScene({characterId,channel="chat",situation="",location="",context,appearanceContext,initial,sceneId=uniqueId("scene")}={}){
        return mutate("scene:start",s=>{
          unlocked(s);id(characterId);
          check(has(s.characters,characterId),"UNKNOWN_CHARACTER","Character not registered");
          check(!has(s.removedContacts??{},characterId),"CONTACT_REMOVED","This contact was removed");
          check(CHANNELS.includes(channel),"INVALID_CHANNEL","Invalid conversation channel");
          check(typeof location==="string"&&typeof situation==="string"&&situation.length<=6000,"INVALID_DATA","Invalid scene description");
          if(sceneController){const r=sceneController.reduce(s,{type:"open",characterId,channel,situation,location,...(context?{context}:{}),...(appearanceContext?{appearanceContext}:{})});if(initial&&s.scene)s.scene.initial=asRecord(initial,"Initial situation");return r;}
          const used = s.scene?.id===sceneId || Object.values(s.images).some(i=>i.sceneId===sceneId)
            || Object.values(s.conversations).some(c=>c.transcript.some(t=>t.sceneId===sceneId));
          check(!used,"DUPLICATE_ID","Scene id already used");
          s.scene={id:id(sceneId),revision:1,participants:[s.player.id,characterId],channel,situation:situation.trim(),location:location.trim(),...(initial?{initial:asRecord(initial,"Initial situation")}:{})};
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
      setAppearance(actor,wardrobe,visual,expected,metadata){
        return mutate("appearance:replace",s=>{
          unlocked(s);sameScene(s,expected);sceneActor(s,actor);
          applyAppearance(s,actor,wardrobe,visual,metadata);touchScene(s);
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
        check(integer(minutes,1),"INVALID_TIME","Advance by positive whole minutes");
        return api.advanceClockSeconds(minutes*60);
      },
      advanceClockSeconds(seconds){
        return mutate("clock:advance",s=>{unlocked(s);check(integer(seconds,1),"INVALID_TIME","Advance by positive whole seconds");advanceAndTick(s,seconds);touchScene(s);});
      },
      getPosition(actorId){id(actorId);check(actorExists(current,actorId),"UNKNOWN_CHARACTER","Unknown actor");return copy(sceneController?.position?.(current,actorId)??null);},
      isAtLocation(actorId,location){id(actorId);return !!sceneController?.isAtLocation?.(current,actorId,location);},
      estimateTravel(actorId,destination){
        id(actorId);check(actorExists(current,actorId)&&sceneController?.estimateTravel,"MOVEMENT_UNAVAILABLE","Movement controller unavailable");
        return copy(sceneController.estimateTravel(copy(current),actorId,asRecord(destination,"Destination")));
      },
      setInitialPosition(actorId,location){
        return mutate("movement:initialize",s=>{unlocked(s);check(actorExists(s,actorId)&&sceneController?.initializePosition,"MOVEMENT_UNAVAILABLE","Movement controller unavailable");return sceneController.initializePosition(s,actorId,asRecord(location,"Location"));});
      },
      startTravel(request){
        return mutate("movement:start",s=>{
          unlocked(s);check(sceneController?.startTravel,"MOVEMENT_UNAVAILABLE","Movement controller unavailable");
          const r=sceneController.startTravel(s,asRecord(request,"Travel"));
          if((r.mode==="ellipsis"&&!r.deferred)||r.seconds===0)advanceAndTick(s,r.seconds);
          touchScene(s);return r;
        });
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
      commitChatTurn(token,{turn,serializedSession,actionSeconds=0,appearanceUpdate=null}={}){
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
          check(integer(actionSeconds),"INVALID_TIME","Invalid explicit action duration");
          const seconds=Math.max(visibleWords(p.playerMessage)+visibleWords(reply),actionSeconds);
          const endMinute=Math.floor((elapsed(s)+seconds)/60);
          c.engineSession=after;
          c.transcript.push({turnId:turn.turn_id,sceneId:sc.id,channel:sc.channel,
            gameMinute:endMinute,gameStartSecond:elapsed(s),gameSecond:elapsed(s)+seconds,playerMessage:p.playerMessage,characterResponse:reply,...(sc.encounterId?{encounterId:sc.encounterId}:{})});
          if(appearanceUpdate){
            check(appearanceUpdate.actor===p.characterId,"INVALID_DATA","Appearance update must be for the speaking character");
            applyAppearance(s,p.characterId,appearanceUpdate.wardrobe,appearanceUpdate.visual,appearanceUpdate.metadata);
          }
          s.game.pendingTurn=null;
          const beforeMinute=s.clock.elapsedMinutes;
          advanceAndTick(s,seconds);
          if(turn.appointment_event&&sceneController?.chatAppointment&&s.game.mode==="story"){
            try{
              const r=sceneController.chatAppointment(s,p.characterId,turn.appointment_event,p.playerMessage,reply,turn.turn_id);
              if(r){validateCalendarBlock(s,r.calendar);s.calendar=r.calendar;s.sceneRuntime=r.sceneRuntime;
                for(const e of r.events)rememberAppointments(s,e.effects,e.eventId);
                c.transcript.at(-1).appointmentFeedback=r.feedback;
              }
            }catch(e){c.transcript.at(-1).appointmentFeedback={status:"not_scheduled",reason:String(e.message||e).slice(0,250)};}
          }
          captureMemory(s,p.characterId,c.transcript.at(-1),turn.memory_events);
          relationshipMemory(s,p.characterId,turn,sc,b,a);
          if(sceneController&&s.scene?.status!=="suspended"&&s.scene)sceneController.reduce(s,{type:"state_change"});else touchScene(s);
          return {turnId:turn.turn_id,elapsedMinutes:s.clock.elapsedMinutes-beforeMinute,elapsedSeconds:seconds,clockNow:clockNow(s.clock),sceneId:s.scene?.id??sc.id,sceneRevision:s.scene?.revision??sc.revision,appointmentFeedback:c.transcript.at(-1).appointmentFeedback??null};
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
      deleteSceneImages(){
        return mutate("image:delete",s=>{
          const sc=sceneExists(s);unlocked(s);
          for(const [key,img] of Object.entries(s.images))if(img.sceneId===sc.id&&img.sceneRevision===sc.revision)delete s.images[key];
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

