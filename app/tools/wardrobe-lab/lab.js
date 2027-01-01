(async function(){
"use strict";
const $=id=>document.getElementById(id), el=(tag,txt,cls)=>{const e=document.createElement(tag);if(txt!=null)e.textContent=txt;if(cls)e.className=cls;return e;};
const status=(msg,err=false)=>{$("status").textContent=msg;$("status").classList.toggle("error",err);};
try{
 const response=await fetch("../../data/wardrobe-catalog.json");if(!response.ok)throw Error("Catalog HTTP "+response.status);const catalog=await response.json(),engine=VGWardrobe.create(catalog);
 const actors=[{id:"player",name:"Player",gender:"male",age:35},{id:"character",name:"Character",gender:"female",age:30}];let game,unsub,serial=0;const isolated={};
 const choices=["casual","formal","sport","home","beach","cold"];
 const select=(values,selected)=>{const s=el("select");for(const v of values){const o=el("option",typeof v==="string"?v:v.label);o.value=typeof v==="string"?v:v.value;s.append(o);}s.value=selected??s.options[0]?.value;return s;};
 const btn=(name,fn)=>{const b=el("button",name);b.type="button";b.onclick=()=>attempt(fn);return b;};
 function attempt(fn){try{fn();status("Ready · revision "+game.getSnapshot().revision);}catch(e){status((e.code?e.code+": ":"")+e.message,true);}}
 function makeGame(){const g=VGGameState.createGame({player:actors[0],mode:"quick",startAt:"2026-12-31T23:55"});g.addCharacter(actors[1]);g.startScene({characterId:"character",channel:"in_person",situation:"Meeting",location:"Cafe"});return g;}
 function reset(){unsub?.();game=makeGame();serial=0;Object.keys(isolated).forEach(k=>delete isolated[k]);for(const a of actors)engine.commitInitial(game,a.id,game.getSceneToken(),engine.generate({situation:a.id==="player"?"casual":"formal",style:a.id==="character"?"dress":"classic",rng:()=>0}));unsub=game.subscribe(render);render();}
 function change(id,actions){engine.commitChanges(game,id,game.getSceneToken(),actions);}
 function replaceOutfit(id,situation,style){const previous=engine.read(game.getSnapshot().wardrobe[id]);const actions=previous.items.filter(i=>i.status==="worn").map(i=>({action:"remove",id:i.id,placement:"wardrobe"}));actions.push(...engine.generate({situation,style}).map(item=>({action:"add",item:{...item,id:"lab-"+(++serial)}})));change(id,actions);}
 function render(){const snap=game.getSnapshot();$("actors").replaceChildren();for(const a of actors){
  const state=engine.read(snap.wardrobe[a.id]),card=el("article",null,"actor-card"),head=el("div",null,"actor-header"),title=el("h2",a.name),gender=select(["male","female"],a.gender);gender.setAttribute("aria-label",a.name+" mannequin");gender.onchange=()=>{a.gender=gender.value;render();};head.append(title,gender);card.append(head);
  const top=el("div",null,"toolbar"),situation=select(choices),style=select(["random","classic","dress"]);situation.setAttribute("aria-label","Situation");style.setAttribute("aria-label","Style");top.append(situation,style,btn("Generate",()=>replaceOutfit(a.id,situation.value,style.value)));card.append(top);
  const grid=el("div",null,"actor-content"),doll=el("div"),list=el("div");const selected=state.items.find(i=>i.id===isolated[a.id]);const visual=selected?{...state,items:[{...selected,status:"worn"}]}:state;VGPaperDoll.render(doll,visual,catalog,{gender:a.gender,baseUrl:"../../modules/paper-doll/",label:a.name+" wardrobe"});if(selected){doll.append(el("p","Isolated preview: "+selected.description+" (actual state unchanged)","warn"),btn("Show all layers",()=>{delete isolated[a.id];render();}));}grid.append(doll,list);
  const add=el("div",null,"toolbar"),type=select(catalog.assets.map(x=>({value:x.id,label:x.label_es})));type.setAttribute("aria-label","Garment type");add.append(type,btn("Add",()=>change(a.id,[{action:"add",item:{id:"lab-"+(++serial),type:type.value}}])));list.append(add);
  for(const i of state.items){const row=el("div",null,"item");row.append(el("strong",i.description),el("small",i.status+" · "+i.condition+" · "+i.configuration+" · "+i.placement),btn("Inspect layer",()=>{isolated[a.id]=i.id;render();}));if(i.status!=="destroyed"){const bar=el("div",null,"toolbar"),config=select(VGWardrobe.configs,i.configuration),condition=select(VGWardrobe.conditions.filter(v=>v!=="destroyed"),i.condition);config.setAttribute("aria-label",i.id+" configuration");condition.setAttribute("aria-label",i.id+" condition");config.onchange=()=>attempt(()=>change(a.id,[{action:"configure",id:i.id,configuration:config.value}]));condition.onchange=()=>attempt(()=>change(a.id,[{action:"condition",id:i.id,condition:condition.value}]));bar.append(btn(i.status==="worn"?"Remove":"Wear",()=>change(a.id,[{action:i.status==="worn"?"remove":"wear",id:i.id,placement:"wardrobe"}])),config,condition,btn("Destroy",()=>change(a.id,[{action:"destroy",id:i.id}])));row.append(bar);}list.append(row);}
  card.append(grid);
  for(const warning of engine.issues(state,{location:snap.scene.location}))card.append(el("p",warning.message,"warn"));
  const history=el("details",null,"history");history.append(el("summary","History ("+state.history.length+")"));for(const h of state.history.slice().reverse())history.append(el("p",h.revision+" · "+h.action+" · "+h.detail));card.append(history);$("actors").append(card);
 }$("snapshot").textContent=JSON.stringify(snap,null,2);}
 $("reset").onclick=()=>attempt(reset);$("apply").onclick=()=>attempt(()=>change($("actor").value,JSON.parse($("changes").value)));
 $("export").onclick=()=>{const blob=new Blob([JSON.stringify({version:VGWardrobe.VERSION,snapshot:game.getSnapshot(),checks:$("report").textContent},null,2)],{type:"application/json"}),url=URL.createObjectURL(blob),a=el("a");a.href=url;a.download="wardrobe-lab-report.json";a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);};
 $("selftest").onclick=()=>attempt(()=>{const g=makeGame(),results=[];function check(name,fn){try{if(!fn())throw Error("Assertion false");results.push("PASS "+name);}catch(e){results.push("FAIL "+name+": "+e.message);}}
  const original=engine.generate({rng:()=>0});engine.commitInitial(g,"player",g.getSceneToken(),original);engine.commitInitial(g,"character",g.getSceneToken(),original);
  check("Actor isolation",()=>{const before=JSON.stringify(g.getSnapshot().wardrobe.character);engine.commitChanges(g,"player",g.getSceneToken(),[{action:"remove",id:"item-1",placement:"chair"}]);return before===JSON.stringify(g.getSnapshot().wardrobe.character);});
  check("Removed garment absent from layers",()=>!VGPaperDoll.layers(engine.read(g.getSnapshot().wardrobe.player),catalog).garments.some(i=>i.id==="item-1"));
  check("Save/restore continuity",()=>JSON.stringify(VGGameState.restoreGame(g.serialize()).getSnapshot())===g.serialize());
  check("Rejected batch leaves snapshot unchanged",()=>{const before=g.serialize();try{engine.commitChanges(g,"player",g.getSceneToken(),[{action:"add",item:{id:"duplicate-shoe",type:"boots"}}]);return false;}catch(e){return g.serialize()===before;}});
  $("report").textContent=results.join("\n");});
 reset();status("Ready · isolated demo game. No live data or AI.");
}catch(e){status("Cannot start lab: "+e.message,true);}
})();
