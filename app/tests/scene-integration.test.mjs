import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createSceneIntegration} from '../scene/integration.mjs';
import core from '../core/game-state.js';
const read=p=>JSON.parse(readFileSync(new URL('../../tools/'+p,import.meta.url)));
const controller=createSceneIntegration({scheduleRules:read('character-engine/schedule-rules.json'),catalog:read('character-engine/catalogs.json'),wardrobeData:read('appearance-engine/wardrobe-data.json')});
const player={id:'p',name:'Alex',age:35,gender:'male'},contact={id:'a',name:'Jamie',age:32,gender:'female',preferences:{interests:[]}};
const make=(mode='story')=>{const s=core.createGame({player,mode,startAt:'2026-12-31T23:55',gameId:'test-game',sceneController:controller});s.addCharacter(contact);return s;};
const openChat=s=>s.startScene({characterId:'a',situation:'Remote conversation'});
test('suspend/resume and webcam use the same scene; restore integration state',()=>{
 const s=make();openChat(s);const first=s.getSnapshot().scene;
 s.updateScene({channel:'webcam'},s.getSceneToken());assert.equal(s.getSnapshot().scene.id,first.id);
 s.sceneEvent({type:'suspend'});assert.equal(s.getSnapshot().scene.status,'suspended');
 const restore=core.restoreGame(s.serialize(),{sceneController:controller});
 openChat(restore);assert.equal(restore.getSnapshot().scene.id,first.id);
 assert.deepEqual(restore.getSnapshot().wardrobe.a,s.getSnapshot().wardrobe.a);
});
test('D19 actual mapped room transition; D21 wardrobe not rerolled; D20 same encounter',()=>{
 const s=make('story');s.startScene({characterId:'a',channel:'in_person',situation:'Meeting at cafe',location:'Café'});
 const first=s.getSnapshot(),place=first.sceneRuntime.world.cities[0].places.find(p=>p.id===first.scene.context.location.placeId),rooms=place.map.floors[0].rooms;
 const transition=(room)=>s.startTravel({actors:['p','a'],destination:{...first.scene.context.location,roomId:room.id},mode:'ellipsis',context:{activityId:'meeting',label:'Meeting'}});
 transition(rooms[0]);const a=s.getSnapshot();transition(rooms[1]);const b=s.getSnapshot();
 assert.notEqual(a.scene.id,b.scene.id);assert.equal(a.scene.encounterId,b.scene.encounterId);
 assert.deepEqual(a.wardrobe.a,b.wardrobe.a);assert(b.sceneRuntime.appearance.a.revision>a.sceneRuntime.appearance.a.revision);
 const before=s.serialize();assert.throws(()=>transition({id:'invalid-room'}),/room/i);assert.equal(s.serialize(),before);
 s.sceneEvent({type:'finish'});assert.equal(s.getSnapshot().scene,null);
});
test('intervening routine changes across a day replace a remote scene; no AI',()=>{
 const s=make();openChat(s);const first=s.getSnapshot().scene.id;s.sceneEvent({type:'suspend'});s.advanceClock(1440);openChat(s);
 assert.notEqual(s.getSnapshot().scene.id,first);
 assert(s.getSnapshot().sceneRuntime.engine.log.at(-1).intermediate.length>1);
});
test('quick cannot switch to another character; failed transition atomic',()=>{
 const s=make('quick');openChat(s);s.addCharacter({...contact,id:'b'});const before=s.serialize();
 assert.throws(()=>s.startScene({characterId:'b',situation:'Another conversation'}),/Quick/);assert.equal(s.serialize(),before);
});
import chatEngine from '../chat/chat-engine.js';
import chatCoordinator from '../chat/chat-coordinator.js';
test('real chat coordinator commits encounter ID on successive scenes and excludes earlier remote history',async()=>{
 const s=core.createGame({player,mode:'story',startAt:'2026-12-31T23:55',gameId:'test-game',sceneController:controller});
 s.addCharacter({...contact,relationship_id:'strangers',acquaintance_duration_id:'just_met'});
 const c=chatCoordinator.create({engineApi:chatEngine,rng:()=>0.42,generateText:async()=>JSON.stringify({character_response:'Hello!',rapport_events:[],affinity_events:[]})});
 openChat(s);await c.send(s,'Hi!');
 s.startScene({characterId:'a',channel:'in_person',situation:'Meeting at cafe',location:'Café'});
 await c.send(s,'Hello again!');
 const first=s.getSnapshot(),place=first.sceneRuntime.world.cities[0].places.find(p=>p.id===first.scene.context.location.placeId);
 s.startTravel({actors:['p','a'],destination:{...first.scene.context.location,roomId:place.map.floors[0].rooms[0].id},mode:'ellipsis',context:{activityId:'coffee',label:'Having coffee'}});
 await c.send(s,'How is your coffee?');
 const turns=s.getConversation('a').transcript;
 assert.equal(turns.length,3);assert.notEqual(turns[0].encounterId,turns[1].encounterId);
 assert.equal(turns[1].encounterId,turns[2].encounterId);assert.notEqual(turns[1].sceneId,turns[2].sceneId);
 assert.equal(turns[0].gameSecond,2);assert.equal(turns[1].gameSecond-turns[1].gameStartSecond,3);assert.equal(turns[2].gameSecond-turns[2].gameStartSecond,5);
});

test('Quick never creates a world and refuses mapped movement',()=>{const s=make('quick');s.startScene({characterId:'a',channel:'in_person',situation:'Meeting',location:'Café'});s.sceneEvent({type:'world_ready'});assert.equal(s.getSnapshot().sceneRuntime.world,null);assert.throws(()=>s.startTravel({actors:['p','a'],destination:{cityId:'city',placeId:'venue'}}),/Quick/);});
