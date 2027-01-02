import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import Core from '../core/game-state.js';
import {createWorld,activeCity} from '../../tools/world-map-engine/engine.mjs';
import {generate} from '../../tools/character-engine/generator.mjs';
import {createSceneIntegration} from '../scene/integration.mjs';
import {estimateRoute,createMovementState,setPosition,startJourneys,advanceJourneys,actorPosition} from './engine.mjs';
let n=0;function test(name,fn){fn();n++;console.log('PASS '+name)}
const world=createWorld('movement-test'),city=activeCity(world);
const loc=p=>({cityId:city.id,placeId:p.id,roomId:null});
const from=loc(city.places[0]),to=loc(city.places[15]);
const route=estimateRoute(world,from,to);
test('street routes deterministic; graphical cells normalize to logical km',()=>{
 assert.deepEqual(route,estimateRoute(createWorld('movement-test'),from,to));
 assert(route.seconds>0&&route.distanceKm>0);
 assert.equal(route.seconds,Math.ceil(route.distanceKm/15*3600));
 assert(route.segments[0].path.some(p=>p.id.startsWith('street:')||p.id.startsWith('boulevard:')));
 const small=estimateRoute(world,from,to,{kmPerMapUnit:.5});
 assert(Math.abs(small.distanceKm-route.distanceKm/2)<1e-8);
});
test('same location has zero length; bad and disconnected destinations fail',()=>{
 assert.equal(estimateRoute(world,from,from).seconds,0);
 assert.throws(()=>estimateRoute(world,from,{...to,placeId:'missing'}),/Unknown/);
 const broken=structuredClone(world);activeCity(broken).places[15].parcelId='unknown';
 assert.throws(()=>estimateRoute(broken,from,to),/accessible/);
});
test('door corridors and stairs, scaled independently of city',()=>{
 const hotel=city.places.find(p=>p.type==='hotel'),a={...loc(hotel),roomId:hotel.map.floors[0].rooms[0].id},b={...loc(hotel),roomId:hotel.map.floors[2].rooms[0].id};
 const r=estimateRoute(world,a,b);assert(r.seconds>0&&r.distanceKm<1);
 assert(r.segments[0].path.some(p=>p.floor===1));assert.deepEqual(r,estimateRoute(world,a,b,{kmPerMapUnit:50}));
});
test('two simultaneous journeys use one clock; JSON recovery and atomic rejection',()=>{
 const m=createMovementState();setPosition(m,world,'p',from);setPosition(m,world,'n',from);
 assert.throws(()=>startJourneys(m,world,['p','missing'],to,0));assert.equal(m.actors.p.journey,null);
 const r=startJourneys(m,world,['p','n'],to,10,{mode:'narrated'});assert.equal(r.seconds,route.seconds);
 const saved=JSON.parse(JSON.stringify(m));assert(actorPosition(saved,'p',11).travelling);
 assert.equal(advanceJourneys(saved,10+r.seconds-1).length,0);
 assert.equal(advanceJourneys(saved,10+r.seconds).length,2);assert.deepEqual(saved.actors.p.position,to);
});
test('clock rolls over, preserves seconds, migrates minute-only snapshots',()=>{
 const g=Core.createGame({player:{id:'p',name:'Player',age:30}});
 assert.equal(g.getClock().display,'31/12/26 23:55');g.advanceClockSeconds(299);
 assert.equal(g.getClock().display,'31/12/26 23:59');g.advanceClockSeconds(1);assert.equal(g.getClock().display,'01/01/27 00:00');
 const legacy=g.getSnapshot();delete legacy.clock.elapsedSeconds;
 assert.equal(Core.restoreGame(legacy).getClock().elapsedSeconds,300);
 g.advanceClockSeconds(17);assert.equal(Core.restoreGame(g.serialize()).getClock().elapsedSeconds,317);
});
test('visible words alone drive game seconds; explicit action duration is not added twice',()=>{
 const g=Core.createGame({player:{id:'p',name:'Player',age:30}});g.addCharacter({id:'n',name:'NPC',age:30});
 g.startScene({characterId:'n',channel:'chat',situation:'Chat'});
 let session={schema:'vg-chat-1',profile:{id:'n'},relationship_state:{turns:0,elapsed_minutes:0,initial_known_minutes:0,known_minutes:0,rapport:0,sexual_attraction:0,romantic_interest:0},channel:'chat',situation:'Chat',history:[],pending:null};
 g.registerConversation('n',session);
 function turn(message,reply,actionSeconds=0){
  const token=g.beginTurn({characterId:'n',playerMessage:message}).id;
  session=structuredClone(session);const r=session.relationship_state;r.turns++;r.elapsed_minutes+=5;r.known_minutes+=5;session.history.push({role:'protagonist',content:message},{role:'character',content:reply});
  return g.commitChatTurn(token,{turn:{turn_id:r.turns,character_response:reply,relationship_state:r},serializedSession:session,actionSeconds});
 }
 assert.equal(turn('Hello there','Good morning!').elapsedSeconds,4);
 assert.equal(g.getClock().elapsedSeconds,4);
 assert.equal(turn('Walk now','We walk together',60).elapsedSeconds,60);
 assert.equal(g.getClock().elapsedSeconds,64);
 assert.equal(g.getSnapshot().conversations.n.transcript.at(-1).gameSecond,64);
});
const read=p=>JSON.parse(readFileSync(new URL(p,import.meta.url)));
const scheduleRules=read('../../tools/character-engine/schedule-rules.json'),catalog=read('../../tools/character-engine/catalogs.json'),wardrobeData=read('../../tools/appearance-engine/wardrobe-data.json');
const controller=createSceneIntegration({scheduleRules,catalog,wardrobeData});
function setup(){
 const g=Core.createGame({gameId:'movement-test',player:{id:'p',name:'Player',age:30},mode:'story',sceneController:controller});
 g.addCharacter({...generate(catalog,{seed:12,mode:'story',scheduleRules}).character,id:'n',name:'NPC'});
 g.sceneEvent({type:'world_ready'});g.setInitialPosition('p',from);g.setInitialPosition('n',from);
 g.startScene({characterId:'n',channel:'in_person',situation:'Meeting',context:{activityId:'meeting',label:'Meeting',location:{key:'start',kind:'venue',...from}}});return g;
}
test('scene ellipsis advances once and rejects direct teleport',()=>{
 const g=setup();const old=g.getSnapshot().scene.id;
 assert.throws(()=>g.sceneEvent({type:'transition',confirmed:true,reason:'displacement',context:{activityId:'meeting',label:'Meeting',location:{key:'end',kind:'venue',...to}}}),/use startTravel/);
 assert.equal(g.getClock().elapsedSeconds,0);
 const r=g.startTravel({actors:['p','n'],destination:to});
 assert.equal(r.mode,'ellipsis');assert.equal(g.getClock().elapsedSeconds,r.seconds);assert(g.isAtLocation('p',to)&&g.isAtLocation('n',to));assert.notEqual(g.getSnapshot().scene.id,old);
 assert.equal(g.getSnapshot().scene.context.location.placeId,to.placeId);
});
test('narrated taxi restores mid-trip; arrival closes transit at exact second',()=>{
 const g=setup();const r=g.startTravel({actors:['p','n'],destination:to,mode:'narrated',vehicle:'Taxi'});
 assert.equal(g.getClock().elapsedSeconds,0);assert.equal(g.getSnapshot().scene.context.location.kind,'transit');
 g.advanceClockSeconds(Math.floor(r.seconds/2));const restored=Core.restoreGame(g.serialize(),{sceneController:controller});
 assert(restored.getPosition('p').travelling);assert(!restored.isAtLocation('p',to));
 restored.advanceClockSeconds(r.seconds-restored.getClock().elapsedSeconds+10);
 assert(restored.isAtLocation('p',to));assert.equal(restored.getClock().elapsedSeconds,r.seconds+10);
 assert.equal(restored.getSnapshot().scene.context.location.placeId,to.placeId);
 const scenes=restored.getSnapshot().sceneRuntime.engine.scenes;
 assert.equal(scenes.at(-1).startedAt-scenes.at(-2).startedAt,r.seconds);
});
console.log(n+' movement tests passed');
