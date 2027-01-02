const {test}=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs");
const path=require("node:path");
const vm=require("node:vm");
const core=require("../core/game-state.js");
const dir=path.join(__dirname,"../ui");
const markup=fs.readFileSync(path.join(dir,"look-and-feel.v0.3.0.html"),"utf8");
const source=name=>fs.readFileSync(path.join(dir,name),"utf8");
async function environment(width,provider){
  const events=new Map();
  class El{
    constructor(tag="div"){this.tagName=tag.toUpperCase();this.children=[];this.parent=null;this.dataset={};this.style={setProperty(){}};this.classList={toggle(){}};this.attrs={};this.events={};this.value="";this.hidden=false;this.checked=false;this.disabled=false;this.open=false;this.textContent="";this.id="";}
    setAttribute(k,v){this.attrs[k]=String(v);}
    append(...nodes){for(const node of nodes){if(typeof node!=="object")continue;node.remove?.();node.parent=this;this.children.push(node);}}
    prepend(node){node.remove?.();node.parent=this;this.children.unshift(node);}
    before(node){if(this.parent){node.remove?.();node.parent=this.parent;this.parent.children.splice(this.parent.children.indexOf(this),0,node);}}
    remove(){if(this.parent){this.parent.children=this.parent.children.filter(x=>x!==this);this.parent=null;}}
    replaceChildren(...nodes){this.children.forEach(n=>n.parent=null);this.children=[];this.append(...nodes);}
    get firstChild(){return this.children[0];}
    set innerHTML(v){if(v.includes("<svg"))this.replaceChildren(new El("svg"));}
    getBoundingClientRect(){return {width,left:0};}
    addEventListener(type,fn){(this.events[type]??=[]).push(fn);}
    fire(type="click"){if(type==="click"&&this.disabled)return;for(const fn of this.events[type]||[])fn({target:this,preventDefault(){}});}
    showModal(){this.open=true;}
    close(){this.open=false;}
    matches(s){if(s.startsWith("."))return (this.className||"").split(" ").includes(s.slice(1));if(s.startsWith("#"))return this.id===s.slice(1);if(s==="[data-close]")return !!this.dataset.close;if(s==="input:checked")return this.tagName==="INPUT"&&this.checked;if(s==="input")return this.tagName==="INPUT";return false;}
    querySelectorAll(s){let out=[];for(const c of this.children){if(c.matches(s))out.push(c);out.push(...c.querySelectorAll(s));}return out;}
    querySelector(s){return this.querySelectorAll(s)[0]||null;}
  }
  const doc=new El("document"),host=new El("div");doc.append(host);
  // Parse enough of the actual fragment to verify bindings and hierarchy.
  const stack=[host],voids=new Set(["input","img","br","hr","meta","link","path","stop"]);
  for(const match of markup.matchAll(/<!--[^]*?-->|<\/?([\w-]+)([^>]*?)>/g)){
    if(!match[1])continue;
    const tag=match[1].toLowerCase();
    if(match[0].startsWith("</")){if(stack.at(-1)?.tagName===tag.toUpperCase())stack.pop();continue;}
    const node=new El(tag);
    for(const a of match[2].matchAll(/([\w-]+)(?:="([^"]*)"|='([^']*)')?/g)){
      const k=a[1],v=a[2]??a[3]??"";
      if(k==="id")node.id=v;else if(k==="class")node.className=v;else if(k==="value")node.value=v;else if(k==="hidden")node.hidden=true;else if(k==="disabled")node.disabled=true;else if(k==="data-close")node.dataset.close=v;
    }
    const parent=stack.at(-1);parent.append(node);
    if(tag==="option"&&parent.tagName==="SELECT"&&parent.children.length===1)parent.value=node.value;
    if(!voids.has(tag)&&!match[0].endsWith("/>"))stack.push(node);
  }
  const by=id=>{const el=host.querySelector("#"+id);assert.ok(el,"missing "+id);return el;};
  const err=[];
  const ctx={console:{error(...a){err.push(a.map(String).join(" "));}},document:{createElement:t=>new El(t),createTextNode:t=>{const n=new El("#text");n.textContent=t;return n;},body:doc,activeElement:null},navigator:{userAgent:width<600?"Android Mobile":"Desktop"},innerWidth:width,innerHeight:685,Option:function(label,val){const e=new El("option");e.textContent=label;e.value=val;return e;},addEventListener(t,fn){events.set(t,fn);},removeEventListener(){},setTimeout,clearTimeout,AbortController,structuredClone,URL,TextEncoder,TextDecoder,crypto:globalThis.crypto,fetch,confirm:()=>true,alert:()=>{},Blob};
  ctx.window=ctx;vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(path.join(__dirname,"../core/game-state.js"),"utf8"),ctx);
  for(const f of ["chat-engine.js","chat-coordinator.js"])vm.runInContext(fs.readFileSync(path.join(__dirname,"../chat",f),"utf8"),ctx,{filename:f});
  for(const f of ["natural-test-engine.v0.2.0.js","conversation-review.js"])vm.runInContext(fs.readFileSync(path.join(__dirname,"../qa",f),"utf8"),ctx,{filename:f});
  const moduleCache=new Map();
  function moduleAt(filename){
    if(!moduleCache.has(filename))moduleCache.set(filename,new vm.SourceTextModule(fs.readFileSync(filename,"utf8"),{context:ctx,identifier:filename}));
    return moduleCache.get(filename);
  }
  const main=moduleAt(path.join(__dirname,"../integration/character-appearance.v0.1.0.mjs"));
  await main.link((spec,ref)=>moduleAt(path.resolve(path.dirname(ref.identifier),spec)));
  await main.evaluate();
  ctx.__create=main.namespace.create;
  const data={catalog:require("../../tools/character-engine/catalogs.json"),scheduleRules:require("../../tools/character-engine/schedule-rules.json"),wardrobeData:require("../../tools/appearance-engine/wardrobe-data.json")};
  vm.runInContext("VGCharacterAppearance=__create("+JSON.stringify(data)+");VGChatEngine.configureCatalog(VGCharacterAppearance.catalog);",ctx);
  for(const f of ["ui-icons.js","ui-state.js","look-and-feel.v0.3.0.js"])vm.runInContext(source(f),ctx,{filename:f});
  vm.runInContext(fs.readFileSync(path.join(__dirname,"../dev/live-logic-monitor.js"),"utf8"),ctx);
  const scene=moduleAt(path.join(__dirname,"../scene/integration.mjs"));await scene.link((spec,ref)=>moduleAt(path.resolve(path.dirname(ref.identifier),spec)));await scene.evaluate();
  ctx.__scene=scene.namespace.createSceneIntegration;vm.runInContext("sceneController=__scene("+JSON.stringify(data)+");",ctx);
  const app=ctx.VGProductionUI.mount(host,{text:provider,sceneController:ctx.sceneController});
  const set=(id,v,evt="change")=>{by(id).value=v;by(id).fire(evt);};
  return {by,app,set,err,host};
}
const reply=()=>JSON.stringify({character_response:"Hello. It is nice to hear from you!",rapport_events:[],affinity_events:[]});
const wait=async(fn)=>{for(let i=0;i<100;i++){if(fn())return;await new Promise(r=>setTimeout(r,5));}throw Error("UI did not reach expected state");};
for(const width of [1396,384])test("UI wiring — "+width+"px mock viewport",async()=>{
  let requests=0;
  let release;
  const {by,app,set,err}=await environment(width,()=>{requests++;return new Promise(resolve=>{release=()=>resolve(reply());});});
  const click=id=>by(id).fire();
  assert.equal(by("vg-lf").dataset.device,width<600?"mobile":"desktop");
  click("lf-home-continue");assert.equal(by("vg-lf").dataset.page,"game");
  set("lf-single-gender","female");set("lf-single-type","chat");
  click("lf-situation-random");click("lf-custom-random-character");click("lf-custom-start");
  assert.equal(by("vg-lf").dataset.page,"conversation");
  assert.equal(app.getGameState().getSnapshot().scene.channel,"chat");
  assert.ok(by("lf-intro-dialog").open,err.join("\n"));click("lf-intro-begin");
  assert.ok(by("lf-send").disabled);
  set("lf-input","Hello!","input");assert.equal(by("lf-send").disabled,false);
  by("lf-composer").fire("submit");
  assert.ok(app.getGameState().getPendingTurn());
  assert.equal(by("lf-send").disabled,true);assert.equal(by("lf-webcam-toggle").disabled,true);
  assert.equal(by("lf-settings").disabled,true);
  await wait(()=>!!release);release();await wait(()=>!app.getGameState().getPendingTurn()&&!app.getDiagnostic().chatBusy);
  assert.equal(requests,1);assert.equal(app.getGameState().getClock().elapsedMinutes,0);
  const messages=by("lf-messages").children.filter(x=>x.tagName==="ARTICLE");
  assert.equal(messages.length,2);
  assert.match(messages[0].children[1].children[0].textContent,/You · 23:55/);
  assert.match(messages[1].children[1].children[0].textContent,/· 23:55/);
  assert.equal(messages[1].children[1].children[1].children.at(-1).textContent,"23:55");
  assert.ok(by("lf-messages").children.some(x=>x.className==="day"));
  assert.equal(by("lf-webcam-toggle").disabled,false);
  click("lf-webcam-toggle");assert.equal(app.getGameState().getSnapshot().scene.channel,"webcam",err.join("\n"));
  assert.equal(by("lf-camera").hidden,false);
  click("lf-webcam-toggle");assert.equal(app.getGameState().getSnapshot().scene.channel,"chat");
  click("lf-settings");click("lf-nav-home");assert.equal(by("lf-webcam-toggle").hidden,true);
  click("lf-home-continue");click("lf-mode-story");click("lf-story-new");click("lf-story-start");
  assert.equal(by("vg-lf").dataset.page,"story");
  click("lf-story-like");assert.equal(app.getGameState().getSnapshot().game.mode,"story");
  assert.equal(by("vg-lf").dataset.page,"story");
  assert.equal(app.getGameState().getSnapshot().scene,null);
  const contact=by("lf-story-discovery-contacts").children[0];
  assert.match(contact.children[1].children[0].textContent,/, \d+/);
  assert.equal(contact.children[1].children[1].textContent,"No messages yet");
  contact.fire();
  assert.equal(by("vg-lf").dataset.page,"conversation");
  if(width<600){click("lf-story-agenda-button");assert.ok(by("lf-story-mobile-contacts").children.length);click("lf-story-agenda-discover");}
  else click("lf-story-discover");
  assert.equal(by("vg-lf").dataset.page,"story");
  click("lf-settings");click("lf-nav-character");click("lf-character-new");
  set("lf-character-name","Sam","input");set("lf-character-age","35","input");set("lf-character-gender","male");
  set("lf-character-relationship","friends");set("lf-character-known","about_a_year");
  click("lf-random-appearance");click("lf-random-personality");click("lf-begin-character");
  assert.equal(by("vg-lf").dataset.page,"game");
  click("lf-mode-single");set("lf-single-type","inperson");click("lf-situation-random");click("lf-custom-start");
  const snap=app.getGameState().getSnapshot();assert.equal(snap.scene.channel,"in_person");
  assert.equal(snap.characters[snap.scene.participants[1]].relationship.id,"friends");
  assert.equal(snap.conversations[snap.scene.participants[1]].engineSession.profile.acquaintance_duration_id,"about_a_year");
  assert.equal(err.length,0,err.join("\n"));
});

