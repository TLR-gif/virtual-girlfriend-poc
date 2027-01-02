/* Consolidated production UI. Current Game State, canonical engines and optional diagnostics. */
(function(g){
"use strict";
const VERSION="VG-UI-INTEGRATION-0.3.0";
const scriptUrl=typeof document!=="undefined"?document.currentScript?.src:null;
function mount(host,providers){
 const $=id=>{const el=host.querySelector("#"+id);if(!el)throw Error("Missing UI element: "+id);return el;};
 const app=$("vg-lf"), E=(tag,cls,txt)=>{const el=document.createElement(tag);if(cls)el.className=cls;if(txt!==undefined)el.textContent=txt;return el;};
 const icon=g.VGUiIcon, bridge=g.VGCharacterAppearance;
 if(!bridge)throw Error("Character/appearance engines unavailable.");
 const STUDIO_CATALOG=bridge.catalog.character,PREF_GROUPS=["interests","loves","hates","kinks"];
 const fields=keys=>keys.map(k=>[k,k.replace(/([A-Z])/g," $1").replace(/^./,x=>x.toUpperCase()),bridge.catalog.physical[k]]);
 const FACIAL_FIELDS=fields(["faceShape","skinColor","eyesShape","eyesColor","noseShape","lipsShape","hairStyle","hairColor","facialHair"]),BODY_FIELDS=fields(["bodyType","height","breastSize"]);
 const seed=()=>Math.floor(Math.random()*4294967296);
 const liveState=g.VGUiState.create(g.VGGameState,providers?.sceneController),valid=g.VGUiState.valid;
 let state=liveState,testMode=false,testMessages=[],testReturn=null,deviceOverride="auto",testEngine=null,testPending=null,testLastCount=null;
 const catalog=g.VGChatEngine.getCatalog();
 let logicMonitor=null,logicPanel=null,logicLoading=null,activeReviewObserver=null;
 const monitorPort={get enabled(){return !!logicMonitor?.enabled||!!activeReviewObserver;},get reviewEnabled(){return !!activeReviewObserver;},record(event){
   // A single coordinator event stream; the retrospective review only consumes explicit evidence.
   if(event.reviewOnly)activeReviewObserver?.trace(event.module,event.event,event.details);
   else{logicMonitor?.record(event);activeReviewObserver?.trace(event.module,event.event,event.details??{});}
 }};
 const chat=typeof providers?.text==="function"?g.VGChatCoordinator.create({engineApi:g.VGChatEngine,generateText:({instruction})=>providers.text({instruction}),appearanceContext:(snap,actor)=>{const a=bridge.appearanceFor(snap,actor);return {...a.ai,inventory:a.wardrobe.items,available_garments:bridge.wardrobe.assets().map(x=>x.id),interaction_roles:{scene_role:snap.scene?.initial?.role??null,relationship_role:snap.scene?.initial?.relationshipRole??null}};},stageWardrobe:bridge.stageChatWardrobe,monitor:monitorPort}):null;
 let chatError="",chatAction=false;
 const review=g.VGConversationReview.create({generateText:typeof providers?.text==="function"?({instruction})=>providers.text({instruction}):undefined,onUpdate:()=>{if(!unsubscribed)refreshReview();}});
 let reviewSelection=null;
 const locked=()=>!!state.store?.getPendingTurn()||chatAction||review.status().running;
 const ensureUnlocked=()=>{if(locked())throw Error("Wait for the reply, or retry/discard the pending turn first.");};
 const labelFor=(items,id)=>items.find(x=>x.id===id)?.label||"";
 function relationship(p,rel,dur){
   Object.assign(p,bridge.relationship(rel,dur,p.age||120));return p;
 }
 function validateChatProfile(p){
   bridge.relationship(p.relationship?.id,p.known_for?.id,p.age);
   const data={name:p.name,gender:p.gender,relationship_id:p.relationship.id,acquaintance_duration_id:p.known_for.id,traits:p.personality||{},peculiarity:p.peculiarity||""};
   for(const k of PREF_GROUPS)data[k]=p.preferences?.[k]||[];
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
 const blank=(kind)=>({id:id(kind),profile_type:kind,name:"",age:null,gender:"",bio:"",relationship:null,known_for:null,physical:{},personality:{},preferences:{},general_outfit_style:null,occupation:"",peculiarity:"",permanent_seed:null});
 const players=[],characters=[];
 let player={...blank("player"),id:"player-preview",name:"Alex",age:35,gender:"male",bio:"Curious, spontaneous, and always up for a good conversation."};
 players.push(player);
 const persistence=providers?.saveLoad??g.VGSaveLoad?.create({core:g.VGGameState,sceneController:providers?.sceneController});
 let saveSlot=null,saveName="",saveGame=null,saveError="",restoring=false;
 let page="home",gameMode="single",chosen=null,draft=null,situation=null,situationMode="random",loadContext=null,storyQueue=[],storyCurrent=null,storyContacts=[],viewportBaseline=0,unsubscribed=false;
 function autosave(){
   if(!persistence||testMode||restoring||chatAction||!liveState.store||liveState.store.getPendingTurn()?.status==="awaiting")return Promise.resolve();
   pruneRemovedContacts();const game=liveState.store;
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
   app.dataset.device=d;app.classList.toggle("emulate-mobile",d==="mobile"&&!physicalMobile());app.dataset.mode=m;app.dataset.story=String(page==="story"||active&&story);const encounter=active&&story&&m==="inperson"&&!testMode;app.dataset.encounter=String(encounter);
   $("lf-header-avatar").setAttribute("role",active?"button":"img");$("lf-header-avatar").setAttribute("tabindex",active?"0":"-1");$("lf-header-avatar").setAttribute("aria-hidden",String(!active));$("lf-header-avatar").setAttribute("aria-label","Open character profile");
   show("lf-camera",active&&m!=="chat");show("lf-story-chat-rail",active&&story&&d==="desktop"&&!encounter);
   show("lf-story-agenda-button",(page==="story"||active&&story)&&d==="mobile"&&!encounter);show("lf-story-header-space",active&&story&&d==="desktop"&&!encounter);show("lf-settings",!encounter);
   show("lf-story-finish-bar",active&&m==="inperson"&&!testMode);renderAppointment();
   show("lf-webcam-toggle",active&&m!=="inperson"&&!testMode);
   $("lf-camera").setAttribute("aria-label",m==="inperson"?"Your point of view":"Character webcam");
   viewport();renderClock();
 }
 function nextAppointment(){
   const snap=state.store?.getSnapshot(),id=snap?.scene?.participants[1];
   return snap?.game.mode==="story"&&id?Object.values(snap.calendar.appointments??{}).filter(a=>a.participants.includes(id)&&["confirmed","travelling"].includes(a.status)).sort((a,b)=>a.terms.start-b.terms.start)[0]:null;
 }
 function renderAppointment(){
   const a=nextAppointment(),button=$("lf-story-appointment"),snap=state.store?.getSnapshot();
   show("lf-story-appointment",!!a&&page==="conversation"&&snap?.scene?.channel!=="in_person"&&!testMode);
   if(!a)return;const ctx=state.store.getAppointmentContext(snap.scene.participants[1]),entry=ctx?.appointments.find(x=>x.id===a.id);
   button.replaceChildren(icon("calendar"),E("span","appointment-label",(entry?.start||"").replace("T"," · ")+" · "+a.terms.location.label));
   button.dataset.timing=a.status==="travelling"?"due":"future";button.disabled=locked();button.title="Go to appointment";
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
   return {...bridge.randomProfile({seed:seed(),mode:story?"story":"quick",gender,minAge:min,maxAge:max},id("character")),automaticAvatar:true};
 }
 function randomParts(p){
   if(!["female","male"].includes(p.gender))throw Error("Choose a gender first.");
   const age=Number.isInteger(p.age)&&p.age>=18&&p.age<=120?p.age:30;
   return bridge.randomProfile({seed:seed(),gender:p.gender,minAge:age,maxAge:age},p.id,p.profile_type);
 }
 function randomAppearance(p){
   const q=randomParts(p);p.physical=q.physical;p.general_outfit_style=q.general_outfit_style;p.permanent_seed=q.permanent_seed;
 }
 function physicalOptions(p,k,opts){
   if(k==="facialHair"&&p.gender!=="male"||k==="breastSize"&&p.gender!=="female")return [];
   return opts;
 }
 function randomPersonality(p){
   const q=randomParts(p);p.personality=q.personality;p.preferences=q.preferences;p.peculiarity=q.peculiarity;p.occupation=p.occupation||q.occupation;p.generation_seed=q.generation_seed;
 }
 function addProfile(p){const a=p.profile_type==="player"?players:characters,i=a.findIndex(q=>q.id===p.id);if(i>=0)a[i]=p;else a.push(p);}
 function choose(p){chosen=p;addProfile(p);if(p.gender)set("lf-single-gender",p.gender);if(situationMode==="random")situation=bridge.quick(p,val("lf-single-type"),seed());renderSetup();}
 function compatible(){return bridge.eligibleScenes(chosen,val("lf-single-type"));}
 function renderSituations(){
   const select=$("lf-custom-situation");select.replaceChildren(new Option("Select a situation…",""));
   for(const s of compatible())select.append(new Option(s.label+" · "+(s.type==="chat"?"Chat":"In Person"),s.id));
   select.value=situation?.id||"";
   const host=$("lf-single-situation-result");host.replaceChildren();
   if(situation)host.append(E("p","shell-note",situation.label));
   else host.append(E("p","shell-note","Compatible situations are selected by the shared relationship and duration rules."));
   show("lf-situation-select-form",situationMode==="select");show("lf-custom-situation-form",situationMode==="custom");
 }
 function renderSetup(){
   renderSituations();note("lf-chosen-character",chosen?chosen.name+", "+(chosen.age??"—")+" · "+(valid(chosen)?"Selected":"Incomplete profile"):"No character selected.");
   const box=$("lf-single-character-result");box.replaceChildren();show("lf-single-character-result",!!chosen);
   if(chosen){box.append(E("span","mini-avatar",initial(chosen)),E("p","shell-note","Selected profile."));}
   show("lf-single-dating-profile",!!chosen&&valid(chosen));
   $("lf-story-continue").disabled=state.store?.getSnapshot().game.mode!=="story";
   renderStoryImports();
 }
 function getSituation(){
   const type=val("lf-single-type");
   if(situationMode==="custom"){
     const description=val("lf-custom-description").trim();
     if(!description)throw Error("Enter a custom situation.");
     return {id:"custom",label:"Custom situation",type:type==="random"?pick(["chat","inperson"]):type,description};
   }
   if(situationMode==="select"&&(!situation||!compatible().some(s=>s.id===situation.id)))throw Error("Select an initial situation compatible with this character.");
   return situationMode==="random"&&situation?.context?situation:bridge.quick(chosen,type,seed(),situationMode==="select"?situation.id:null);
 }
 async function startQuick(){
   ensureUnlocked();
   if(!valid(player)){openEditor("player",player);throw Error("Complete the player before starting.");}
   if(!chosen){const {min,max}=range("lf-age-min","lf-age-max");choose(randomProfile(val("lf-single-gender"),min,max));}
   if(!valid(chosen)){openEditor("character",chosen);throw Error("Complete the character before starting.");}
   const s=getSituation();
   validateChatProfile(chosen);chatError="";
   state.newGame(player,"quick");storyContacts=[];storyQueue=[];storyCurrent=null;
   state.openScene(chosen,s);if(chat)chat.ensureConversation(state.store);
   bridge.initialize(state.store,s,{preserveExisting:true});
   if(situationMode==="custom"){
     chatAction=true;$("lf-custom-start").disabled=true;
     try{await bridge.classify(state.store,(s.type==="inperson"?"In-person interaction. ":"Remote chat. ")+s.description,providers?.text);}
     finally{chatAction=false;$("lf-custom-start").disabled=false;}
   }
   pageTo("conversation");intro(chosen,s);if(chosen.automaticAvatar)generateAvatar(chosen,state.store);
 }
 function intro(p,s){
   note("lf-intro-interaction",s.type==="inperson"?"In Person":"Chat");note("lf-intro-situation-title",s.label);
   note("lf-intro-situation-text",s.description);note("lf-intro-avatar",initial(p));note("lf-intro-character-name",p.name);
   note("lf-intro-relationship",p.relationship?.label||"Not established");note("lf-intro-known-for",p.known_for?.label||"Not established");
   note("lf-intro-known","Character identity and initial relationship come from the shared generator.");dialog("lf-intro-dialog");
 }
 function gameStamp(minute){
   const start=state.store.getClock().startAt;
   const iso=new Date(Date.parse(start+":00Z")+Math.max(0,minute)*60000).toISOString();
   return {date:iso.slice(8,10)+"/"+iso.slice(5,7)+"/"+iso.slice(2,4),time:iso.slice(11,16)};
 }
 const avatarJobs=new Map(),avatarGenerated=new Map(),avatarFailed=new Set();
 async function generateAvatar(p,game){
   if(!p||p.avatarRef||p.avatarAssetRef||testMode||!persistence||!providers?.image||!g.VGSceneImages||avatarFailed.has(p.id))return;
   if(avatarJobs.has(p.id))return avatarJobs.get(p.id);
   const request=(async()=>{let timer;try{
     const options=g.VGSceneImages.avatarOptions(p,bridge);
     const response=await Promise.race([Promise.resolve(providers.image(options)),new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error("Avatar request timed out.")),120000);})]);
     if(unsubscribed||game!==liveState.store)return;
     const blob=await g.VGSceneImages.toBlob(response),ref=await persistence.putImage(blob);
     p.avatarRef=ref;avatarGenerated.set(p.id,ref);
     if(Object.hasOwn(game.getSnapshot().characters,p.id))game.setProfileAvatar(p.id,ref);
     addProfile(p);if(!testMode&&page==="story")renderDiscovery();else if(!testMode&&page==="conversation"){avatarNode(selectedCharacter(),"avatar",initial(selectedCharacter()),$("lf-header-avatar"));renderContacts();if($("lf-story-profile-dialog").open)profileDialog(selectedCharacter(),true);}
     autosave();
   }catch(e){avatarFailed.add(p.id);if(!unsubscribed&&game===liveState.store&&storyCurrent?.id===p.id){note("lf-story-discover-note","Portrait unavailable. You can still like or skip this profile.");}}
   finally{clearTimeout(timer);avatarJobs.delete(p.id);}})();
   avatarJobs.set(p.id,request);return request;
 }
 function avatarUrl(p){
   const url=Number.isInteger(p?.avatar_index)?p.pictures?.[p.avatar_index]?.url:p?.avatar;
   return typeof url==="string"&&/^(https?:\/\/|blob:|data:image\/)/i.test(url)?url:"";
 }
 function avatarNode(p,cls,fallback,target){
   const el=target||E("div",cls,fallback||initial(p)),url=avatarUrl(p);el.dataset.avatarKey=p?.id||"";
   if(target){el.replaceChildren();el.textContent=fallback||initial(p);}
   if(url){const img=E("img");img.src=url;img.alt="";el.replaceChildren(img);}
   else if(persistence&&(p?.avatarRef||p?.avatarAssetRef||avatarGenerated.get(p?.id))){persistence.getImage(p.avatarRef||p.avatarAssetRef||avatarGenerated.get(p?.id)).then(blob=>{if(!blob||unsubscribed||el.dataset.avatarKey!==p?.id)return;const img=E("img"),url=URL.createObjectURL(blob);img.alt="";img.onload=img.onerror=()=>URL.revokeObjectURL(url);img.src=url;el.replaceChildren(img);}).catch(report);}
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
   const pendingTurn=state.store?.getPendingTurn(),blocked=!!pendingTurn||chatAction||review.status().running,available=testMode?!!testEngine:!!chat;
   $("lf-input").disabled=!available||blocked;
   $("lf-send").disabled=!available||blocked||!val("lf-input").trim();
   $("lf-input").placeholder=testMode?(testEngine?(blocked?"Applying test instruction…":"Write a game instruction…"):"Text provider unavailable"):chat?(blocked?"Waiting for this turn…":"Write a message"):"Text provider unavailable";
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
     if(testPending)add("player",snap.player,testPending.message,testPending.minute,"dialogue",true);
   }else{
     for(const turn of c?.transcript||[]){
       // Start/end times come from the single Game State clock.
       if(channel==="in_person"?turn.sceneId!==snap.scene.id:turn.channel==="in_person")continue;
       add("player",snap.player,turn.playerMessage,Number.isInteger(turn.gameStartSecond)?Math.floor(turn.gameStartSecond/60):turn.gameMinute);
       if(channel!=="chat"&&turn.channel!=="chat")for(const e of turn.wardrobeEvents||[])add("character",p,e.action+": "+e.type.replaceAll("_"," ")+" · "+e.status,turn.gameMinute,"action");
       for(const segment of segments(turn.characterResponse)){
         if(segment.kind==="action"&&(channel==="chat"||turn.channel==="chat"))continue;
         add("character",p,segment.text,turn.gameMinute,segment.kind);
       }
       if(turn.appointmentFeedback){const f=turn.appointmentFeedback;box.append(E("div","day",f.status==="not_scheduled"?"Appointment not scheduled · "+f.reason:"Appointment "+f.status+" · "+f.datetime.replace("T"," ")+" · "+f.label));}
     }
     if(pendingTurn&&pendingTurn.characterId===p.id)add("player",snap.player,pendingTurn.playerMessage,snap.clock.elapsedMinutes,"dialogue",true);
   }
   if(!box.children.length)box.append(E("div","day",gameStamp(snap.clock.elapsedMinutes).date));
   const status=$("lf-status");status.replaceChildren();status.classList.toggle("error",!!chatError);
   if(testMode){
     const upcoming=testEngine?.diagnostic().appointments.filter(x=>x.status==="scheduled").sort((a,b)=>a.when.localeCompare(b.when))[0];
     let label=chatError?"TEST MODE · "+chatError:chatAction?"TEST MODE · Interpreting instruction…":!testEngine?"TEST MODE · Text provider unavailable":"TEST MODE · Personality and affinity bypassed"+(testLastCount!=null?" · "+testLastCount+" applied action(s)":"");
     if(upcoming&&!chatAction&&!chatError)label+=" · Next date: "+upcoming.when.replace("T"," ")+" · "+upcoming.location;
     status.append(E("span","",label));
   }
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
   if(testMode){if(action==="send")return testCommand(val("lf-input").trim());return;}
   if(!chat||!state.store||page!=="conversation"||chatAction||review.status().running)return;
   const game=state.store;
   if(action==="discard"){
     const p=game.getPendingTurn();
     if(!p)return;
     const recorded=review.begin("conversation",p.playerMessage);
     try{chat.discard(game);recorded?.trace("Game State","turn discarded",{clock:game.getClock(),id:p.id});recorded?.finish("discarded");}
     catch(error){recorded?.finish("failed",error.message);throw error;}
     chatError="";set("lf-input",p.playerMessage);
     renderChat();renderContacts();resizeComposer();return;
   }
   const message=val("lf-input").trim();
   if(action==="send"&&(!message||game.getPendingTurn()))return;
   if(action==="retry"&&!game.getPendingTurn())return;
   chatAction=true;chatError="";
   // The async coordinator sets up Game State synchronously before provider invocation.
   const recorded=review.begin("conversation",action==="send"?message:game.getPendingTurn()?.playerMessage);
   activeReviewObserver=recorded;
   const task=action==="send"?chat.send(game,message):chat.retry(game);
   // Observe the result immediately, even if a DOM render fails.
   const outcome=task.then(value=>({value}),error=>({error}));
   try{
     if(action==="send"&&game.getPendingTurn())set("lf-input","");
     renderChat(true);renderContacts();resizeComposer();
     const result=await outcome;
     if(result.error)throw result.error;
     recorded?.trace("Interface","reply available", {reply:result.value.turn.character_response});
     recorded?.finish("committed");
   }catch(error){
     const actual=await outcome;
     recorded?.finish(actual.error?"failed":"committed",actual.error?.message||error?.message);
     chatError=String(error?.message||"Text generation failed.").slice(0,350);
     if(!game.getPendingTurn()&&action==="send")set("lf-input",message);
   }finally{
     activeReviewObserver=null;chatAction=false;
     if(!unsubscribed&&game===state.store){renderChat();renderContacts();resizeComposer();renderAppointment();renderSceneImage().catch(report);autosave();if($("lf-review-dialog").open)refreshReview();}
   }
 }
 // The persistent camera reads the authoritative scene token and content-addressed asset.
 let imageEntry=null,imageRequest=null,imageSuppressed=null,imageURL=null,correctionToken=null;
 const imageKey=game=>{const sc=game?.getSnapshot().scene;return sc&&sc.channel!=="chat"?game.getSnapshot().game.id+":"+sc.id+":"+sc.revision:null;};
 function releaseImageURL(){if(imageURL){URL.revokeObjectURL(imageURL);imageURL=null;}}
 function renderPictureControls(key,error=""){
   const box=$("lf-camera-actions");box.replaceChildren();
   const ready=!!imageEntry&&imageEntry.key===key;
   for(const [name,label,fn] of [["refresh","Regenerate image (+10 seed)",()=>requestSceneImage(true)],["edit","Correct image",openImageCorrection],["trash","Delete image",()=>{
     ensureUnlocked();state.store.deleteSceneImages();imageSuppressed=key;imageEntry=null;releaseImageURL();renderSceneImage();
   }]]){
     const b=btn("",fn,"");b.title=label;b.setAttribute("aria-label",label);b.append(icon(name));b.disabled=!key||(!persistence&&!testMode)||!providers?.image||!!imageRequest||chatAction||(name!=="refresh"&&!ready);box.append(b);
   }
   show("lf-camera-note",!!error);note("lf-camera-note",error);
 }
 function paintImage(entry,error=""){
   const key=imageKey(state.store),frame=$("lf-camera-frame");frame.replaceChildren();
   if(entry?.url&&entry.key===key){
     const img=E("img");img.src=entry.url;img.alt=state.store.getSnapshot().scene.channel==="in_person"?"Your point of view":"Latest webcam frame";img.setAttribute("role","button");img.setAttribute("tabindex","0");
     const zoom=()=>{$("lf-zoom-img").src=entry.url;dialog("lf-zoom");};
     img.addEventListener("click",safe(zoom));img.addEventListener("keydown",safe(e=>{if(e.key==="Enter"||e.key===" "){e.preventDefault();zoom();}}));frame.append(img);
     note("lf-camera-time",gameStamp(entry.minute).time);show("lf-camera-time",true);
   }else{const placeholder=E("div","image-placeholder");placeholder.append(icon("image"),document.createTextNode(error?"Image unavailable":imageRequest?"Generating…":!providers?.image||(!persistence&&!testMode)?"Image provider or storage unavailable":"Waiting for frame"));frame.append(placeholder);show("lf-camera-time",false);}
   renderPictureControls(key,error);
 }
 async function renderSceneImage(){
   const game=state.store,key=imageKey(game);
   if(!key){imageEntry=null;releaseImageURL();paintImage(null);return;}
   if(imageEntry?.key===key){paintImage(imageEntry);return;}
   if(imageRequest){paintImage(null);return;}
   const existing=game.getCurrentImages().at(-1);
   if(existing&&persistence){
     const blob=await persistence.getImage(existing.assetRef);
     if(unsubscribed||game!==state.store||imageKey(game)!==key)return;
     if(blob){releaseImageURL();imageURL=URL.createObjectURL(blob);imageEntry={key,record:existing,url:imageURL,minute:existing.gameMinute};paintImage(imageEntry);return;}
   }
   if(key===imageSuppressed||(!persistence&&!testMode)||!providers?.image||!g.VGSceneImages){paintImage(null);return;}
   return requestSceneImage(false);
 }
 async function requestSceneImage(regenerate=false,corrected=null){
   const game=state.store,key=imageKey(game);
   if(!key||imageRequest||(!persistence&&!testMode)||!providers?.image||!g.VGSceneImages||chatAction)return;
   imageSuppressed=null;
   const old=imageEntry?.key===key?imageEntry:null;
   const options=corrected||g.VGSceneImages.options(game.getSnapshot(),bridge,device());
   if(regenerate&&old)options.seed=g.VGSceneImages.nextSeed(old.record.parameters.seed);
   let record=null,timer;
   const isolated=testMode,request={game,key};imageRequest=request;paintImage(old);
   try{
     record=game.beginSceneImage({parameters:options});
     const response=await Promise.race([Promise.resolve(providers.image(options)),new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error("Image request timed out.")),120000);})]);
     if(unsubscribed||game!==state.store||imageKey(game)!==key){game.finishSceneImage(record.id,{error:"Superseded by another scene"});return;}
     const blob=await g.VGSceneImages.toBlob(response),assetRef=isolated?"test-only:"+record.id:await persistence.putImage(blob);
     const r=game.finishSceneImage(record.id,{assetRef});
     if(!r.isCurrent||unsubscribed||game!==state.store||imageKey(game)!==key)return;
     releaseImageURL();imageURL=URL.createObjectURL(blob);imageEntry={key,record:r.image,url:imageURL,minute:old?.minute??record.gameMinute};
   }catch(e){
     if(record)try{game.finishSceneImage(record.id,{error:String(e.message||e).slice(0,2000)});}catch{}
     if(game===state.store&&imageKey(game)===key){imageEntry=old;paintImage(old,String(e.message||e));}
     return;
   }finally{
     clearTimeout(timer);if(imageRequest===request)imageRequest=null;
     if(!unsubscribed&&game===state.store){if(imageKey(game)===key){renderPictureControls(key,$("lf-camera-note").textContent);if(imageEntry?.key===key)paintImage(imageEntry,$("lf-camera-note").textContent);}else if(page==="conversation")renderSceneImage().catch(report);autosave();}
   }
 }
 function openImageCorrection(){
   if(!imageEntry||imageEntry.key!==imageKey(state.store))return;
   correctionToken=imageEntry.key;const opt=imageEntry.record.parameters;
   set("lf-prompt",opt.prompt);set("lf-negative",opt.negativePrompt);set("lf-seed",opt.seed);set("lf-guidance",opt.guidanceScale);set("lf-correction-instruction","");note("lf-correction-note","Edit the framing or lighting. The underlying wardrobe remains unchanged.");dialog("lf-correction");
 }
 function openWardrobe(){
   const snap=state.store?.getSnapshot();if(!snap?.scene||!g.VGPaperDoll)throw Error("Start a scene first.");
   const box=$("lf-wardrobe-body");box.replaceChildren();
   for(const actor of snap.scene.participants){const p=actor===snap.player.id?snap.player:snap.characters[actor],section=E("section","profile-card"),doll=E("div");
     section.append(E("h3","",p.name),doll);
     const data=bridge.wardrobe.read(snap.wardrobe[actor]);
     g.VGPaperDoll.render(doll,data,{assets:bridge.wardrobe.assets()},{gender:p.gender,appearance:p.physical,neutralSurface:true,assetResolver:g.VGLabAssetResolver,label:p.name+" wardrobe"});
     for(const i of data.items)section.append(E("p","",i.description+" · "+i.status+" / "+i.condition+" / "+i.configuration));
     box.append(section);
   }
   close("lf-dev-dialog");dialog("lf-wardrobe-dialog");
 }
 function renderConversation(){
   const p=selectedCharacter();if(!p)return;
   const h=$("lf-header-avatar");avatarNode(p,"avatar",initial(p),h);note("lf-contact-name",p.name);
   const ch=state.store.getSnapshot().scene.channel;
   const label=$("lf-contact-state");label.replaceChildren();label.classList.toggle("active",ch==="webcam");if(ch==="webcam")label.append(icon("video"));label.append(document.createTextNode(ch==="in_person"?"In Person":ch==="webcam"?"Webcam active":"Text chat"));
   renderChat(true);
   renderSceneImage().catch(report);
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
     if(!draft.relationship?.id||!draft.known_for?.id)relationship(draft,"strangers","just_met");
     for(const [target,items] of [["lf-character-relationship",catalog.relationships],["lf-character-known",bridge.durations(draft.relationship.id,draft.age||120)]]){$(target).replaceChildren(...items.map(x=>new Option(x.label,x.id)));}
   }
   note(isP?"lf-player-feedback":"lf-character-feedback","Draft in this tab only. Use the profile button below to apply changes.");
   for(const k of isP?["name","age","gender","bio"]:["name","age","gender","relationship","knownFor"]){
     const key=k==="knownFor"?"known":k;set("lf-"+kind+"-"+key,k==="relationship"?draft.relationship?.id:k==="knownFor"?draft.known_for?.id:draft[k]);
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
     for(const [k,label,options] of fields){const opts=physicalOptions(draft,k,options);if(opts.length)selectField(box,label,opts,draft.physical[k],v=>{if(v)draft.physical[k]=v;else delete draft.physical[k];});}
   }
   const tr=$("lf-trait-fields");tr.replaceChildren();
   for(const t of STUDIO_CATALOG.personality_traits)selectField(tr,t.label,t.levels.map(l=>({value:l.value,label:l.value+" — "+l.label})),draft.personality[t.id],v=>{draft.personality[t.id]=v?Number(v):null;});
   const prefs=$("lf-preference-fields");prefs.replaceChildren();
   for(const k of PREF_GROUPS){
     const section=E("section","studio-field studio-group"),heading=E("div","studio-title-row",k[0].toUpperCase()+k.slice(1)),panel=E("div","studio-group-options");
     const selected=new Set((draft.preferences[k]||[]).map(x=>x.id));
     for(const o of STUDIO_CATALOG.multiselect_options[k]){
       const label=E("label","studio-option"),input=E("input");input.type="checkbox";input.checked=selected.has(o.id);
       input.addEventListener("change",()=>{if(input.checked)selected.add(o.id);else selected.delete(o.id);draft.preferences[k]=STUDIO_CATALOG.multiselect_options[k].filter(x=>selected.has(x.id)).map(x=>({...x}));});
       label.append(input,document.createTextNode(o.label));panel.append(label);
     }
     section.append(heading,panel);prefs.append(section);
   }
   const out=$("lf-outfit-fields");out.replaceChildren();
   if(draft.profile_type==="character"){
     const styles=bridge.styles(draft.gender);
     selectField(out,"Occupation",bridge.catalog.occupations,draft.occupation,v=>draft.occupation=v);
     selectField(out,"General clothing style",styles.map(x=>({value:x.outfit_id,label:x.style})),draft.general_outfit_style?.outfit_id,v=>draft.general_outfit_style=styles.find(x=>x.outfit_id===v)||null);
     selectField(out,"Peculiarity",STUDIO_CATALOG.peculiarities.map(x=>typeof x==="string"?x:{value:x.id,label:x.label}),typeof draft.peculiarity==="object"?draft.peculiarity?.id:draft.peculiarity,v=>draft.peculiarity=v);
   }
   set("lf-permanent-seed",draft.permanent_seed);
   note("lf-studio-image-status","Three-picture generation and manual selection are planned for the next update.");
   const pics=$("lf-profile-pictures");pics.replaceChildren();
   for(let i=1;i<=3;i++)pics.append(E("div","image-placeholder","Picture "+i+" · Pending"));
   note("lf-profile-avatar","Avatar not selected");note("lf-studio-missing","Choose name, adult age, gender, relationship, duration, occupation and general clothing style.");
   for(const k of ["name","age","relationship","known","seed"]){const r=$("lf-basic-"+k+"-reveal");r.checked=true;r.disabled=false;const key=k==="seed"?"lf-permanent-seed":"lf-character-"+k;show(key,true);show("lf-basic-"+k+"-cover",false);}
 }
 function useDraft(){
   ensureUnlocked();
   if(!draft||!valid(draft))throw Error("Enter name, gender and age (18–120).");
   if(draft.permanent_seed!==null&&(!Number.isInteger(draft.permanent_seed)||draft.permanent_seed<1||draft.permanent_seed>999999999))throw Error("Enter a valid seed or clear it.");
   if(draft.profile_type==="character"){delete draft.automaticAvatar;draft=bridge.finalize(draft);validateChatProfile(draft);}
   addProfile(draft);
   if(persistence&&!testMode)persistence.saveProfile(draft).catch(report);
   if(draft.profile_type==="player"){player=draft;state.reset();storyContacts=[];storyQueue=[];storyCurrent=null;chosen=null;}
   else choose(draft);
   draft=null;show("lf-studio",false);show("lf-character-editor",false);pageTo("game");
 }
 async function openLoad(kind,origin){
   if(persistence&&!testMode){for(const p of await persistence.profiles())if(p.profile_type===kind){
     if(kind==="character"){
       relationship(p,p.relationship?.id||p.relationship_id||"strangers",p.known_for?.id||p.acquaintance_duration_id||"just_met");
     }
     addProfile(p);
   }}
   loadContext={kind,origin,selected:null};note("lf-load-title","Load "+kind);renderLoad();dialog("lf-load-dialog");
 }
 function renderLoad(){
   const list=loadContext.kind==="player"?players:characters,box=$("lf-load-list");box.replaceChildren();
   for(const p of list){const b=btn("",()=>{loadContext.selected=p;renderLoad();},"profile-option");b.setAttribute("aria-pressed",String(loadContext.selected?.id===p.id));const copybox=E("span","option-copy");copybox.append(E("b","",p.name||"Unnamed"),E("small","",valid(p)?String(p.age)+" · Saved profile":"Incomplete"));b.append(E("span","mini-avatar",initial(p)),copybox);box.append(b);}
   note("lf-load-note",list.length?"Choose a character or player profile.":"No saved profiles.");$("lf-load-confirm").disabled=!loadContext.selected;
 }
 function renderStoryImports(){
   const list=$("lf-story-import-list"),prev=new Set(Array.from(list.querySelectorAll("input:checked")).map(x=>x.value));list.replaceChildren();
   const include=val("lf-story-import")==="include";show("lf-story-import-panel",include);
   if(!include)return;
   for(const p of characters.filter(valid)){const item=E("label","studio-option"),c=E("input");c.type="checkbox";c.value=p.id;c.checked=prev.has(p.id);item.append(c,document.createTextNode(p.name+", "+p.age));list.append(item);}
   if(!list.children.length)list.append(E("p","shell-note","No complete character profiles."));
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
   content.append(E("h2","",p.name+", "+p.age),E("p","",p.bio||"Biography pending."));
   for(const [key,title] of [["interests","Interests"],["loves","Loves"]]){
     const values=STUDIO_CATALOG.multiselect_options[key].filter(x=>p.preferences?.[key]?.some(v=>v.id===x.id)).slice(0,3);
     if(values.length){const tags=E("div","story-tags");for(const v of values)tags.append(E("span","story-tag",v.label));content.append(E("h3","",title),tags);}
   }card.append(photo,content);return card;
 }
 function contactRemoved(p){return !!p&&Object.hasOwn(state.store?.getSnapshot()?.removedContacts??{},p.id);}
 function pruneRemovedContacts(){
   const removed=state.store?.getSnapshot()?.removedContacts??{};
   const kept=p=>!Object.hasOwn(removed,p.id);
   storyContacts=storyContacts.filter(kept);storyQueue=storyQueue.filter(kept);
   if(storyCurrent&&!kept(storyCurrent))storyCurrent=storyQueue.shift()||null;
 }
 function renderDiscovery(){
   pruneRemovedContacts();
   const box=$("lf-story-card");box.replaceChildren();
   if(storyCurrent){box.append(storyCard(storyCurrent));generateAvatar(storyCurrent,state.store);}else box.append(E("div","story-card-empty","No more preview profiles. Open your contacts or start a new story."));
   show("lf-story-vote-row",!!storyCurrent);note("lf-story-discover-note","Generated profiles · Contacts and history are saved.");renderContacts();
 }
 function openContact(p){
   ensureUnlocked();if(testMode||contactRemoved(p)||!storyContacts.some(contact=>contact.id===p.id))return;validateChatProfile(p);chatError="";
   const snap=state.store.getSnapshot();
   if(snap.scene?.participants[1]!==p.id||snap.scene?.status==="suspended"){
     const scene={type:"chat",description:p.relationship?.id==="strangers"?"Two adults matched through the dating app and are chatting remotely.":"Two adults who already know each other reconnect through the dating app.",location:"Remote"};
     state.openScene(p,scene);if(chat)chat.ensureConversation(state.store);bridge.initialize(state.store,scene,{preserveExisting:true});
   }else if(chat)chat.ensureConversation(state.store);close("lf-story-agenda-dialog");pageTo("conversation");
 }
 function vote(like){
   ensureUnlocked();
   pruneRemovedContacts();if(!storyCurrent)return;const p=storyCurrent;storyCurrent=storyQueue.shift()||null;
   if(like){if(!storyContacts.some(x=>x.id===p.id))storyContacts.push(p);addProfile(p);if(!Object.hasOwn(state.store.getSnapshot().characters,p.id))state.store.addCharacter(copy(p));} $("lf-story-card").scrollTop=0;renderDiscovery();autosave();
 }
 function renderContacts(){
   pruneRemovedContacts();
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
 // The profile opened from the chat avatar uses the character's committed scores.
 // Discover and the Character Studio keep their existing profile cards.
 function affinityPanel(p){
   const relationship=state.store?.getSnapshot()?.conversations?.[p.id]?.engineSession?.relationship_state;
   const panel=E("section","profile-affinity");panel.setAttribute("aria-label","Affinity");
   for(const [key,label] of [["rapport","Rapport"],["sexual_attraction","Sexual attraction"],["romantic_interest","Romantic interest"],["engagement","Engagement"]]){
     const value=relationship?.[key],known=Number.isFinite(value)&&value>=0&&value<=100;
     const row=E("div","profile-affinity-row"),heading=E("div","profile-affinity-label");
     heading.append(E("span","",label),E("span","profile-affinity-value",known?String(value):"—"));
     const track=E("div","profile-affinity-track");
     if(known){
       track.setAttribute("role","progressbar");track.setAttribute("aria-label",label);
       track.setAttribute("aria-valuemin","0");track.setAttribute("aria-valuemax","100");track.setAttribute("aria-valuenow",String(value));
       const fill=E("div","profile-affinity-fill");fill.style.width=value+"%";track.append(fill);
     }else{track.setAttribute("aria-hidden","true");heading.lastElementChild.setAttribute("aria-label","Not available");}
     row.append(heading,track);panel.append(row);
   }
   return panel;
 }
 function profileDialog(p,fromAvatar=false){
   if(!p)return;
   const card=storyCard(p);
   $("lf-story-profile-dialog").classList.toggle("avatar-profile-dialog",fromAvatar);
   if(fromAvatar)card.querySelector(".story-profile-content").append(affinityPanel(p));
   const isStoryContact=fromAvatar&&!testMode&&!contactRemoved(p)&&storyContacts.some(contact=>contact.id===p.id);
   const inPerson=state.store?.getSnapshot()?.scene?.channel==="in_person";
   $("lf-story-remove").disabled=locked()||typeof state.store?.removeContact!=="function";
   $("lf-story-remove").title=locked()?"Wait for the current response.":"";
   $("lf-story-profile-body").replaceChildren(card);show("lf-story-remove",isStoryContact&&!inPerson);dialog("lf-story-profile-dialog");
 }
 function removeCurrentContact(){
   ensureUnlocked();
   const p=selectedCharacter();
   if(testMode||!p||contactRemoved(p)||!storyContacts.some(contact=>contact.id===p.id)||state.store.getSnapshot().scene?.channel==="in_person")return;
   if(!g.confirm("Remove "+p.name+" from your contacts? Pending appointments will be cancelled. Their history and memories will be kept."))return;
   try{state.store.removeContact(p.id);}catch(error){g.alert(error.message||"Unable to remove contact.");return;}
   pruneRemovedContacts();chatError="";set("lf-input","");
   close("lf-story-profile-dialog");close("lf-story-agenda-dialog");pageTo("story");
   // Save & Load supplies autosave; Game State also notifies its subscribers.
   if(typeof autosave==="function")autosave();
 }
 function testScene(channel){
   if(!testMode)return;ensureUnlocked();
   const scene=state.store.getSnapshot().scene;
   const situation=val("lf-situation").trim()||scene.situation;
   state.store.updateScene({channel:channel==="video"?"webcam":channel==="inperson"?"in_person":"chat",situation},state.store.getSceneToken());
   set("lf-mode",channel);renderConversation();
 }
 function testLight(target){
   if(!testMode)return;ensureUnlocked();
   const now=state.store.getClock().now,minute=Number(now.slice(11,13))*60+Number(now.slice(14,16));
   const h=target==="day"?360:1200;state.store.advanceClock((h-minute+1440)%1440||1440);renderConversation();
 }
 function testSample(){
   if(!testMode)return;ensureUnlocked();
   const minute=state.store.getClock().elapsedMinutes;
   testMessages=[{role:"character",kind:"dialogue",text:"Hey! How was your day?",minute},{role:"player",kind:"dialogue",text:"Pretty good!",minute},{role:"character",kind:"action",text:"Smiles and waves.",minute},{role:"character",kind:"dialogue",text:"Nice to hear from you!",minute}];renderConversation();
 }
 async function testCommand(message){
   if(!testMode||!testEngine||!message||chatAction||review.status().running)return;
   if(message.length>2000){chatError="Test instructions must be at most 2,000 characters.";renderChat();return;}
   const engine=testEngine;
   chatAction=true;chatError="";testPending={message,minute:state.store.getClock().elapsedMinutes};
   // Keep the text until a validated plan commits, so a failed request is easy to retry.
   const recorded=review.begin("fixture",message);
   try{
     renderChat(true);
     const result=await engine.send(message,recorded?.trace);
     recorded?.finish("committed");
     if(unsubscribed||!testMode||engine!==testEngine)return;
     testMessages.push({role:"player",kind:"dialogue",text:message,minute:result.startMinute});
     for(const event of result.events)testMessages.push({role:"character",kind:"action",text:event.description,minute:result.minute});
     testMessages.push({role:"character",kind:"dialogue",text:result.reply,minute:result.minute});
     testLastCount=result.events.length;set("lf-input","");
   }catch(error){recorded?.finish("failed",error?.message);chatError=String(error?.message||"Test request failed.").slice(0,350);}
   finally{
     chatAction=false;testPending=null;
     if(!unsubscribed&&testMode&&engine===testEngine){syncTester();renderConversation();resizeComposer();if($("lf-review-dialog").open)refreshReview();}
   }
 }
 function syncTester(){
   const ch=state.store?.getSnapshot().scene?.channel;
   set("lf-device",deviceOverride);set("lf-mode",ch==="webcam"?"video":ch==="in_person"?"inperson":"chat");
   set("lf-situation",state.store?.getSnapshot().scene?.situation||"");
   note("lf-test-toggle","Test mode: "+(testMode?"ON":"OFF"));$("lf-test-toggle").setAttribute("aria-pressed",String(testMode));
   note("lf-tester-toggle",testMode?"Exit test mode":"Start test mode");
   note("lf-plugin-status",testMode?(testEngine?"Natural-language QA interpreter · Personality and affinity bypassed · Live game unchanged":"Text provider unavailable · Manual preview only"):"Text: "+(chat?"ready":"unavailable")+" · Images: "+(providers?.image?"ready":"unavailable"));
   for(const k of ["lf-mode","lf-situation","lf-light-test","lf-example","lf-reset"])$(k).disabled=!testMode||chatAction;
   $("lf-camera-test").disabled=!testMode||chatAction||!providers?.image;
 }
 function toggleTest(){
   ensureUnlocked();close("lf-dev-dialog");close("lf-settings-dialog");
   if(!testMode){
     testReturn={page,input:val("lf-input"),error:chatError,device:deviceOverride};
     const existing=selectedCharacter(),p=existing?copy(existing):{...bridge.randomProfile({seed:77,gender:"female",minAge:30,maxAge:30},id("character")),name:"Jamie"};
     const original=state.store?.getSnapshot(),scene=original?.scene;
     state=g.VGUiState.create(g.VGGameState);testMode=true;testMessages=[];testPending=null;testLastCount=null;chatError="";
     state.newGame(copy(player),"quick");state.openScene(p,{type:scene?.channel==="in_person"?"inperson":"chat",description:scene?.situation||"Two adults in a local test scene.",location:scene?.location||""});
     if(scene?.channel==="webcam")state.setWebcam(true);
     if((original?.clock.elapsedSeconds??0)>0)state.store.advanceClockSeconds(original.clock.elapsedSeconds);
     const fixture=state.store,actors=[fixture.getSnapshot().player.id,p.id];
     bridge.initialize(fixture,{});
     for(const actor of actors){
       const prior=original?.wardrobe?.[actor];
       if(prior?.schema==="vg-wardrobe-1")fixture.setAppearance(actor,copy(prior),copy(original?.visualState?.[actor]||{}),fixture.getSceneToken(),original?.sceneRuntime?.appearance?.[actor]);
     }
     if(typeof providers?.text==="function"){
       testEngine=g.VGNaturalTestEngine.create({core:g.VGGameState,store:fixture,bridge,generateText:({instruction})=>providers.text({instruction})});
       const local=testEngine;
       // The test interpreter replaces its detached store only after a fully valid plan.
       state={get store(){return local.store;},clock:()=>local.store.getClock(),reset(){}};
     }

     set("lf-input","");pageTo("conversation");syncTester();dialog("lf-settings-dialog");
   }else{
     state=liveState;testMode=false;testEngine=null;testPending=null;testLastCount=null;testMessages=[];chatError=testReturn.error;deviceOverride=testReturn.device;
     set("lf-input",testReturn.input);const next=testReturn.page;testReturn=null;pageTo(next);syncTester();
   }
 }
 function exportTxt(){
   const snap=state.store?.getSnapshot();if(!snap){note("lf-dev-feedback","Start a game first.");return;}
   const lines=[];
   if(testMode){for(const m of testMessages)lines.push(gameStamp(m.minute).date+" "+gameStamp(m.minute).time+" "+m.role+" ["+m.kind+"]: "+m.text);}
   else for(const [id,c] of Object.entries(snap.conversations)){lines.push(snap.characters[id].name);for(const t of c.transcript){lines.push(gameStamp(Number.isInteger(t.gameStartSecond)?Math.floor(t.gameStartSecond/60):t.gameMinute).time+" You: "+t.playerMessage,gameStamp(t.gameMinute).time+" "+snap.characters[id].name+": "+t.characterResponse);}}
   const url=URL.createObjectURL(new Blob([lines.join("\n")],{type:"text/plain;charset=utf-8"})),a=E("a");a.href=url;a.download="VG-conversation"+(testMode?"-test":"")+".txt";document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),2000);
 }
 function refreshReview(){
   const status=review.status();
   note("lf-review-capture","Conversation recording: "+(status.mode==="off"?"OFF":"ON"));
   $("lf-review-capture").setAttribute("aria-pressed",String(status.mode!=="off"));
   if(!$("lf-review-dialog").open)return;
   const report=review.results(),records=report.records,select=$("lf-review-turn"),old=reviewSelection;
   select.replaceChildren();
   for(const r of records.slice().reverse())select.append(new Option("#"+r.id+" · "+r.mode+" · "+r.status+" · "+r.message.slice(0,65),String(r.id)));
   const selected=records.find(r=>r.id===Number(old))||records.at(-1);
   reviewSelection=selected?.id??null;select.value=selected?String(selected.id):"";
   const eligible=records.filter(g.VGConversationReview.eligible),kinds=g.VGConversationReview.KINDS;
   let ready=0,total=0,score=0,denom=0,failed=0;
   for(const r of eligible)for(const k of kinds){total++;const v=r.reviews[k];if(v?.status==="complete"){ready++;if(k==="personality")for(const c of v.result.checks){if(c.rating!=="not_applicable"){denom++;score+=c.rating==="match"?1:c.rating==="partial"?0.5:0;}}}if(v?.status==="failed")failed++;}
   note("lf-review-info","Capture: "+status.mode+" · "+records.length+" recorded · "+ready+"/"+total+" reviews complete"+(denom?" · Personality estimate "+Math.round(100*score/denom)+"%":"")+(status.dropped?" · "+status.dropped+" older records dropped":"")+". Reviews use the text provider only when requested. Test-mode fixtures are trace-only.");
   const busy=status.running||status.active>0||chatAction;
   $("lf-review-all").disabled=busy||!eligible.length||ready===total||!providers?.text;
   $("lf-review-failed").disabled=busy||!failed||!providers?.text;
   $("lf-review-stop").disabled=!status.running;
   $("lf-review-clear").disabled=busy||!records.length;
   $("lf-review-import").disabled=busy;
   $("lf-review-export").disabled=busy||!records.length;
   const box=$("lf-review-results");box.replaceChildren();
   if(selected){
     if(!g.VGConversationReview.eligible(selected))box.append(E("p","tool-note","No semantic checks: only committed normal conversation turns with a captured context can be evaluated."));
     else{
       for(const k of kinds){
         const v=selected.reviews[k],card=E("div","field");
         card.append(E("strong","",g.VGConversationReview.LABELS[k]+" · "+(v?.status||"not tested")));
         const b=btn(v?.status==="complete"?"Retest":"Test",()=>runReviews("individual",selected.id,k));b.disabled=busy||!providers?.text;card.append(b);
         if(v?.error)card.append(E("p","tool-note",v.error));
         if(v?.result){card.append(E("p","",v.result.summary));for(const c of v.result.checks)card.append(E("p","tool-note",c.ref+" · "+c.rating+" — "+c.evidence+" · "+c.comment));}
         box.append(card);
       }
       if(selected.localChecks){box.append(E("strong","","JavaScript checks"));for(const c of selected.localChecks)box.append(E("p","tool-note",(c.ok?"PASS":"FAIL")+" · "+c.name+" — "+c.detail));}
       if(selected.localError)box.append(E("p","tool-note",selected.localError));
     }
   }
   note("lf-review-trace",selected?JSON.stringify(selected.steps,null,2):"No capture. Enable conversation recording before playing.");
 }
 async function runReviews(selection,id,kind){
   if(chatAction||review.status().active)throw Error("Wait until the current message completes.");
   note("lf-review-feedback","Evaluating captured turns…");
   try{const task=review.run(selection,id,kind);updateChatControls();await task;note("lf-review-feedback","Review run finished. See individual results.");}
   catch(e){note("lf-review-feedback",String(e?.message||e));}
   finally{refreshReview();updateChatControls();}
 }
 function exportReview(){
   const data=review.results();
   if(!data.records.length){note("lf-dev-feedback","Enable conversation recording before playing.");note("lf-review-feedback","No captured turns.");return;}
   const url=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:"application/json"})),a=E("a");a.href=url;a.download="VG-conversation-review.json";document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),2000);
 }
 function diagnostic(){
   return {version:VERSION,characterAppearanceVersion:bridge.version,sourceCommit:bridge.sourceCommit,agendaAutomation:"Story chat to canonical calendar; no offline decisions",catalogGaps:bridge.gapReport(state.store?.getSnapshot()),conversationReview:review.status(),testMode,testMessages:testMode?copy(testMessages):undefined,testResults:testMode?testEngine?.diagnostic():undefined,testInterpreterVersion:g.VGNaturalTestEngine.VERSION,gameStateVersion:g.VGGameState.VERSION||g.VGGameState.version||"0.1.0",providersAvailable:{text:typeof providers?.text==="function",image:typeof providers?.image==="function"},page,viewport:[innerWidth,innerHeight],game:state.store?.getSnapshot()||null,storage:persistence?"indexeddb":"memory-only",chat:chat?"connected":"provider unavailable",chatEngineVersion:g.VGChatEngine.VERSION,chatCoordinatorVersion:g.VGChatCoordinator.VERSION,chatBusy:chatAction,images:providers?.image&&persistence?"connected":"unavailable"};
 }
 function diagnosticRender(){note("lf-dev-output",JSON.stringify(diagnostic(),null,2));}
 function syncLogicStore(){logicMonitor?.attachStore(liveState.store);}
 async function activateLogic(mode){
   if(chatAction||review.status().running)throw Error("Wait for the current turn or review.");
   review.configure(mode==="off"?"off":"record");
   if(mode==="off"&&!logicMonitor){note("lf-logic-status","Logic monitor: OFF");return;}
   if(!logicMonitor){
     if(!g.VGLiveLogicMonitor){
       if(!scriptUrl)throw Error("Load app/dev/live-logic-monitor.js before mounting the UI.");
       logicLoading??=import(new URL("../dev/live-logic-monitor.js",scriptUrl).href).finally(()=>{logicLoading=null;});
       await logicLoading;
     }
     if(unsubscribed)return;
     // A second click while loading shares the same monitor instance.
     if(!logicMonitor){logicMonitor=g.VGLiveLogicMonitor.create();logicPanel=g.VGLiveLogicMonitor.mountPanel(logicMonitor);}
   }
   syncLogicStore();logicMonitor.setMode(mode);
   note("lf-logic-status","Logic monitor: "+mode.toUpperCase());
   if(mode==="live"){close("lf-dev-dialog");logicPanel.show();}
   else logicPanel.hide();
 }
 // Displaying an existing deferred trace does not change the capture mode.
 function inspectLogic(){if(!logicMonitor){note("lf-logic-status","Activate the monitor first.");return;}close("lf-dev-dialog");logicPanel.show();}

 function exportState(){
   if(!state.store){note("lf-dev-feedback","Start a game first.");return;}
   const url=URL.createObjectURL(new Blob([testMode?JSON.stringify(diagnostic(),null,2):state.store.serialize()],{type:"application/json"})),a=E("a");a.href=url;a.download=testMode?"VG-qa-test-results.json":"VG-game-state-preview.json";document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),2000);
 }
 // All event bindings are scoped to this interface. Nothing is imported from tester storage.
 for(const [target,name] of [["lf-dev-button","dev"],["lf-settings","menu"],["lf-send","send"],["lf-pov-eyes","eyes"],["lf-zoom-pov-eyes","eyes"],["lf-story-agenda-button","contacts"],["lf-story-like","thumbup"],["lf-story-dislike","thumbdown"]])$(target).append(icon(name));
 for(const b of app.querySelectorAll("[data-close]"))b.addEventListener("click",()=>close(b.dataset.close));
 on("lf-settings",()=>{if(testMode){syncTester();dialog("lf-settings-dialog");}else{show("lf-nav-resume",page!=="conversation"&&!!state.store?.getSnapshot().scene);dialog("lf-menu-dialog");}});on("lf-dev-button",()=>{note("lf-logic-status","Logic monitor: "+(logicMonitor?.mode||"off").toUpperCase());syncTester();refreshReview();if(!$("lf-dev-output").hidden)diagnosticRender();dialog("lf-dev-dialog");});
 on("lf-dev-tester",()=>{close("lf-dev-dialog");syncTester();dialog("lf-settings-dialog");});
 on("lf-logic-off",()=>activateLogic("off"));on("lf-logic-deferred",()=>activateLogic("deferred"));on("lf-logic-live",()=>activateLogic("live"));on("lf-logic-inspect",inspectLogic);
 on("lf-test-toggle",toggleTest);on("lf-tester-toggle",toggleTest);
 on("lf-device",()=>{deviceOverride=val("lf-device");layout();updateChatControls();},"change");
 on("lf-camera-test",()=>{if(!testMode)return;ensureUnlocked();if(state.store.getSnapshot().scene.channel==="chat")testScene("video");else requestSceneImage(true);close("lf-settings-dialog");});
 on("lf-mode",()=>testScene(val("lf-mode")),"change");on("lf-situation",()=>testScene(val("lf-mode")),"change");
 on("lf-example",()=>{testSample();close("lf-settings-dialog");});on("lf-reset",()=>{if(testMode){ensureUnlocked();testMessages=[];renderConversation();close("lf-settings-dialog");}});
 on("lf-light-test",()=>{testLight(app.dataset.light==="day"?"night":"day");close("lf-settings-dialog");});
 on("lf-webcam-toggle",()=>{ensureUnlocked();state.setWebcam(state.store.getSnapshot().scene.channel!=="webcam");close("lf-menu-dialog");renderConversation();});
 on("lf-dev-expand",()=>{const open=$("lf-dev-output").hidden;diagnosticRender();show("lf-dev-output",open);$("lf-dev-expand").setAttribute("aria-expanded",String(open));note("lf-dev-indicator",open?"−":"+");});
 on("lf-wardrobe-open",openWardrobe);
 on("lf-apply-correction",()=>{if(correctionToken!==imageKey(state.store))throw Error("The scene changed.");const opt={...imageEntry.record.parameters,prompt:val("lf-prompt").trim(),negativePrompt:val("lf-negative").trim(),seed:Number(val("lf-seed")),guidanceScale:Number(val("lf-guidance"))};if(!opt.prompt||!Number.isInteger(opt.seed)||opt.seed<1||opt.seed>999999999||!Number.isFinite(opt.guidanceScale)||opt.guidanceScale<1||opt.guidanceScale>30)throw Error("Invalid image parameters.");close("lf-correction");return requestSceneImage(false,opt);});
 on("lf-export-picture",()=>{const snap=state.store?.getSnapshot();if(!snap)throw Error("Start a scene first.");const safeImages=Object.values(snap.images).map(({id,sceneId,sceneRevision,gameMinute,parameters,status,error})=>({id,sceneId,sceneRevision,gameMinute,parameters,status,error}));const url=URL.createObjectURL(new Blob([JSON.stringify(safeImages,null,2)],{type:"application/json"})),a=E("a");a.href=url;a.download="VG-image-debug.json";document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),2000);});
 on("lf-export-txt",exportTxt);on("lf-export-state",exportState);
 on("lf-export-gaps",()=>{const url=URL.createObjectURL(new Blob([JSON.stringify(bridge.gapReport(state.store?.getSnapshot()),null,2)],{type:"application/json"})),a=E("a");a.href=url;a.download="VG-catalog-gaps.json";document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),2000);});
 on("lf-export-chat",exportReview);
 on("lf-review-capture",()=>{if(chatAction||review.status().running)throw Error("Wait for the current turn or review.");activateLogic(review.status().mode==="off"?"deferred":"off");});
 on("lf-review-open",()=>{close("lf-dev-dialog");dialog("lf-review-dialog");refreshReview();});
 on("lf-review-turn",()=>{reviewSelection=Number(val("lf-review-turn"));refreshReview();},"change");
 on("lf-review-all",()=>runReviews("all"));
 on("lf-review-failed",()=>runReviews("failed"));
 on("lf-review-stop",()=>review.stopAfterCurrent());
 on("lf-review-export",exportReview);
 on("lf-review-clear",()=>{review.clear();reviewSelection=null;refreshReview();});
 on("lf-review-import",()=>$("lf-review-file").click());
 on("lf-review-file",async e=>{try{const file=e.target.files?.[0];if(!file)return;if(file.size>16000000)throw Error("Report exceeds 16 MB.");review.load(JSON.parse(await file.text()));reviewSelection=null;refreshReview();note("lf-review-feedback","Trace imported; evaluations can be rerun.");}catch(e){note("lf-review-feedback",String(e?.message||e));}finally{e.target.value="";}},"change");
 for(const k of ["lf-nav-settings","lf-generate-profile-pictures","lf-random-avatar","lf-story-load","lf-story-retry","lf-story-finish-encounter","lf-prepare-correction"])pending(k,"Not connected in this integration stage.");
 if(liveState.integrated){on("lf-story-appointment",()=>{ensureUnlocked();const a=nextAppointment();if(!a)return;if(!g.confirm("Go to your appointment at "+a.terms.location.label+"? Game time will advance to your arrival."))return;state.store.enterAppointment(a.id);bridge.initialize(state.store,{},{preserveExisting:true});renderConversation();autosave();});$("lf-story-finish-encounter").disabled=false;$("lf-story-finish-encounter").title="";on("lf-story-finish-encounter",()=>{ensureUnlocked();const snap=state.store.getSnapshot();const a=Object.values(snap.calendar.appointments??{}).find(a=>a.status==="in_progress"&&a.encounterId===snap.scene?.encounterId);if(a)state.store.finishAppointment(a.id);else state.finish();pageTo(snap.game.mode==="story"?"story":"game");});}
 if(persistence){
   $("lf-story-load").disabled=false;$("lf-story-load").title="";on("lf-story-load",openSaves);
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
 on("lf-single-type",()=>{situation=situationMode==="random"&&chosen?bridge.quick(chosen,val("lf-single-type"),seed()):null;renderSituations();},"change");
 on("lf-single-gender",()=>{if(chosen&&chosen.gender!==val("lf-single-gender")){chosen=null;situation=null;renderSetup();}},"change");
 on("lf-situation-random",()=>{situationMode="random";situation=chosen?bridge.quick(chosen,val("lf-single-type"),seed()):null;renderSituations();});
 on("lf-situation-select",()=>{situationMode="select";situation=null;renderSituations();});
 on("lf-custom-situation",()=>{situation=compatible().find(s=>s.id===val("lf-custom-situation"))||null;renderSituations();},"change");
 on("lf-situation-custom",()=>{situationMode="custom";situation=null;renderSituations();});
 on("lf-custom-random-character",()=>{const {min,max}=range("lf-age-min","lf-age-max");choose(randomProfile(val("lf-single-gender"),min,max));});
 on("lf-custom-advanced",()=>openEditor("character",chosen));on("lf-custom-start",startQuick);
 on("lf-intro-begin",()=>close("lf-intro-dialog"));$("lf-intro-dialog").addEventListener("cancel",e=>e.preventDefault());
 for(const kind of ["player","character"])for(const k of kind==="player"?["name","age","gender","bio"]:["name","age","gender","relationship","knownFor"]){
   const target="lf-"+kind+"-"+(k==="knownFor"?"known":k);
   on(target,()=>{if(draft?.profile_type!==kind)return;if(k==="relationship"){
       const ds=bridge.durations(val(target),draft.age||120);if(!ds.length)throw Error("No compatible acquaintance duration.");
       relationship(draft,val(target),ds.some(x=>x.id===draft.known_for?.id)?draft.known_for.id:ds[0].id);
       $("lf-character-known").replaceChildren(...ds.map(x=>new Option(x.label,x.id)));set("lf-character-known",draft.known_for.id);
     }else if(k==="knownFor")relationship(draft,draft.relationship.id,val(target));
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
 on("lf-story-remove",removeCurrentContact);$("lf-story-remove").prepend(icon("trash"));
  on("lf-header-avatar",()=>profileDialog(selectedCharacter(),true));$("lf-header-avatar").addEventListener("keydown",safe(e=>{if(e.key==="Enter"||e.key===" "){e.preventDefault();profileDialog(selectedCharacter(),true);}}));on("lf-story-profile-close",()=>close("lf-story-profile-dialog"));on("lf-story-load-close",()=>close("lf-story-load-dialog"));
 $("lf-composer").addEventListener("submit",safe(e=>{e.preventDefault();return performChat("send");}));
 on("lf-input",()=>{updateChatControls();resizeComposer();},"input");
 $("lf-input").addEventListener("keydown",safe(e=>{if(e.key==="Enter"&&!e.shiftKey&&!e.ctrlKey&&!e.altKey&&!e.metaKey&&!e.isComposing&&e.keyCode!==229&&device()==="desktop"){e.preventDefault();return performChat("send");}}));

 const resize=()=>{layout();updateChatControls();};g.addEventListener("resize",resize);g.visualViewport?.addEventListener("resize",resize);
 state.setListener(()=>{syncLogicStore();autosave();renderClock();if(!state.store||!state.store.getSnapshot().scene)$("lf-nav-resume").disabled=true;});
 // Key UI state is exposed only through diagnostics and the coordinator's accessor.
 modeSelect("single");pageTo("home");
 return Object.freeze({version:VERSION,getGameState:()=>liveState.store,getDiagnostic:diagnostic,getConversationReview:()=>review.results(),destroy(){if(unsubscribed)return;unsubscribed=true;releaseImageURL();logicPanel?.destroy();logicMonitor?.destroy();g.removeEventListener("resize",resize);g.visualViewport?.removeEventListener("resize",resize);state.reset();host.replaceChildren();}});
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

