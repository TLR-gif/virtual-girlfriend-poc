/* Production UI bridge 0.2.1. Real chat via the validated engine, in-memory state. */
(function(g){
"use strict";
const VERSION="VG-UI-INTEGRATION-0.2.1";
const scriptUrl=typeof document!=="undefined"?document.currentScript?.src:null;
function mount(host,providers){
 const $=id=>{const el=host.querySelector("#"+id);if(!el)throw Error("Missing UI element: "+id);return el;};
 const app=$("vg-lf"), E=(tag,cls,txt)=>{const el=document.createElement(tag);if(cls)el.className=cls;if(txt!==undefined)el.textContent=txt;return el;};
 const icon=g.VGUiIcon, {STUDIO_CATALOG,FACIAL_FIELDS,BODY_FIELDS,PHYSICAL_FIELDS,PREF_GROUPS,OUTFITS,POSES}=g.VGUiCatalog;
 const liveState=g.VGUiState.create(g.VGGameState,providers?.sceneController),valid=g.VGUiState.valid;
 let state=liveState,testMode=false,testMessages=[],testReturn=null,deviceOverride="auto";
 const catalog=g.VGChatEngine.getCatalog();
 const chat=typeof providers?.text==="function"?g.VGChatCoordinator.create({engineApi:g.VGChatEngine,generateText:({instruction})=>providers.text({instruction})}):null;
 let chatError="",chatAction=false;
 const locked=()=>!!state.store?.getPendingTurn()||chatAction;
 const ensureUnlocked=()=>{if(locked())throw Error("Wait for the reply, or retry/discard the pending turn first.");};
 const labelFor=(items,id)=>items.find(x=>x.id===id)?.label||"";
 function relationship(p,rel,dur,automatic=false){
   const r=labelFor(catalog.relationships,rel),d=labelFor(catalog.acquaintance_duration_options,dur);
   if(!r||!d)throw Error("Choose a valid relationship and acquaintance duration.");
   Object.assign(p,{relationship_id:rel,acquaintance_duration_id:dur,relationship:r,knownFor:d,relationship_auto:automatic});return p;
 }
 function quickDefault(p,s){
   // Temporary defaults, not weighted relationship/situation rules.
   const familiar=["preview-chat-day","preview-chat-plans"].includes(s?.id);
   return relationship(p,familiar?"acquaintances":"strangers",familiar?"about_a_month":"just_met",true);
 }
 function validateChatProfile(p){
   if(!labelFor(catalog.relationships,p.relationship_id)||!labelFor(catalog.acquaintance_duration_options,p.acquaintance_duration_id))throw Error("Select a relationship and how long they have known each other.");
   const data={name:p.name,gender:p.gender,relationship_id:p.relationship_id,acquaintance_duration_id:p.acquaintance_duration_id,traits:p.personality_traits||{},peculiarity:p.peculiarity||""};
   for(const k of ["interests","loves","hates","kinks"])data[k]=p.preferences?.[k]||[];
   return g.VGChatEngine.normalizeProfile(data);
 }
 const copy=x=>JSON.parse(JSON.stringify(x)), pick=a=>a[Math.floor(Math.random()*a.length)], id=p=>p+"-"+(g.crypto?.randomUUID?.()||Date.now()+"-"+Math.random().toString(36).slice(2));
 const show=(id,v)=>$(id).hidden=!v, note=(id,t)=>$(id).textContent=t, val=id=>$(id).value, set=(id,v)=>$(id).value=v??"";
 const initial=p=>p?.name?.trim()?.[0]?.toUpperCase()||"?";
 const pending=(id,reason)=>{$(id).disabled=true;$(id).title=reason;};
 const btn=(label,fn,cls="shell-btn")=>{const b=E("button",cls,label);b.type="button";b.addEventListener("click",safe(fn));return b;};
 const safe=fn=>e=>{try{const result=fn(e);if(result&&typeof result.catch==="function")result.catch(report);}catch(err){report(err);}};
 const on=(id,fn,event="click")=>$(id).addEventListener(event,safe(fn));
 const close=id=>{if($(id).open)$(id).close();};
 function dialog(id){syncDialogBounds();if(!$(id).open)$(id).showModal();}
 function report(err){
   console.error(VERSION,err);const t=err?.message||String(err);
   const target=page==="conversation"?"lf-status":page==="game"?(gameMode==="story"?"lf-story-setup-note":"lf-custom-feedback"):page==="character"?"lf-character-feedback":page==="player"?"lf-player-feedback":"lf-menu-feedback";
   note(target,t);show(target,true);
 }
 const blank=(kind)=>({id:id(kind),profile_type:kind,name:"",age:null,gender:"",bio:"",relationship:"",knownFor:"",physical:{},personality_traits:{},preferences:{},outfit:"",pose:"",permanent_seed:null});
 const players=[],characters=[];
 let player={...blank("player"),id:"player-preview",name:"Alex",age:35,gender:"male",bio:"Curious, spontaneous, and always up for a good conversation."};
 players.push(player);
 const persistence=providers?.saveLoad??g.VGSaveLoad?.create({core:g.VGGameState,sceneController:providers?.sceneController});
 let saveSlot=null,saveName="",saveGame=null,saveError="",restoring=false;
 let page="home",gameMode="single",chosen=null,draft=null,situation=null,situationMode="random",loadContext=null,storyQueue=[],storyCurrent=null,storyContacts=[],viewportBaseline=0,unsubscribed=false;
 const situations=[
  {id:"preview-chat-day",label:"Catching up after a long day",type:"chat",description:"Two adults are chatting remotely after a long day.",location:"Remote"},
  {id:"preview-chat-plans",label:"Making weekend plans",type:"chat",description:"Two adults exchange messages about their weekend plans.",location:"Remote"},
  {id:"preview-person-cafe",label:"Meeting at a quiet café",type:"inperson",description:"Two adults meet in a quiet café and start a conversation.",location:"Café"},
  {id:"preview-person-park",label:"A chance meeting in the park",type:"inperson",description:"Two adults meet on a path in a city park and stop to talk.",location:"Park"}
 ];
 function autosave(){
   if(!persistence||testMode||restoring||chatAction||!liveState.store||liveState.store.getPendingTurn()?.status==="awaiting")return Promise.resolve();
   const game=liveState.store;
   if(saveGame!==game){saveGame=game;saveSlot=game.getSnapshot().game.id;saveName="";}
   return persistence.enqueue(game,{slotId:saveSlot,name:saveName,ui:{page:page==="conversation"?"conversation":game.getSnapshot().game.mode==="story"?"story":"game",storyContacts,storyCurrent,storyQueue}})
     .then(r=>{saveError=r.quota?.warning?"Storage nearly full. Export a backup and clear unused images.":"";if(saveError)note("lf-saves-status",saveError);},e=>{saveError=e.message;note("lf-saves-status",saveError);report(Error("Save failed: "+saveError));});
 }
 async function restoreSaved(result){
   if(!result)return; const snap=result.game.getSnapshot();
   restoring=true;
   try{
     state=liveState;saveGame=result.game;saveSlot=result.id;saveName=result.name;
     player=snap.player;addProfile(player);
     for(const p of Object.values(snap.characters))addProfile(p);
     storyContacts=result.ui.storyContacts||[];storyQueue=result.ui.storyQueue||[];storyCurrent=result.ui.storyCurrent||null;
     chosen=snap.characters[snap.scene?.participants[1]]||null;chatError="";
     liveState.restore(result.game);modeSelect(snap.game.mode==="story"?"story":"single");
     // Do not resume a suspended scene or trigger the controller merely by loading it.
     page="home";
     if(snap.game.pendingTurn||snap.scene&&snap.scene.status!=="suspended"&&result.ui.page!=="story")pageTo("conversation");
     else pageTo(snap.game.mode==="story"?"story":"game");
     close("lf-saves-dialog");if(result.recovered)report(Error("Recovered previous valid save."));
   }finally{restoring=false;}
 }
 async function refreshSaves(){
   const list=await persistence.list(), quota=await persistence.estimate(), box=$("lf-save-list");
   box.replaceChildren();set("lf-save-name",saveName);
   note("lf-saves-status",saveError|| (quota.warning?"Storage nearly full. Export a backup and clear unused images.":"Saved locally in this browser."));
   $("lf-save-now").disabled=!liveState.store||locked();$("lf-save-continue").disabled=!list.length;
   for(const item of list){
     const row=E("div","profile-card");row.append(E("p","",item.name+" · "+item.mode+" · "+item.gameAt+" · "+item.savedAt));
     row.append(btn("Load",async()=>{await persistence.flush().catch(()=>{});await restoreSaved(await persistence.load(item.id));}),btn("Export",async()=>{
       const url=URL.createObjectURL(new Blob([await persistence.exportGame(item.id)],{type:"application/json"})),a=E("a");a.href=url;a.download="VG-"+item.id+".json";document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),2000);
     }),btn("Delete",async()=>{if(item.id===saveSlot&&liveState.store)throw Error("Close this game before deleting it.");if(g.confirm("Delete this saved game?")){await persistence.remove(item.id);await refreshSaves();}}));box.append(row);
   }
 }
 async function openSaves(){ensureUnlocked();if(testMode)return;await persistence.flush().catch(()=>{});await refreshSaves();close("lf-menu-dialog");dialog("lf-saves-dialog");}
 function selectedCharacter(){
   const snap=state.store?.getSnapshot();return snap?.characters[snap.scene?.participants[1]]||null;
 }
 function physicalMobile(){const ua=navigator.userAgent||"";return /Android|iPhone|iPad|iPod|Mobile/i.test(ua)||(/Macintosh/i.test(ua)&&navigator.maxTouchPoints>1)||window.innerWidth<=600;}
 function device(){return deviceOverride==="auto"?(physicalMobile()?"mobile":"desktop"):deviceOverride;}
 function syncDialogBounds(){const r=app.getBoundingClientRect();if(r.width){app.style.setProperty("--dialog-app-width",r.width+"px");app.style.setProperty("--dialog-app-center",(r.left+r.width/2)+"px");}}
 function viewport(){
   const h=Math.max(100,Math.floor(window.visualViewport?.height||innerHeight));
   const focused=document.activeElement===$("lf-input");viewportBaseline=focused?Math.max(h,viewportBaseline):h;
   app.style.setProperty("--view-h",h+"px");app.classList.toggle("keyboard-open",device()==="mobile"&&focused&&viewportBaseline-h>90);
   syncDialogBounds();
 }
 function renderClock(){
   const {now,weekday}=state.clock(),[date,time]=now.split("T"),[y,m,d]=date.split("-");
   note("lf-game-clock",["Sun","Mon","Tue","Wed","Thu","Fri","Sat"][weekday]+" · "+d+"/"+m+"/"+y.slice(2)+" · "+time);
   $("lf-game-clock").dateTime=now;app.dataset.light=Number(time.slice(0,2))>=6&&Number(time.slice(0,2))<20?"day":"night";
 }
 function layout(){
   const snap=state.store?.getSnapshot(),ch=snap?.scene?.channel,story=snap?.game.mode==="story",active=page==="conversation",m=ch==="in_person"?"inperson":ch==="webcam"?"video":"chat",d=device();
   app.dataset.device=d;app.classList.toggle("emulate-mobile",d==="mobile"&&!physicalMobile());app.dataset.mode=m;app.dataset.story=String(page==="story"||active&&story);app.dataset.encounter="false";
   $("lf-header-avatar").setAttribute("role",active?"button":"img");$("lf-header-avatar").setAttribute("tabindex",active?"0":"-1");$("lf-header-avatar").setAttribute("aria-hidden",String(!active));$("lf-header-avatar").setAttribute("aria-label","Open character profile");
   show("lf-camera",active&&m!=="chat");show("lf-story-chat-rail",active&&story&&d==="desktop");
   show("lf-story-agenda-button",(page==="story"||active&&story)&&d==="mobile");show("lf-story-header-space",active&&story&&d==="desktop");
   show("lf-story-finish-bar",!!(state.integrated&&active&&ch==="in_person"));show("lf-story-appointment",false);
   show("lf-webcam-toggle",active&&m!=="inperson"&&!testMode);
   $("lf-camera").setAttribute("aria-label",m==="inperson"?"Your point of view":"Character webcam");
   viewport();renderClock();
 }
 function renderHome(){
   note("lf-home-name",player.name);note("lf-home-bio",player.bio||"");note("lf-home-continue","Continue as "+player.name);
   note("lf-home-initial",initial(player));show("lf-home-photo",false);show("lf-home-initial",true);
 }
 function pageTo(next){
   if(next!=="conversation"){ensureUnlocked();if(testMode)throw Error("Exit Test mode first.");}
   if(state.integrated&&page==="conversation"&&next!=="conversation")state.suspend();
   if(state.integrated&&next==="conversation"&&!restoring)state.resume();
   if(next==="conversation"&&!selectedCharacter())return pageTo("game");
   if(next==="story"&&state.store?.getSnapshot().game.mode!=="story")return pageTo("game");
   page=next;app.dataset.page=next;
   show("lf-main",next==="conversation");show("lf-shell",next!=="conversation");
   for(const p of ["home","game","character","player","story"])show("lf-page-"+p,p===next);
   if(next==="home")renderHome();
   if(next==="game")renderSetup();
   if(next==="character")note("lf-character-current",chosen?chosen.name+" selected.":"No character loaded.");
   if(next==="story")renderDiscovery();
   if(next==="conversation")renderConversation();
   $("lf-nav-resume").disabled=!state.store?.getSnapshot().scene;
   $("lf-shell").scrollTop=0;close("lf-menu-dialog");layout();autosave();
 }
 function modeSelect(m){
   gameMode=m;for(const k of ["story","single"]){$("lf-mode-"+k).setAttribute("aria-pressed",String(k===m));show("lf-game-"+k,k===m);}
   renderSetup();
 }
 function range(minId,maxId){
   const min=Number(val(minId)),max=Number(val(maxId));
   if(!Number.isInteger(min)||!Number.isInteger(max)||min<18||max>120||min>max)throw Error("Enter a valid age range (18–120).");
   return {min,max};
 }
 function randomProfile(gender,min,max,story=false){
   if(!["female","male"].includes(gender))throw Error("Choose a character gender.");
   const p={...blank("character"),name:pick(gender==="female"?["Laura","Maya","Sofia","Nora","Elena"]:["Daniel","Leo","Marco","Alex","Hugo"]),gender,age:min+Math.floor(Math.random()*(max-min+1)),creation_origin:"ui_preview"};
   randomAppearance(p);randomPersonality(p);return story?relationship(p,"strangers","just_met",true):quickDefault(p,situation);
 }
 function randomAppearance(p){
   for(const [k,,opts] of PHYSICAL_FIELDS)p.physical[k]=pick(physicalOptions(p,k,opts));
   p.outfit=pick(OUTFITS);p.pose=pick(POSES);p.permanent_seed=Math.floor(Math.random()*999999999)+1;
 }
 function physicalOptions(p,k,opts){
   if(k==="facial_hair"&&p.gender==="female")return ["No facial hair"];
   if(k==="breast_size"&&p.gender==="male")return ["Not applicable"];
   return opts;
 }
 function randomPersonality(p){
   for(const t of STUDIO_CATALOG.personality_traits)p.personality_traits[t.id]=pick(t.levels).value;
   // Preferences intentionally left to the player until the production generator is connected.
   for(const k of PREF_GROUPS)if(!Array.isArray(p.preferences[k]))p.preferences[k]=[];
 }
 function addProfile(p){const a=p.profile_type==="player"?players:characters,i=a.findIndex(q=>q.id===p.id);if(i>=0)a[i]=p;else a.push(p);}
 function choose(p){chosen=p;addProfile(p);if(p.gender)set("lf-single-gender",p.gender);renderSetup();}
 function compatible(){return situations.filter(s=>val("lf-single-type")==="random"||s.type===val("lf-single-type"));}
 function renderSituations(){
   const select=$("lf-custom-situation");select.replaceChildren(new Option("Select a situation…",""));
   for(const s of compatible())select.append(new Option(s.label+" · "+(s.type==="chat"?"Chat":"In Person"),s.id));
   select.value=situation?.id||"";
   const host=$("lf-single-situation-result");host.replaceChildren();
   if(situation)host.append(E("p","shell-note",situation.label+" — "+situation.description));
   else host.append(E("p","shell-note","Provisional situations; weighted selection pending."));
   show("lf-situation-select-form",situationMode==="select");show("lf-custom-situation-form",situationMode==="custom");
 }
 function renderSetup(){
   renderSituations();note("lf-chosen-character",chosen?chosen.name+", "+(chosen.age??"—")+" · "+(valid(chosen)?"Selected":"Incomplete profile"):"No character selected.");
   const box=$("lf-single-character-result");box.replaceChildren();show("lf-single-character-result",!!chosen);
   if(chosen){box.append(E("span","mini-avatar",initial(chosen)),E("p","shell-note","Profile in this tab only."));}
   show("lf-single-dating-profile",!!chosen&&valid(chosen));
   $("lf-story-continue").disabled=state.store?.getSnapshot().game.mode!=="story";
   renderStoryImports();
 }
 function getSituation(){
   if(situationMode==="custom"){
     const description=val("lf-custom-description").trim();
     if(!description)throw Error("Enter a custom situation.");
     const type=val("lf-single-type")==="random"?pick(["chat","inperson"]):val("lf-single-type");
     return {id:"custom",label:"Custom situation",type,description};
   }
   if(situationMode==="select"&&!situation)throw Error("Select an initial situation.");
   return situation||pick(compatible());
 }
 function startQuick(){
   ensureUnlocked();
   if(!valid(player)){openEditor("player",player);throw Error("Complete the player before starting.");}
   if(!chosen){const {min,max}=range("lf-age-min","lf-age-max");choose(randomProfile(val("lf-single-gender"),min,max));}
   if(!valid(chosen)){openEditor("character",chosen);throw Error("Complete the character before starting.");}
   const s=getSituation();
   if(chosen.relationship_auto)quickDefault(chosen,s);
   validateChatProfile(chosen);chatError="";
   state.newGame(player,"quick");storyContacts=[];storyQueue=[];storyCurrent=null;
   state.openScene(chosen,s);if(chat)chat.ensureConversation(state.store);pageTo("conversation");intro(chosen,s);
 }
 function intro(p,s){
   note("lf-intro-interaction",s.type==="inperson"?"In Person":"Chat");note("lf-intro-situation-title",s.label);
   note("lf-intro-situation-text",s.description);note("lf-intro-avatar",initial(p));note("lf-intro-character-name",p.name);
   note("lf-intro-relationship",p.relationship||"Not established");note("lf-intro-known-for",p.knownFor||"Not established");
   note("lf-intro-known","Provisional profile. Full knowledge rules are not connected.");dialog("lf-intro-dialog");
 }
 function gameStamp(minute){
   const start=state.store.getClock().startAt;
   const iso=new Date(Date.parse(start+":00Z")+Math.max(0,minute)*60000).toISOString();
   return {date:iso.slice(8,10)+"/"+iso.slice(5,7)+"/"+iso.slice(2,4),time:iso.slice(11,16)};
 }
 function avatarUrl(p){
   const url=Number.isInteger(p?.avatar_index)?p.pictures?.[p.avatar_index]?.url:p?.avatar;
   return typeof url==="string"&&/^(https?:\/\/|blob:|data:image\/)/i.test(url)?url:"";
 }
 function avatarNode(p,cls,fallback){
   const el=E("div",cls,fallback||initial(p)),url=avatarUrl(p);
   if(url){const img=E("img");img.src=url;img.alt="";el.replaceChildren(img);}
   else if(persistence&&(p?.avatarRef||p?.avatarAssetRef)){persistence.getImage(p.avatarRef||p.avatarAssetRef).then(blob=>{if(!blob||unsubscribed)return;const img=E("img"),url=URL.createObjectURL(blob);img.alt="";img.onload=img.onerror=()=>URL.revokeObjectURL(url);img.src=url;el.replaceChildren(img);}).catch(report);}
   return el;
 }
 function bubble(role,profile,text,time,kind="dialogue",pendingMessage=false){
   const item=E("article","message "+role+" "+kind);
   const avatar=avatarNode(profile,"avatar"+(role==="player"?" player":""),role==="player"?"You":initial(profile));avatar.setAttribute("aria-hidden","true");
   const body=E("div","message-body"),label=role==="player"?"You":profile.name;
   const timed=kind!=="action",stamp=time+(pendingMessage?" · Pending":"");
   const meta=E("div","message-meta",label+(timed?" · "+stamp:"")),b=E("div","bubble");
   b.append(document.createTextNode(text));
   if(timed)b.append(E("span","bubble-time",stamp));
   body.append(meta,b);item.append(avatar,body);return item;
 }
 function segments(text){
   // Split explicitly marked stage directions; never interpret HTML or invent events.
   const parts=[];let cursor=0;
   for(const m of text.matchAll(/\[([^\[\]\n]+)\]|(?<!\*)\*([^*\n]+)\*(?!\*)/g)){
     const speech=text.slice(cursor,m.index).trim();if(speech)parts.push({kind:"dialogue",text:speech});
     parts.push({kind:"action",text:(m[1]||m[2]).trim()});cursor=m.index+m[0].length;
   }
   const rest=text.slice(cursor).trim();if(rest)parts.push({kind:"dialogue",text:rest});return parts;
 }
 function updateChatControls(){
   if(page!=="conversation")return;
   const pendingTurn=state.store?.getPendingTurn(),blocked=!!pendingTurn||chatAction;
   $("lf-input").disabled=(!chat&&!testMode)||blocked;
   $("lf-send").disabled=(!chat&&!testMode)||blocked||!val("lf-input").trim();
   $("lf-input").placeholder=testMode?"Test command (e.g. /wave)":chat?(blocked?"Waiting for this turn…":"Write a message"):"Text provider unavailable";
   $("lf-settings").disabled=blocked;
   if(host.querySelector("#lf-webcam-toggle"))$("lf-webcam-toggle").disabled=blocked;
   $("lf-story-discover").disabled=blocked;$("lf-story-agenda-button").disabled=blocked;
   $("lf-input").setAttribute("enterkeyhint",device()==="mobile"?"enter":"send");
 }
 function resizeComposer(){
   const input=$("lf-input");
   input.style.height="auto";
   input.style.height=Math.max(44,Math.min(112,input.scrollHeight||44))+"px";
   viewport();
 }
 function renderChat(forceBottom=false){
   if(page!=="conversation"||!state.store)return;
   const snap=state.store.getSnapshot(),p=selectedCharacter();if(!p)return;
   const c=snap.conversations[p.id],pendingTurn=snap.game.pendingTurn,box=$("lf-messages");
   const transcript=$("lf-transcript"),stick=forceBottom||transcript.scrollHeight-transcript.scrollTop-transcript.clientHeight<65||!box.children.length,oldTop=transcript.scrollTop;
   box.replaceChildren();let lastDate="";
   const add=(role,profile,text,minute,kind="dialogue",pending=false)=>{
     const {date,time}=gameStamp(minute);
     if(date!==lastDate){box.append(E("div","day",date));lastDate=date;}
     box.append(bubble(role,profile,text,time,kind,pending));
   };
   const channel=snap.scene.channel;
   if(testMode){
     for(const m of testMessages.filter(m=>m.kind!=="action"||channel!=="chat"))
       add(m.role,m.role==="player"?snap.player:p,m.text,m.minute,m.kind);
   }else{
     for(const turn of c?.transcript||[]){
       // The core records the committed game minute; the current engine advances two minutes per turn.
       if(channel==="in_person"?(snap.scene.encounterId?turn.encounterId!==snap.scene.encounterId:turn.sceneId!==snap.scene.id):turn.channel==="in_person")continue;
       add("player",snap.player,turn.playerMessage,turn.gameMinute-2);
       for(const segment of segments(turn.characterResponse)){
         if(segment.kind==="action"&&(channel==="chat"||turn.channel==="chat"))continue;
         add("character",p,segment.text,turn.gameMinute,segment.kind);
       }
     }
     if(pendingTurn&&pendingTurn.characterId===p.id)add("player",snap.player,pendingTurn.playerMessage,snap.clock.elapsedMinutes,"dialogue",true);
   }
   if(!box.children.length)box.append(E("div","day",gameStamp(snap.clock.elapsedMinutes).date));
   const status=$("lf-status");status.replaceChildren();status.classList.toggle("error",!!chatError);
   if(testMode)status.append(E("span","","TEST MODE · Local fixtures only"));
   else if(!chat)status.append(E("span","","Text provider unavailable. Check the Perchance imports."));
   else if(chatAction)status.append(E("span","",p.name+" is responding…"));
   else if(pendingTurn){
     const retry=btn("Retry",()=>performChat("retry"),""),discard=btn("Discard",()=>performChat("discard"),"");
     retry.id="lf-chat-retry";discard.id="lf-chat-discard";
     status.append(E("span","",chatError||"Response interrupted. Retry or discard the pending turn."),retry,discard);
   }else if(chatError)status.append(E("span","",chatError));
   for(const child of status.children)if(child.tagName==="SPAN"){child.style.minWidth="0";child.style.overflowWrap="anywhere";}
   show("lf-status",status.children.length>0);
   updateChatControls();
   transcript.scrollTop=stick?transcript.scrollHeight:oldTop;
 }
 async function performChat(action){
   if(testMode){if(action==="send")testCommand(val("lf-input").trim());return;}
   if(!chat||!state.store||page!=="conversation"||chatAction)return;
   const game=state.store;
   if(action==="discard"){
     const p=game.getPendingTurn();
     if(!p)return;
     chat.discard(game);chatError="";set("lf-input",p.playerMessage);
     renderChat();renderContacts();resizeComposer();return;
   }
   const message=val("lf-input").trim();
   if(action==="send"&&(!message||game.getPendingTurn()))return;
   if(action==="retry"&&!game.getPendingTurn())return;
   chatAction=true;chatError="";
   // The async coordinator sets up Game State synchronously before provider invocation.
   const task=action==="send"?chat.send(game,message):chat.retry(game);
   // Observe the result immediately, even if a DOM render fails.
   const outcome=task.then(value=>({value}),error=>({error}));
   try{
     if(action==="send"&&game.getPendingTurn())set("lf-input","");
     renderChat(true);renderContacts();resizeComposer();
     const result=await outcome;
     if(result.error)throw result.error;
   }catch(error){
     await outcome;
     chatError=String(error?.message||"Text generation failed.").slice(0,350);
     if(!game.getPendingTurn()&&action==="send")set("lf-input",message);
   }finally{
     chatAction=false;
     if(!unsubscribed&&game===state.store){renderChat();renderContacts();resizeComposer();autosave();}
   }
 }
 function renderConversation(){
   const p=selectedCharacter();if(!p)return;
   const h=$("lf-header-avatar");h.replaceChildren(...Array.from(avatarNode(p,"avatar").children));if(!h.children.length)h.textContent=initial(p);note("lf-contact-name",p.name);
   const ch=state.store.getSnapshot().scene.channel;
   const label=$("lf-contact-state");label.replaceChildren();label.classList.toggle("active",ch==="webcam");if(ch==="webcam")label.append(icon("video"));label.append(document.createTextNode(ch==="in_person"?"In Person":ch==="webcam"?"Webcam active":"Text chat"));
   renderChat(true);
   const frame=$("lf-camera-frame"),placeholder=E("div","image-placeholder");placeholder.append(icon("image"),document.createTextNode("Image engine pending"));frame.replaceChildren(placeholder);
   show("lf-camera-time",false);$("lf-camera-actions").replaceChildren();
   for(const [name,label] of [["refresh","Regenerate image"],["edit","Correct image"]]){const b=btn("",()=>{},"");b.title=label;b.setAttribute("aria-label",label);b.append(icon(name));b.disabled=true;$("lf-camera-actions").append(b);}
   note("lf-webcam-toggle",ch==="webcam"?"Close webcam":"Open webcam");$("lf-webcam-toggle").setAttribute("aria-pressed",String(ch==="webcam"));
   renderContacts();layout();updateChatControls();
 }
 // Profile drafts exist only in the current tab. Once a scene starts, its profile is immutable in Game State.
 function openEditor(kind,p){
   ensureUnlocked();
   draft=copy(p||blank(kind));draft.profile_type=kind;
   // Do not silently overwrite a running game's profile snapshot when editing.
   const active=state.store?.getSnapshot();
   if(active&&(kind==="player"?active.player.id===draft.id:Object.hasOwn(active.characters,draft.id)))draft.id=id(kind);
   pageTo(kind);
   const isP=kind==="player";
   if(!isP){
     if(!draft.relationship_id||!draft.acquaintance_duration_id)relationship(draft,"strangers","just_met");
     for(const [target,items] of [["lf-character-relationship",catalog.relationships],["lf-character-known",catalog.acquaintance_duration_options]]){$(target).replaceChildren(...items.map(x=>new Option(x.label,x.id)));}
   }
   note(isP?"lf-player-feedback":"lf-character-feedback","Draft in this tab only. Use the profile button below to apply changes.");
   for(const k of isP?["name","age","gender","bio"]:["name","age","gender","relationship","knownFor"]){
     const key=k==="knownFor"?"known":k;set("lf-"+kind+"-"+key,k==="relationship"?draft.relationship_id:k==="knownFor"?draft.acquaintance_duration_id:draft[k]);
   }
   if(!isP)show("lf-character-editor",true);
   show("lf-studio",true);$(isP?"lf-player-studio-mount":"lf-page-character").append($("lf-studio"));
   show("lf-studio-personality",!isP);note("lf-studio-appearance-heading",isP?"Player Studio":"Character Studio");
   note("lf-permanent-label",isP?"Permanent player seed":"Permanent character seed");
   note("lf-begin-character",isP?"Continue with this player":"Use this character");renderStudio();
 }
 function selectField(host,label,options,value,fn){
   const field=E("div","studio-field"),head=E("div","studio-title-row"),title=E("label","studio-label",label),body=E("div","studio-value"),s=E("select");
   s.setAttribute("aria-label",label);s.append(new Option("Select…",""));
   for(const o of options){const item=typeof o==="object"?o:{value:o,label:o};s.append(new Option(item.label,String(item.value)));}
   s.value=value??"";s.addEventListener("change",safe(()=>fn(s.value)));head.append(title);body.append(s);field.append(head,body);host.append(field);
 }
 function renderStudio(){
   if(!draft)return;
   for(const [target,fields] of [["lf-facial-fields",FACIAL_FIELDS],["lf-body-fields",BODY_FIELDS]]){
     const box=$(target);box.replaceChildren();
     for(const [k,label,options] of fields)selectField(box,label,physicalOptions(draft,k,options),draft.physical[k],v=>{draft.physical[k]=v;});
   }
   const tr=$("lf-trait-fields");tr.replaceChildren();
   for(const t of STUDIO_CATALOG.personality_traits)selectField(tr,t.label,t.levels.map(l=>({value:l.value,label:l.value+" — "+l.label})),draft.personality_traits[t.id],v=>{draft.personality_traits[t.id]=v?Number(v):null;});
   const prefs=$("lf-preference-fields");prefs.replaceChildren();
   for(const k of PREF_GROUPS){
     const section=E("section","studio-field studio-group"),heading=E("div","studio-title-row",k[0].toUpperCase()+k.slice(1)),panel=E("div","studio-group-options");
     const selected=new Set(draft.preferences[k]||[]);
     for(const o of STUDIO_CATALOG.multiselect_options[k]){
       const label=E("label","studio-option"),input=E("input");input.type="checkbox";input.checked=selected.has(o.id);
       input.addEventListener("change",()=>{if(input.checked)selected.add(o.id);else selected.delete(o.id);draft.preferences[k]=Array.from(selected);});
       label.append(input,document.createTextNode(o.label));panel.append(label);
     }
     section.append(heading,panel);prefs.append(section);
   }
   const out=$("lf-outfit-fields");out.replaceChildren();
   for(const [k,choices] of [["outfit",OUTFITS],["pose",POSES]]){
     const field=E("div","studio-field"),input=E("textarea");input.value=draft[k]||"";input.maxLength=400;input.setAttribute("aria-label",k);input.addEventListener("input",()=>draft[k]=input.value);
     field.append(E("label","studio-label",k[0].toUpperCase()+k.slice(1)),input,btn("Randomize "+k,()=>{draft[k]=pick(choices);input.value=draft[k];}));out.append(field);
   }
   set("lf-permanent-seed",draft.permanent_seed);
   note("lf-studio-image-status","Image engine pending. Three slots will be generated before avatar selection.");
   const pics=$("lf-profile-pictures");pics.replaceChildren();
   for(let i=1;i<=3;i++)pics.append(E("div","image-placeholder","Picture "+i+" · Pending"));
   note("lf-profile-avatar","Avatar not selected");note("lf-studio-missing","Name, adult age, gender, relationship and acquaintance duration are required.");
   for(const k of ["name","age","relationship","known","seed"]){const r=$("lf-basic-"+k+"-reveal");r.checked=true;r.disabled=false;const key=k==="seed"?"lf-permanent-seed":"lf-character-"+k;show(key,true);show("lf-basic-"+k+"-cover",false);}
 }
 function useDraft(){
   ensureUnlocked();
   if(!draft||!valid(draft))throw Error("Enter name, gender and age (18–120).");
   if(draft.permanent_seed!==null&&(!Number.isInteger(draft.permanent_seed)||draft.permanent_seed<1||draft.permanent_seed>999999999))throw Error("Enter a valid seed or clear it.");
   if(draft.profile_type==="character"){validateChatProfile(draft);draft.relationship_auto=false;}
   addProfile(draft);
   if(persistence&&!testMode)persistence.saveProfile(draft).catch(report);
   if(draft.profile_type==="player"){player=draft;state.reset();storyContacts=[];storyQueue=[];storyCurrent=null;chosen=null;}
   else choose(draft);
   draft=null;show("lf-studio",false);show("lf-character-editor",false);pageTo("game");
 }
 async function openLoad(kind,origin){
   if(persistence&&!testMode){for(const p of await persistence.profiles())if(p.profile_type===kind){
     if(kind==="character"&&!p.relationship_id)relationship(p,"strangers","just_met",true);
     addProfile(p);
   }}
   loadContext={kind,origin,selected:null};note("lf-load-title","Load "+kind+" from this tab");renderLoad();dialog("lf-load-dialog");
 }
 function renderLoad(){
   const list=loadContext.kind==="player"?players:characters,box=$("lf-load-list");box.replaceChildren();
   for(const p of list){const b=btn("",()=>{loadContext.selected=p;renderLoad();},"profile-option");b.setAttribute("aria-pressed",String(loadContext.selected?.id===p.id));const copybox=E("span","option-copy");copybox.append(E("b","",p.name||"Unnamed"),E("small","",valid(p)?String(p.age)+" · In-memory profile":"Incomplete"));b.append(E("span","mini-avatar",initial(p)),copybox);box.append(b);}
   note("lf-load-note",list.length?"Profiles in this tab only.":"No profiles in this tab.");$("lf-load-confirm").disabled=!loadContext.selected;
 }
 function renderStoryImports(){
   const list=$("lf-story-import-list"),prev=new Set(Array.from(list.querySelectorAll("input:checked")).map(x=>x.value));list.replaceChildren();
   const include=val("lf-story-import")==="include";show("lf-story-import-panel",include);
   if(!include)return;
   for(const p of characters.filter(valid)){const item=E("label","studio-option"),c=E("input");c.type="checkbox";c.value=p.id;c.checked=prev.has(p.id);item.append(c,document.createTextNode(p.name+", "+p.age));list.append(item);}
   if(!list.children.length)list.append(E("p","shell-note","No complete character profiles in this tab."));
 }
 function startStory(){
   ensureUnlocked();
   const {min,max}=range("lf-story-min","lf-story-max"),gender=val("lf-story-gender");
   const eligible=p=>valid(p)&&p.age>=min&&p.age<=max&&(gender==="both"||p.gender===gender);
   const imported=val("lf-story-import")==="include"?Array.from($("lf-story-import-list").querySelectorAll("input:checked")).map(x=>characters.find(p=>p.id===x.value)).filter(eligible):[];
   const sample=Array.from({length:5},()=>randomProfile(gender==="both"?pick(["male","female"]):gender,min,max,true));
   chatError="";state.newGame(player,"story");storyQueue=[...imported,...sample];storyContacts=[];storyCurrent=storyQueue.shift()||null;pageTo("story");
 }
 function storyCard(p){
   const card=E("div","story-profile"),photo=avatarNode(p,"story-profile-photo",initial(p)),content=E("div","story-profile-content");
   content.append(E("h2","",p.name+", "+p.age),E("p","",p.bio||"Provisional profile · Biography pending."));
   for(const [key,title] of [["interests","Interests"],["loves","Loves"]]){
     const values=STUDIO_CATALOG.multiselect_options[key].filter(x=>p.preferences?.[key]?.includes(x.id)).slice(0,3);
     if(values.length){const tags=E("div","story-tags");for(const v of values)tags.append(E("span","story-tag",v.label));content.append(E("h3","",title),tags);}
   }card.append(photo,content);return card;
 }
 function renderDiscovery(){
   const box=$("lf-story-card");box.replaceChildren();
   if(storyCurrent)box.append(storyCard(storyCurrent));else box.append(E("div","story-card-empty","No more preview profiles. Open your contacts or start a new story."));
   show("lf-story-vote-row",!!storyCurrent);note("lf-story-discover-note","Provisional discovery pool · Production ranking and memory pending.");renderContacts();
 }
 function openContact(p){
   ensureUnlocked();validateChatProfile(p);chatError="";
   const snap=state.store.getSnapshot();
   if(snap.scene?.participants[1]!==p.id||snap.scene?.status==="suspended")state.openScene(p,{type:"chat",description:p.relationship_id==="strangers"?"Two adults matched through the dating app and are chatting remotely.":"Two adults who already know each other reconnect through the dating app.",location:"Remote"});
   if(chat)chat.ensureConversation(state.store);close("lf-story-agenda-dialog");pageTo("conversation");
 }
 function vote(like){
   ensureUnlocked();
   if(!storyCurrent)return;const p=storyCurrent;storyCurrent=storyQueue.shift()||null;
   if(like){if(!storyContacts.some(x=>x.id===p.id))storyContacts.push(p);addProfile(p);} $("lf-story-card").scrollTop=0;renderDiscovery();autosave();
 }
 function renderContacts(){
   const snap=state.store?.getSnapshot();
   const last=p=>snap?.conversations[p.id]?.transcript?.filter(t=>t.channel!=="in_person").at(-1)?.gameMinute;
   const ordered=[...storyContacts].sort((a,b)=>(last(b)??-1)-(last(a)??-1));
   for(const k of ["lf-story-discovery-contacts","lf-story-chat-contacts","lf-story-mobile-contacts"]){
     const box=$(k);box.replaceChildren();
     for(const p of ordered){
       const b=btn("",()=>openContact(p),"story-contact");
       b.setAttribute("aria-pressed",String(page==="conversation"&&selectedCharacter()?.id===p.id));
       const c=E("span","story-contact-info"),minute=last(p),t=minute==null?null:gameStamp(minute);
       c.append(E("b","",p.name+", "+p.age),E("small","",t?t.date+" · "+t.time:"No messages yet"));
       b.disabled=locked()||testMode;b.append(avatarNode(p,"mini-avatar"),c);box.append(b);
     }
     if(!ordered.length)box.append(E("p","shell-note","Likes will appear here."));
   }
 }
 function profileDialog(p){if(!p)return;$("lf-story-profile-body").replaceChildren(storyCard(p));show("lf-story-remove",false);dialog("lf-story-profile-dialog");}
 function testScene(channel){
   if(!testMode)return;
   const scene=state.store.getSnapshot().scene;
   const situation=val("lf-situation").trim()||scene.situation;
   state.store.updateScene({channel:channel==="video"?"webcam":channel==="inperson"?"in_person":"chat",situation},state.store.getSceneToken());
   set("lf-mode",channel);renderConversation();
 }
 function testLight(target){
   if(!testMode)return;
   const now=state.store.getClock().now,minute=Number(now.slice(11,13))*60+Number(now.slice(14,16));
   const h=target==="day"?360:1200;state.store.advanceClock((h-minute+1440)%1440||1440);renderConversation();
 }
 function testSample(){
   if(!testMode)return;
   const minute=state.store.getClock().elapsedMinutes;
   testMessages=[{role:"character",kind:"dialogue",text:"Hey! How was your day?",minute},{role:"player",kind:"dialogue",text:"Pretty good!",minute},{role:"character",kind:"action",text:"Smiles and waves.",minute},{role:"character",kind:"dialogue",text:"Nice to hear from you!",minute}];renderConversation();
 }
 function testCommand(message){
   if(!testMode||!message)return;
   const cmd=message.toLowerCase(),actions={"/wave":"Waves.","/sit":"Sits down.","/stand":"Stands up.","/look":"Looks toward the camera."};
   if(["/chat","/camera","/inperson"].includes(cmd)){testScene(cmd==="/camera"?"video":cmd.slice(1));}
   else if(cmd==="/day"||cmd==="/night")testLight(cmd.slice(1));
   else if(cmd==="/sample")testSample();
   else if(cmd==="/clear")testMessages=[];
   else if(actions[cmd]){
     const minute=state.store.getClock().elapsedMinutes;
     testMessages.push({role:"player",kind:"dialogue",text:message,minute});
     state.store.advanceClock(2);
     testMessages.push({role:"character",kind:"action",text:actions[cmd],minute:minute+2});
     testMessages.push({role:"character",kind:"dialogue",text:"Test action completed.",minute:minute+2});
   }else{note("lf-status","Test commands: /wave /sit /stand /look /chat /camera /inperson /day /night /sample /clear");show("lf-status",true);return;}
   set("lf-input","");renderConversation();
 }
 function syncTester(){
   const ch=state.store?.getSnapshot().scene?.channel;
   set("lf-device",deviceOverride);set("lf-mode",ch==="webcam"?"video":ch==="in_person"?"inperson":"chat");
   set("lf-situation",state.store?.getSnapshot().scene?.situation||"");
   note("lf-test-toggle","Test mode: "+(testMode?"ON":"OFF"));$("lf-test-toggle").setAttribute("aria-pressed",String(testMode));
   note("lf-tester-toggle",testMode?"Exit test mode":"Start test mode");
   note("lf-plugin-status",testMode?"Local test scene · No AI requests · Live game unchanged":"Text: "+(chat?"ready":"unavailable")+" · Images: pending");
   for(const k of ["lf-mode","lf-situation","lf-light-test","lf-example","lf-reset"])$(k).disabled=!testMode;
 }
 function toggleTest(){
   ensureUnlocked();close("lf-dev-dialog");close("lf-settings-dialog");
   if(!testMode){
     testReturn={page,input:val("lf-input"),error:chatError,device:deviceOverride};
     const existing=selectedCharacter(),p=existing?copy(existing):relationship({...blank("character"),name:"Jamie",gender:"female",age:30},"strangers","just_met");
     const scene=state.store?.getSnapshot().scene;
     state=g.VGUiState.create(g.VGGameState);testMode=true;testMessages=[];chatError="";
     state.newGame(copy(player),"quick");state.openScene(p,{type:scene?.channel==="in_person"?"inperson":"chat",description:scene?.situation||"Two adults in a local test scene."});
     if(scene?.channel==="webcam")state.setWebcam(true);
     set("lf-input","");pageTo("conversation");syncTester();dialog("lf-settings-dialog");
   }else{
     state=liveState;testMode=false;testMessages=[];chatError=testReturn.error;deviceOverride=testReturn.device;
     set("lf-input",testReturn.input);const next=testReturn.page;testReturn=null;pageTo(next);syncTester();
   }
 }
 function exportTxt(){
   const snap=state.store?.getSnapshot();if(!snap){note("lf-dev-feedback","Start a game first.");return;}
   const lines=[];
   if(testMode){for(const m of testMessages)lines.push(gameStamp(m.minute).date+" "+gameStamp(m.minute).time+" "+m.role+" ["+m.kind+"]: "+m.text);}
   else for(const [id,c] of Object.entries(snap.conversations)){lines.push(snap.characters[id].name);for(const t of c.transcript){lines.push(gameStamp(t.gameMinute-2).time+" You: "+t.playerMessage,gameStamp(t.gameMinute).time+" "+snap.characters[id].name+": "+t.characterResponse);}}
   const url=URL.createObjectURL(new Blob([lines.join("\n")],{type:"text/plain;charset=utf-8"})),a=E("a");a.href=url;a.download="VG-conversation"+(testMode?"-test":"")+".txt";document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),2000);
 }
 function diagnostic(){
   return {version:VERSION,testMode,testMessages:testMode?copy(testMessages):undefined,gameStateVersion:g.VGGameState.VERSION||g.VGGameState.version||"0.1.0",providersAvailable:{text:typeof providers?.text==="function",image:typeof providers?.image==="function"},page,viewport:[innerWidth,innerHeight],game:state.store?.getSnapshot()||null,storage:persistence?"indexeddb":"memory-only",chat:chat?"connected":"provider unavailable",chatEngineVersion:g.VGChatEngine.VERSION,chatCoordinatorVersion:g.VGChatCoordinator.VERSION,chatBusy:chatAction,images:"pending"};
 }
 function diagnosticRender(){note("lf-dev-output",JSON.stringify(diagnostic(),null,2));}
 function exportState(){
   if(!state.store){note("lf-dev-feedback","Start a game first.");return;}
   const url=URL.createObjectURL(new Blob([state.store.serialize()],{type:"application/json"})),a=E("a");a.href=url;a.download="VG-game-state-preview.json";document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),2000);
 }
 // All event bindings are scoped to this interface. Nothing is imported from tester storage.
 for(const [target,name] of [["lf-dev-button","dev"],["lf-settings","menu"],["lf-send","send"],["lf-pov-eyes","eyes"],["lf-zoom-pov-eyes","eyes"],["lf-story-agenda-button","contacts"],["lf-story-like","thumbup"],["lf-story-dislike","thumbdown"]])$(target).append(icon(name));
 for(const b of app.querySelectorAll("[data-close]"))b.addEventListener("click",()=>close(b.dataset.close));
 on("lf-settings",()=>{if(testMode){syncTester();dialog("lf-settings-dialog");}else{show("lf-nav-resume",page!=="conversation"&&!!state.store?.getSnapshot().scene);dialog("lf-menu-dialog");}});on("lf-dev-button",()=>{syncTester();if(!$("lf-dev-output").hidden)diagnosticRender();dialog("lf-dev-dialog");});
 on("lf-dev-tester",()=>{close("lf-dev-dialog");syncTester();dialog("lf-settings-dialog");});
 on("lf-test-toggle",toggleTest);on("lf-tester-toggle",toggleTest);
 on("lf-device",()=>{deviceOverride=val("lf-device");layout();updateChatControls();},"change");
 on("lf-mode",()=>testScene(val("lf-mode")),"change");on("lf-situation",()=>testScene(val("lf-mode")),"change");
 on("lf-example",()=>{testSample();close("lf-settings-dialog");});on("lf-reset",()=>{if(testMode){testMessages=[];renderConversation();close("lf-settings-dialog");}});
 on("lf-light-test",()=>{testLight(app.dataset.light==="day"?"night":"day");close("lf-settings-dialog");});
 on("lf-webcam-toggle",()=>{ensureUnlocked();state.setWebcam(state.store.getSnapshot().scene.channel!=="webcam");close("lf-menu-dialog");renderConversation();});
 on("lf-dev-expand",()=>{const open=$("lf-dev-output").hidden;diagnosticRender();show("lf-dev-output",open);$("lf-dev-expand").setAttribute("aria-expanded",String(open));note("lf-dev-indicator",open?"−":"+");});
 on("lf-export-txt",exportTxt);on("lf-export-state",exportState);
 on("lf-export-chat",exportState);
 for(const k of ["lf-export-picture","lf-nav-settings","lf-generate-profile-pictures","lf-random-avatar","lf-story-load","lf-story-retry","lf-story-remove","lf-story-finish-encounter","lf-story-appointment","lf-prepare-correction","lf-apply-correction"])pending(k,"Not connected in this integration stage.");
 if(liveState.integrated){$("lf-story-finish-encounter").disabled=false;$("lf-story-finish-encounter").title="";on("lf-story-finish-encounter",()=>{ensureUnlocked();state.finish();pageTo(state.store.getSnapshot().game.mode==="story"?"story":"game");});}
 if(persistence){
   show("lf-saves-home",true);show("lf-saves-menu",true);
   on("lf-saves-home",openSaves);on("lf-saves-menu",openSaves);
   on("lf-save-now",async()=>{ensureUnlocked();saveName=val("lf-save-name").trim();await autosave();await refreshSaves();});
   on("lf-save-continue",async()=>{await persistence.flush().catch(()=>{});await restoreSaved(await persistence.latest());});
   on("lf-save-new",async()=>{ensureUnlocked();await persistence.flush().catch(()=>{});liveState.reset();saveGame=null;saveSlot=null;saveName="";storyContacts=[];storyQueue=[];storyCurrent=null;chosen=null;close("lf-saves-dialog");pageTo("game");});
   on("lf-save-import",async()=>{const file=$("lf-save-import").files?.[0];if(file){await persistence.importGame(file);$("lf-save-import").value="";await refreshSaves();}},"change");
   on("lf-save-cleanup",async()=>{await persistence.flush().catch(()=>{});const r=await persistence.cleanup();await refreshSaves();note("lf-saves-status",r.removed+" unused images removed.");});
 }
 on("lf-home-continue",()=>pageTo("game"));on("lf-nav-home",()=>pageTo("home"));on("lf-nav-game",()=>pageTo("game"));on("lf-nav-resume",()=>pageTo("conversation"));
 on("lf-home-new",()=>openEditor("player",null));on("lf-nav-player",()=>openEditor("player",player));on("lf-home-load",()=>openLoad("player","home"));on("lf-player-load",()=>openLoad("player","player"));
 on("lf-nav-character",()=>{pageTo("character");if(chosen)openEditor("character",chosen);else{show("lf-character-editor",false);show("lf-studio",false);}});
 on("lf-character-new",()=>openEditor("character",null));on("lf-character-load",()=>openLoad("character","character"));on("lf-custom-load-character",()=>openLoad("character","game"));
 on("lf-load-confirm",()=>{ensureUnlocked();if(!loadContext?.selected)return;const {kind,origin,selected:p}=loadContext;close("lf-load-dialog");if(kind==="player"){player=p;state.reset();chosen=null;storyContacts=[];storyCurrent=null;storyQueue=[];origin==="player"?openEditor("player",p):pageTo("home");}else{choose(p);origin==="character"?openEditor("character",p):pageTo("game");}});
 on("lf-mode-story",()=>modeSelect("story"));on("lf-mode-single",()=>modeSelect("single"));
 on("lf-single-type",()=>{situation=null;renderSituations();},"change");
 on("lf-single-gender",()=>{if(chosen&&chosen.gender!==val("lf-single-gender")){chosen=null;renderSetup();}},"change");
 on("lf-situation-random",()=>{situationMode="random";situation=pick(compatible());renderSituations();});
 on("lf-situation-select",()=>{situationMode="select";situation=null;renderSituations();});
 on("lf-custom-situation",()=>{situation=compatible().find(s=>s.id===val("lf-custom-situation"))||null;renderSituations();},"change");
 on("lf-situation-custom",()=>{situationMode="custom";situation=null;renderSituations();});
 on("lf-custom-random-character",()=>{const {min,max}=range("lf-age-min","lf-age-max");choose(randomProfile(val("lf-single-gender"),min,max));});
 on("lf-custom-advanced",()=>openEditor("character",chosen));on("lf-custom-start",startQuick);
 on("lf-intro-begin",()=>close("lf-intro-dialog"));$("lf-intro-dialog").addEventListener("cancel",e=>e.preventDefault());
 for(const kind of ["player","character"])for(const k of kind==="player"?["name","age","gender","bio"]:["name","age","gender","relationship","knownFor"]){
   const target="lf-"+kind+"-"+(k==="knownFor"?"known":k);
   on(target,()=>{if(draft?.profile_type!==kind)return;if(k==="relationship")relationship(draft,val(target),draft.acquaintance_duration_id);
     else if(k==="knownFor")relationship(draft,draft.relationship_id,val(target));
     else draft[k]=k==="age"?(val(target)===""?null:Number(val(target))):val(target);if(k==="gender")renderStudio();},["gender","relationship","knownFor"].includes(k)?"change":"input");
 }
 on("lf-random-appearance",()=>{if(draft){randomAppearance(draft);renderStudio();}});
 on("lf-random-personality",()=>{if(draft){randomPersonality(draft);renderStudio();}});
 on("lf-permanent-seed",()=>{if(draft)draft.permanent_seed=val("lf-permanent-seed")===""?null:Number(val("lf-permanent-seed"));},"input");
 for(const k of ["name","age","relationship","known","seed"]){on("lf-basic-"+k+"-reveal",()=>{const reveal=$("lf-basic-"+k+"-reveal").checked;show(k==="seed"?"lf-permanent-seed":"lf-character-"+k,reveal);show("lf-basic-"+k+"-cover",!reveal);},"change");}
 on("lf-clear-permanent-seed",()=>{if(draft){draft.permanent_seed=null;set("lf-permanent-seed","");}});
 on("lf-begin-character",useDraft);on("lf-single-dating-profile",()=>profileDialog(chosen));on("lf-studio-dating-profile",()=>profileDialog(draft));
 on("lf-story-new",()=>{show("lf-story-new-form",true);renderStoryImports();});
 on("lf-story-continue",()=>pageTo("story"));on("lf-story-start",startStory);on("lf-story-import",renderStoryImports,"change");
 on("lf-story-select-all",()=>{$("lf-story-import-list").querySelectorAll("input").forEach(x=>x.checked=true);});
 on("lf-story-unselect-all",()=>{$("lf-story-import-list").querySelectorAll("input").forEach(x=>x.checked=false);});
 on("lf-story-like",()=>vote(true));on("lf-story-dislike",()=>vote(false));on("lf-story-discover",()=>pageTo("story"));on("lf-story-agenda-button",()=>{renderContacts();dialog("lf-story-agenda-dialog");});on("lf-story-agenda-close",()=>close("lf-story-agenda-dialog"));on("lf-story-agenda-discover",()=>{close("lf-story-agenda-dialog");pageTo("story");});
 on("lf-header-avatar",()=>profileDialog(selectedCharacter()));$("lf-header-avatar").addEventListener("keydown",safe(e=>{if(e.key==="Enter"||e.key===" "){e.preventDefault();profileDialog(selectedCharacter());}}));on("lf-story-profile-close",()=>close("lf-story-profile-dialog"));on("lf-story-load-close",()=>close("lf-story-load-dialog"));
 $("lf-composer").addEventListener("submit",safe(e=>{e.preventDefault();return performChat("send");}));
 on("lf-input",()=>{updateChatControls();resizeComposer();},"input");
 $("lf-input").addEventListener("keydown",safe(e=>{if(e.key==="Enter"&&!e.shiftKey&&!e.ctrlKey&&!e.altKey&&!e.metaKey&&!e.isComposing&&e.keyCode!==229&&device()==="desktop"){e.preventDefault();return performChat("send");}}));

 const resize=()=>{layout();updateChatControls();};g.addEventListener("resize",resize);g.visualViewport?.addEventListener("resize",resize);
 state.setListener(()=>{autosave();renderClock();if(!state.store||!state.store.getSnapshot().scene)$("lf-nav-resume").disabled=true;});
 // Key UI state is exposed only through diagnostics and the coordinator's accessor.
 modeSelect("single");pageTo("home");
 return Object.freeze({version:VERSION,getGameState:()=>liveState.store,getDiagnostic:diagnostic,destroy(){if(unsubscribed)return;unsubscribed=true;g.removeEventListener("resize",resize);g.visualViewport?.removeEventListener("resize",resize);state.reset();host.replaceChildren();}});
}
g.VGProductionUI={mount,async mountWithScenes(host,providers={},moduleUrl){
 const url=moduleUrl??(scriptUrl?new URL("../scene/integration.mjs",scriptUrl).href:null);
 if(!url)throw Error("Provide the Scene Integration module URL");
 const {loadSceneIntegration}=await import(url);
 const sceneController=await loadSceneIntegration();
 if(!g.VGSaveLoad&&scriptUrl)await import(new URL("../storage/save-load.js",scriptUrl).href);
 return mount(host,{...providers,sceneController});
}};
})(globalThis);