test("UI offers retry and discard for a failed provider, then restores the composer",async()=>{
 const {by,app,set}=await environment(384,async()=>{throw Error("Offline");});
 const click=id=>by(id).fire();
 click("lf-home-continue");set("lf-single-gender","female");click("lf-custom-start");click("lf-intro-begin");
 set("lf-input","Hello there.","input");by("lf-composer").fire("submit");
 await wait(()=>!app.getDiagnostic().chatBusy);
 assert.equal(app.getGameState().getPendingTurn().status,"retryable");
 assert.ok(by("lf-chat-retry"));assert.ok(by("lf-chat-discard"));assert.equal(by("lf-settings").disabled,true);
 click("lf-chat-retry");await wait(()=>!app.getDiagnostic().chatBusy);
 assert.equal(app.getGameState().getClock().elapsedMinutes,0);
 click("lf-chat-discard");assert.equal(app.getGameState().getPendingTurn(),null);assert.equal(by("lf-input").value,"Hello there.");
 assert.equal(by("lf-send").disabled,false);assert.equal(by("lf-settings").disabled,false);
});
test("Missing text provider leaves interface navigable without fake chat",async()=>{
 const {by,app,set}=await environment(384);
 by("lf-home-continue").fire();set("lf-single-gender","female");by("lf-custom-start").fire();
 assert.equal(by("vg-lf").dataset.page,"conversation");
 assert.equal(by("lf-input").disabled,true);assert.equal(by("lf-status").hidden,false);
 assert.equal(app.getDiagnostic().chat,"provider unavailable");
});

