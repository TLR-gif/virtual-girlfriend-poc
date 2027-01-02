(function(g){
"use strict";
const $=id=>document.getElementById(id);
const monitor=g.VGLiveLogicMonitor.create({source:"fixture"}),panel=g.VGLiveLogicMonitor.mountPanel(monitor);
let game,failed=false,busy=false;
const coordinator=g.VGChatCoordinator.create({engineApi:g.VGChatEngine,monitor,rng:()=>0.42,maxAttempts:2,generateText:async()=>{
 await new Promise(resolve=>setTimeout(resolve,300));
 if(failed)throw Error("Fixture provider offline");
 return JSON.stringify({character_response:"Hello! How has your day been?",rapport_events:[],affinity_events:[]});
}});
function createFixture(){
 game=g.VGGameState.createGame({player:{id:"fixture-player",name:"Alex",age:35,gender:"male"},mode:"quick",startAt:"2026-12-31T23:55"});
 monitor.attachStore(game);
 game.addCharacter({id:"fixture-character",name:"Jamie",age:30,gender:"female",relationship_id:"strangers",acquaintance_duration_id:"just_met",personality_traits:{sociability:4,trust:2},preferences:{interests:["music"]}});
 game.startScene({characterId:"fixture-character",channel:"chat",situation:"Two adults meet online."});
}
function controls(){
 const pending=!!game?.getPendingTurn();for(const id of ["send","fail"])$(id).disabled=busy||pending;for(const id of ["retry","discard"])$(id).disabled=busy||!pending;$("reset").disabled=busy;
}
function status(){const snap=monitor.snapshot();for(const mode of ["off","live","deferred"])$(mode).setAttribute("aria-pressed",String(mode===snap.mode));$("mode").textContent=snap.mode.toUpperCase()+" · "+snap.events.length+" captured";}
monitor.subscribe(status);
function setMode(mode){monitor.setMode(mode);if(mode==="live")panel.show();else panel.hide();status();}
for(const mode of ["off","deferred","live"])$(mode).addEventListener("click",()=>setMode(mode));
$("inspect").addEventListener("click",()=>{panel.show();status();});
async function run(action){
 if(busy)return;busy=true;controls();$("result").textContent="Running real local engine…";
 try{if(action==="discard"){coordinator.discard(game);$("result").textContent="Pending turn discarded.";}
 else{failed=action==="fail";const result=action==="retry"?await coordinator.retry(game):await coordinator.send(game,"Hello!");$("result").textContent="Committed turn "+result.committed.turnId+" · Game clock "+result.committed.clockNow;}}
 catch(e){$("result").textContent="Failed: "+e.message+" · pending: "+(game.getPendingTurn()?.status||"none");}
 finally{busy=false;controls();status();}
}
for(const action of ["send","fail","retry","discard"])$(action).addEventListener("click",()=>run(action));
$("reset").addEventListener("click",()=>{monitor.clear();createFixture();$("result").textContent="New isolated fixture.";controls();status();});
createFixture();controls();status();
})(globalThis);
