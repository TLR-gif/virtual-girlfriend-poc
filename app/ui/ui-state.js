/* Integration boundary. Game State is the sole authority for the scene and clock. */
(function(g){
  "use strict";
  const START="2026-12-31T23:55";
  const copy=x=>JSON.parse(JSON.stringify(x));
  const valid=p=>!!p&&typeof p.id==="string"&&typeof p.name==="string"&&!!p.name.trim()&&
    Number.isInteger(p.age)&&p.age>=18&&p.age<=120&&["female","male"].includes(p.gender);
  function create(core,sceneController){
    if(!core?.createGame)throw Error("Game State is unavailable.");
    let store=null, unsubscribe=null, listener=()=>{};
    function notify(){listener(store);}
    return {
      get store(){return store;},
      setListener(fn){listener=fn;},
      newGame(player,mode){
        if(!valid(player))throw Error("Enter a name, gender and adult age (18–120).");
        const next=core.createGame({player:copy(player),mode,startAt:START,sceneController});
        unsubscribe?.();store=next;unsubscribe=store.subscribe(notify);notify();
        if(mode==="story"&&sceneController&&typeof setTimeout==="function")setTimeout(()=>{try{if(store===next&&!next.getPendingTurn()&&!next.getSnapshot().sceneRuntime?.world)next.sceneEvent({type:"world_ready"});}catch(err){console.warn("Deferred world generation; retry on encounter",err);}},0);
        return store;
      },
      restore(game){unsubscribe?.();store=game;unsubscribe=store.subscribe(notify);notify();return store;},
      get integrated(){return !!sceneController;},
      suspend(){if(sceneController&&store?.getSnapshot().scene?.status==="active")store.sceneEvent({type:"suspend"});},
      resume(){const scene=store?.getSnapshot().scene;if(sceneController&&scene?.status==="suspended")store.startScene({characterId:scene.participants[1],channel:scene.channel,situation:scene.situation,location:scene.location});},
      finish(){if(sceneController)store.sceneEvent({type:"finish"});},
      reset(){unsubscribe?.();unsubscribe=null;store=null;notify();},
      openScene(character,situation){
        if(!store)throw Error("Start a game first.");
        if(!valid(character))throw Error("Complete the character’s name, gender and adult age.");
        if(!situation?.description?.trim()||!["chat","inperson"].includes(situation.type))throw Error("Choose an initial situation.");
        const snap=store.getSnapshot();
        if(!Object.hasOwn(snap.characters,character.id))store.addCharacter(copy(character));
        store.startScene({characterId:character.id,channel:situation.type==="inperson"?"in_person":"chat",situation:situation.description,location:situation.location||"",context:situation.context?.location?situation.context:undefined,appearanceContext:situation.context?.category?situation.context:undefined,initial:{catalogId:situation.id??null,role:situation.role??null,relationshipRole:situation.relationship_role??null,selectionLog:situation.creation_log??[]}});
      },
      setWebcam(enabled){
        const scene=store?.getSnapshot().scene;
        if(!scene||scene.channel==="in_person")throw Error("Webcam is only available in remote chat.");
        const channel=enabled?"webcam":"chat";
        if(channel!==scene.channel)store.updateScene({channel},store.getSceneToken());
      },
      clock(){return store?.getClock()||{now:START,weekday:4,elapsedMinutes:0};}
    };
  }
  const api={create,valid,START};
  if(typeof module==="object"&&module.exports)module.exports=api;
  else g.VGUiState=api;
})(globalThis);


