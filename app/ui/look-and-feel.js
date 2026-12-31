/* Production UI bridge 0.1.0. No tester AI, storage or invented dialogue. */
(function(g){
"use strict";
const VERSION="VG-UI-INTEGRATION-0.1.0";
function mount(host,providers){
 const $=id=>{const el=host.querySelector("#"+id);if(!el)throw Error("Missing UI element: "+id);return el;};
 const app=$("vg-lf"), E=(tag,cls,txt)=>{const el=document.createElement(tag);if(cls)el.className=cls;if(txt!==undefined)el.textContent=txt;return el;};
 const icon=g.VGUiIcon, {STUDIO_CATALOG,FACIAL_FIELDS,BODY_FIELDS,PHYSICAL_FIELDS,PREF_GROUPS,OUTFITS,POSES}=g.VGUiCatalog;
 const state=g.VGUiState.create(g.VGGameState),valid=g.VGUiState.valid;
 const copy=x=>JSON.parse(JSON.stringify(x)), pick=a=>a[Math.floor(Math.random()*a.length)], id=p=>p+"-"+(g.crypto?.randomUUID?.()||Date.now()+"-"+Math.random().toString(36).slice(2));
 const show=(id,v)=>$(id).hidden=!v, note=(id,t)=>$(id).textContent=t, val=id=>$(id).value, set=(id,v)=>$(id).value=v??"";
 const initial=p=>p?.name?.trim()?.[0]?.toUpperCase()||"?";
 const pending=(id,reason)=>{$(id).disabled=true;$(id).title=reason;};
 const btn=(label,fn,cls="shell-btn")=>{const b=E("button",cls,label);b.type="button";b.addEventListener("click",safe(fn));return b;};
 const safe=fn=>e=>{try{fn(e);}catch(err){report(err);}};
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
 let page="home",gameMode="single",chosen=null,draft=null,situation=null,situationMode="random",loadContext=null,storyQueue=[],storyCurrent=null,storyContacts=[],viewportBaseline=0,unsubscribed=false;
 const situations=[
  {id:"preview-chat-day",label:"Catching up after a long day",type:"chat",description:"Two adults are chatting remotely after a long day.",location:"Remote"},
  {id:"preview-chat-plans",label:"Making weekend plans",type:"chat",description:"Two adults exchange messages about their weekend plans.",location:"Remote"},
  {id:"preview-person-cafe",label:"Meeting at a quiet café",type:"inperson",description:"Two adults meet in a quiet café and start a conversation.",location:"Café"},
  {id:"preview-person-park",label:"A chance meeting in the park",type:"inperson",description:"Two adults meet on a path in a city park and stop to talk.",location:"Park"}
 ];
 function selectedCharacter(){
   const snap=state.store?.getSnapshot();return snap?.characters[snap.scene?.participants[1]]||null;
 }
 function device(){const ua=navigator.userAgent||"";return /Android|iPhone|iPad|iPod|Mobile/i.test(ua)||(/Macintosh/i.test(ua)&&navigator.maxTouchPoints>1)||window.innerWidth<=600?"mobile":"desktop";}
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
   app.dataset.device=d;app.dataset.mode=m;app.dataset.story=String(page==="story"||active&&story);app.dataset.encounter="false";
   $("lf-header-avatar").setAttribute("role",active?"button":"img");$("lf-header-avatar").setAttribute("tabindex",active?"0":"-1");$("lf-header-avatar").setAttribute("aria-hidden",String(!active));$("lf-header-avatar").setAttribute("aria-label","Open character profile");
   show("lf-camera",active&&m!=="chat");show("lf-story-chat-rail",active&&story&&d==="desktop");
   show("lf-story-agenda-button",(page==="story"||active&&story)&&d==="mobile");show("lf-story-header-space",active&&story&&d==="desktop");
   show("lf-story-finish-bar",false);show("lf-story-appointment",false);
   if(host.querySelector("#lf-webcam-toggle"))show("lf-webcam-toggle",active&&m!=="inperson");
   $("lf-camera").setAttribute("aria-label",m==="inperson"?"Your point of view":"Character webcam");
   viewport();renderClock();
 }
 function renderHome(){
   note("lf-home-name",player.name);note("lf-home-bio",player.bio||"");note("lf-home-continue","Continue as "+player.name);
   note("lf-home-initial",initial(player));show("lf-home-photo",false);show("lf-home-initial",true);
 }
 function pageTo(next){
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
   $("lf-shell").scrollTop=0;close("lf-menu-dialog");layout();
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
 function randomProfile(gender,min,max){
   if(!["female","male"].includes(gender))throw Error("Choose a character gender.");
   const p={...blank("character"),name:pick(gender==="female"?["Laura","Maya","Sofia","Nora","Elena"]:["Daniel","Leo","Marco","Alex","Hugo"]),gender,age:min+Math.floor(Math.random()*(max-min+1)),relationship:"Acquaintances",knownFor:"Not established",creation_origin:"ui_preview"};
   randomAppearance(p);randomPersonality(p);return p;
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
   if(!valid(player)){openEditor("player",player);throw Error("Complete the player before starting.");}
   if(!chosen){const {min,max}=range("lf-age-min","lf-age-max");choose(randomProfile(val("lf-single-gender"),min,max));}
   if(!valid(chosen)){openEditor("character",chosen);throw Error("Complete the character before starting.");}
   const s=getSituation();
   state.newGame(player,"quick");storyContacts=[];storyQueue=[];storyCurrent=null;
   state.openScene(chosen,s);pageTo("conversation");intro(chosen,s);
 }
 function intro(p,s){
   note("lf-intro-interaction",s.type==="inperson"?"In Person":"Chat");note("lf-intro-situation-title",s.label);
   note("lf-intro-situation-text",s.description);note("lf-intro-avatar",initial(p));note("lf-intro-character-name",p.name);
   note("lf-intro-relationship",p.relationship||"Not established");note("lf-intro-known-for",p.knownFor||"Not established");
   note("lf-intro-known","Provisional profile. Full knowledge rules are not connected.");dialog("lf-intro-dialog");
 }
 function renderConversation(){
   const p=selectedCharacter();if(!p)return;
   note("lf-header-avatar",initial(p));note("lf-contact-name",p.name);
   const ch=state.store.getSnapshot().scene.channel;
   note("lf-contact-state",ch==="in_person"?"In Person":ch==="webcam"?"Webcam preview":"Text chat");
   note("lf-messages","");const msg=E("div","day","Conversation ready · Chat engine not connected yet");$("lf-messages").append(msg);
   note("lf-status","Text and image providers validated in the previous step; gameplay integration pending.");show("lf-status",true);
   const frame=$("lf-camera-frame"),placeholder=E("div","image-placeholder");placeholder.append(icon("image"),document.createTextNode("Image engine pending"));frame.replaceChildren(placeholder);
   show("lf-camera-time",false);$("lf-camera-actions").replaceChildren();
   for(const [name,label] of [["refresh","Regenerate image"],["edit","Correct image"]]){const b=btn("",()=>{},"");b.title=label;b.setAttribute("aria-label",label);b.append(icon(name));b.disabled=true;$("lf-camera-actions").append(b);}
   if(ch!=="in_person"){
     let b=host.querySelector("#lf-webcam-toggle");if(!b){b=btn("",()=>{const enabled=state.store.getSnapshot().scene.channel!=="webcam";state.setWebcam(enabled);renderConversation();layout();},"menu-icon");b.id="lf-webcam-toggle";$("lf-settings").before(b);}
     b.replaceChildren(icon("video"));b.title=ch==="webcam"?"Close webcam preview":"Open webcam preview";b.setAttribute("aria-label",b.title);b.setAttribute("aria-pressed",String(ch==="webcam"));b.hidden=false;
   }else if(host.querySelector("#lf-webcam-toggle"))show("lf-webcam-toggle",false);
   renderContacts();layout();
 }
 // Profile drafts exist only in the current tab. Once a scene starts, its profile is immutable in Game State.
 function openEditor(kind,p){
   draft=copy(p||blank(kind));draft.profile_type=kind;
   // Do not silently overwrite a running game's profile snapshot when editing.
   const active=state.store?.getSnapshot();
   if(active&&(kind==="player"?active.player.id===draft.id:Object.hasOwn(active.characters,draft.id)))draft.id=id(kind);
   pageTo(kind);
   const isP=kind==="player";
   note(isP?"lf-player-feedback":"lf-character-feedback","Draft in this tab only. Use the profile button below to apply changes.");
   for(const k of isP?["name","age","gender","bio"]:["name","age","gender","relationship","knownFor"]){
     const key=k==="knownFor"?"known":k;set("lf-"+kind+"-"+key,draft[k]);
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
   note("lf-profile-avatar","Avatar not selected");note("lf-studio-missing","Only basic identity is required for this integration preview.");
   for(const k of ["name","age","relationship","known","seed"]){const r=$("lf-basic-"+k+"-reveal");r.checked=true;r.disabled=false;const key=k==="seed"?"lf-permanent-seed":"lf-character-"+k;show(key,true);show("lf-basic-"+k+"-cover",false);}
 }
 function useDraft(){
   if(!draft||!valid(draft))throw Error("Enter name, gender and age (18–120).");
   if(draft.permanent_seed!==null&&(!Number.isInteger(draft.permanent_seed)||draft.permanent_seed<1||draft.permanent_seed>999999999))throw Error("Enter a valid seed or clear it.");
   addProfile(draft);
   if(draft.profile_type==="player"){player=draft;state.reset();storyContacts=[];storyQueue=[];storyCurrent=null;chosen=null;}
   else choose(draft);
   draft=null;show("lf-studio",false);show("lf-character-editor",false);pageTo("game");
 }
 function openLoad(kind,origin){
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
   const {min,max}=range("lf-story-min","lf-story-max"),gender=val("lf-story-gender");
   const eligible=p=>valid(p)&&p.age>=min&&p.age<=max&&(gender==="both"||p.gender===gender);
   const imported=val("lf-story-import")==="include"?Array.from($("lf-story-import-list").querySelectorAll("input:checked")).map(x=>characters.find(p=>p.id===x.value)).filter(eligible):[];
   const sample=Array.from({length:5},()=>randomProfile(gender==="both"?pick(["male","female"]):gender,min,max));
   state.newGame(player,"story");storyQueue=[...imported,...sample];storyContacts=[];storyCurrent=storyQueue.shift()||null;pageTo("story");
 }
 function storyCard(p){
   const card=E("div","story-profile"),photo=E("div","story-profile-photo",initial(p)),content=E("div","story-profile-content");
   content.append(E("h2","",p.name+", "+p.age),E("p","","Provisional profile · No AI-generated biography."),E("p","",p.gender==="female"?"Female":"Male"));card.append(photo,content);return card;
 }
 function renderDiscovery(){
   const box=$("lf-story-card");box.replaceChildren();
   if(storyCurrent)box.append(storyCard(storyCurrent));else box.append(E("div","story-card-empty","No more preview profiles. Open your contacts or start a new story."));
   show("lf-story-vote-row",!!storyCurrent);note("lf-story-discover-note","Provisional discovery pool · Production ranking and memory pending.");renderContacts();
 }
 function openContact(p){
   state.openScene(p,{type:"chat",description:"Two adults matched through the dating app and are chatting remotely.",location:"Remote"});close("lf-story-agenda-dialog");pageTo("conversation");
 }
 function vote(like){
   if(!storyCurrent)return;const p=storyCurrent;storyCurrent=storyQueue.shift()||null;
   if(like){if(!storyContacts.some(x=>x.id===p.id))storyContacts.push(p);addProfile(p);openContact(p);}else renderDiscovery();
 }
 function renderContacts(){
   for(const k of ["lf-story-discovery-contacts","lf-story-chat-contacts","lf-story-mobile-contacts"]){
     const box=host.querySelector("#"+k);if(!box)continue;box.replaceChildren();
     for(const p of storyContacts){const b=btn("",()=>openContact(p),"story-contact");b.setAttribute("aria-pressed",String(selectedCharacter()?.id===p.id));const c=E("span","story-contact-info");c.append(E("b","",p.name),E("small","","Chat pending"));b.append(E("span","mini-avatar",initial(p)),c);box.append(b);}
     if(!storyContacts.length)box.append(E("p","integration-note","No contacts yet."));
   }
 }
 function profileDialog(p){if(!p)return;$("lf-story-profile-body").replaceChildren(storyCard(p));show("lf-story-remove",false);dialog("lf-story-profile-dialog");}
 function diagnostic(){
   return {version:VERSION,gameStateVersion:g.VGGameState.VERSION||g.VGGameState.version||"0.1.0",providersAvailable:{text:typeof providers?.text==="function",image:typeof providers?.image==="function"},page,viewport:[innerWidth,innerHeight],game:state.store?.getSnapshot()||null,storage:"memory-only",chat:"pending",images:"pending"};
 }
 function diagnosticRender(){note("lf-dev-output",JSON.stringify(diagnostic(),null,2));}
 function exportState(){
   if(!state.store){note("lf-dev-feedback","Start a game first.");return;}
   const url=URL.createObjectURL(new Blob([state.store.serialize()],{type:"application/json"})),a=E("a");a.href=url;a.download="VG-game-state-preview.json";document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),2000);
 }
 // All event bindings are scoped to this interface. Nothing is imported from tester storage.
 for(const [target,name] of [["lf-dev-button","dev"],["lf-settings","menu"],["lf-send","send"],["lf-pov-eyes","eyes"],["lf-zoom-pov-eyes","eyes"],["lf-story-agenda-button","contacts"],["lf-story-like","thumbup"],["lf-story-dislike","thumbdown"]])$(target).append(icon(name));
 for(const b of app.querySelectorAll("[data-close]"))b.addEventListener("click",()=>close(b.dataset.close));
 on("lf-settings",()=>dialog("lf-menu-dialog"));on("lf-dev-button",()=>{diagnosticRender();dialog("lf-dev-dialog");});
 on("lf-dev-tester",()=>{diagnosticRender();show("lf-dev-output",true);note("lf-dev-feedback","No AI requests or database writes are made by this UI.");});
 on("lf-dev-expand",()=>{const open=$("lf-dev-output").hidden;diagnosticRender();show("lf-dev-output",open);$("lf-dev-expand").setAttribute("aria-expanded",String(open));note("lf-dev-indicator",open?"−":"+");});
 on("lf-export-txt",exportState);
 for(const k of ["lf-export-chat","lf-export-picture","lf-nav-settings","lf-generate-profile-pictures","lf-random-avatar","lf-story-load","lf-story-retry","lf-story-remove","lf-story-finish-encounter","lf-story-appointment","lf-prepare-correction","lf-apply-correction"])pending(k,"Not connected in this integration stage.");
 on("lf-home-continue",()=>pageTo("game"));on("lf-nav-home",()=>pageTo("home"));on("lf-nav-game",()=>pageTo("game"));on("lf-nav-resume",()=>pageTo("conversation"));
 on("lf-home-new",()=>openEditor("player",null));on("lf-nav-player",()=>openEditor("player",player));on("lf-home-load",()=>openLoad("player","home"));on("lf-player-load",()=>openLoad("player","player"));
 on("lf-nav-character",()=>{pageTo("character");if(chosen)openEditor("character",chosen);else{show("lf-character-editor",false);show("lf-studio",false);}});
 on("lf-character-new",()=>openEditor("character",null));on("lf-character-load",()=>openLoad("character","character"));on("lf-custom-load-character",()=>openLoad("character","game"));
 on("lf-load-confirm",()=>{if(!loadContext?.selected)return;const {kind,origin,selected:p}=loadContext;close("lf-load-dialog");if(kind==="player"){player=p;state.reset();chosen=null;storyContacts=[];storyCurrent=null;storyQueue=[];origin==="player"?openEditor("player",p):pageTo("home");}else{choose(p);origin==="character"?openEditor("character",p):pageTo("game");}});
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
   on(target,()=>{if(draft?.profile_type!==kind)return;draft[k]=k==="age"?(val(target)===""?null:Number(val(target))):val(target);if(k==="gender")renderStudio();},k==="gender"?"change":"input");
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
 $("lf-composer").addEventListener("submit",e=>e.preventDefault());
 const resize=()=>{layout();};g.addEventListener("resize",resize);g.visualViewport?.addEventListener("resize",resize);
 state.setListener(()=>{renderClock();if(!state.store||!state.store.getSnapshot().scene)$("lf-nav-resume").disabled=true;});
 // Key UI state is exposed only through diagnostics and the coordinator's accessor.
 modeSelect("single");pageTo("home");
 const oldPage=pageTo; // webcam is visible solely inside an active conversation
 // CSS enforces hidden layout on navigation.
 return Object.freeze({version:VERSION,getGameState:()=>state.store,getDiagnostic:diagnostic,destroy(){if(unsubscribed)return;unsubscribed=true;g.removeEventListener("resize",resize);g.visualViewport?.removeEventListener("resize",resize);state.reset();host.replaceChildren();}});
}
g.VGProductionUI={mount};
})(globalThis);