test("Test mode uses isolated state and fixtures and restores live state",async()=>{
 const {by,app,set,err}=await environment(1396,()=>JSON.stringify({reply:"I will sit.",actions:[{type:"visual",actor:"character",field:"posture",value:"seated"}]}));
 const click=id=>by(id).fire();
 click("lf-home-continue");set("lf-single-gender","female");set("lf-single-type","chat");click("lf-custom-start");click("lf-intro-begin");
 const live=app.getGameState().serialize();
 click("lf-dev-button");click("lf-dev-tester");assert.equal(by("lf-settings-dialog").open,true);
 click("lf-tester-toggle");assert.equal(app.getDiagnostic().testMode,true);
 set("lf-device","mobile");assert.equal(by("vg-lf").dataset.device,"mobile");
 set("lf-mode","video");assert.equal(by("vg-lf").dataset.mode,"video");
 click("lf-example");const messages=by("lf-messages").children.filter(x=>x.tagName==="ARTICLE");
 assert.ok(messages.some(x=>x.className==="message character action"));
 set("lf-input","Please sit down","input");by("lf-composer").fire("submit");
 await wait(()=>!app.getDiagnostic().chatBusy);
 const qa=app.getDiagnostic().game;assert.equal(qa.visualState[qa.scene.participants[1]].posture,"seated");
 assert.equal(app.getDiagnostic().game.clock.elapsedMinutes,2);
 assert.equal(app.getGameState().serialize(),live);
 click("lf-dev-button");click("lf-test-toggle");
 assert.equal(app.getDiagnostic().testMode,false);assert.equal(app.getGameState().serialize(),live);
 assert.equal(by("vg-lf").dataset.device,"desktop");assert.equal(by("vg-lf").dataset.mode,"chat");
 assert.equal(err.length,0,err.join("\n"));
});
test("Explicit visible actions use the approved action-bubble class; raw transcript unchanged",async()=>{
 const {by,app,set}=await environment(1396,()=>JSON.stringify({character_response:"[Waves] Hello!",rapport_events:[],affinity_events:[]}));
 const click=id=>by(id).fire();
 click("lf-home-continue");set("lf-single-gender","female");set("lf-single-type","chat");click("lf-custom-start");click("lf-intro-begin");click("lf-webcam-toggle");
 set("lf-input","Hello","input");by("lf-composer").fire("submit");
 await wait(()=>!app.getDiagnostic().chatBusy);
 const msg=by("lf-messages").children.filter(x=>x.tagName==="ARTICLE");
 assert.ok(msg.some(x=>x.className==="message character action"));
 assert.ok(msg.some(x=>x.className==="message character dialogue"));
 const snap=app.getGameState().getSnapshot(),conversation=snap.conversations[snap.scene.participants[1]];
 assert.equal(conversation.transcript[0].characterResponse,"[Waves] Hello!");
});
test("Developer recording and monitor are opt-in; reviews only run on demand",async()=>{
 let calls=0;
 const provider=({instruction})=>{
   calls++;
   if(instruction.startsWith("VG independent pre-reply"))return JSON.stringify({summary:"Expected a greeting.",checks:[{ref:"context",rating:"not_applicable",evidence:"Hello",comment:"A greeting is plausible."}]});
   if(instruction.startsWith("VG independent"))throw Error("Evaluator offline");
   return reply();
 };
 const {by,app,set,err}=await environment(384,provider);
 const click=id=>by(id).fire();
 click("lf-home-continue");set("lf-single-gender","female");click("lf-custom-start");click("lf-intro-begin");
 const send=async text=>{set("lf-input",text,"input");by("lf-composer").fire("submit");await wait(()=>!app.getDiagnostic().chatBusy);};
 await send("Hello");assert.equal(calls,1);assert.equal(app.getConversationReview().records.length,0);
 click("lf-dev-button");click("lf-review-capture");await wait(()=>app.getDiagnostic().conversationReview.mode==="record");
 await send("Hello again");assert.equal(calls,2);assert.equal(app.getConversationReview().records.length,1);
 assert.ok(app.getConversationReview().records[0].trace?.length||app.getConversationReview().records[0].traces?.length||app.getConversationReview().records[0].steps?.length);
 click("lf-dev-button");click("lf-review-capture");click("lf-review-open");assert.equal(by("lf-review-dialog").open,true);
 const game=app.getGameState().serialize();
 click("lf-review-all");await wait(()=>!app.getDiagnostic().conversationReview.running);
 assert.equal(calls,6);
 const r=app.getConversationReview().records[0];assert.equal(r.reviews.interpretation.status,"complete");assert.equal(r.reviews.connection.status,"failed");assert.ok(r.localChecks.every(x=>x.ok),JSON.stringify(r.localChecks));
 assert.equal(app.getGameState().serialize(),game);assert.equal(err.length,0,err.join("\n"));
});

test("Custom Quick uses the context classifier, keeps the relationship, and saves actual wardrobe",async()=>{
 let calls=0;
 const {by,app,set,err}=await environment(384,({instruction})=>{
   calls++;assert.match(instruction,/Classify the character.s CURRENT actual environment/);
   assert.match(instruction,/snowy mountain/);
   return JSON.stringify({category:"winter",environment:"outdoor",temperature:"cold",protection:"snow",channel:"in_person"});
 });
 const click=id=>by(id).fire();
 click("lf-home-continue");set("lf-single-gender","female");set("lf-single-type","inperson");
 click("lf-custom-random-character");click("lf-situation-custom");
 set("lf-custom-description","Two adults meet on a snowy mountain.","input");
 click("lf-custom-start");await wait(()=>by("vg-lf").dataset.page==="conversation");
 const s=app.getGameState().getSnapshot(),actor=s.scene.participants[1];
 assert.equal(calls,1);assert.equal(s.wardrobe[actor].schema,"vg-wardrobe-1");
 assert.equal(s.sceneRuntime.appearance[actor].current.context.category,"winter");
 assert.ok(s.characters[actor].schedule);
 assert.equal(s.sceneRuntime.world,null);
 assert.deepEqual(err,[]);
});
