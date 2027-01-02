import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createSceneIntegration} from '../scene/integration.mjs';
import {createCalendar,appointmentEvent,gameMinute} from '../../tools/character-engine/appointments.mjs';
import core from '../core/game-state.js';
import chatEngine from '../chat/chat-engine.js';
import chatCoordinator from '../chat/chat-coordinator.js';
const read=p=>JSON.parse(readFileSync(new URL('../../tools/'+p,import.meta.url)));
const controller=createSceneIntegration({scheduleRules:read('character-engine/schedule-rules.json'),catalog:read('character-engine/catalogs.json'),wardrobeData:read('appearance-engine/wardrobe-data.json')});
const player={id:'p',name:'Alex',age:35,gender:'male'},contact={id:'a',name:'Jamie',age:32,gender:'female',relationship_id:'strangers',acquaintance_duration_id:'just_met',preferences:{interests:[]}};
const startAt='2026-12-31T23:55';
function make(integrated=true,mode='story'){const s=core.createGame({player,mode,startAt,gameId:'test-contact',...(integrated?{sceneController:controller}:{})});s.addCharacter(contact);s.addCharacter({...contact,id:'b',name:'Sam'});return s}
const open=(s,id='a',channel='chat')=>s.startScene({characterId:id,channel,situation:'Meeting',location:channel==='in_person'?'Café':'Remote'});
const coordinator=()=>chatCoordinator.create({engineApi:chatEngine,rng:()=>0.42,generateText:async()=>JSON.stringify({character_response:'Hello!',rapport_events:[],affinity_events:[]})});
function appointment(s,id,actor,confirm=false){
 const now=gameMinute(s.getClock().now),env={now,actors:{p:{},a:{},b:{}},routeFeasible:()=>true};
 const snap=s.getSnapshot(),start=now+(actor==='a'?60:180);
 const propose={id:'propose-'+id,type:'propose',appointmentId:id,actorId:'p',participants:['p',actor],terms:{start,end:start+30,location:{cityId:'city-1',placeId:'cafe-1',label:'Cafe'},travel:{p:{before:0,after:0},[actor]:{before:0,after:0}}}};
 let next=appointmentEvent(snap.calendar.version?snap.calendar:createCalendar(),propose,env);
 s.commitCalendar(next.calendar,snap.revision,propose.id);
 if(confirm){let cur=s.getSnapshot();const event={id:'accept-'+id,type:'accept',appointmentId:id,actorId:actor};next=appointmentEvent(cur.calendar,event,env);s.commitCalendar(next.calendar,cur.revision,event.id)}
}
test('remove active contact atomically, preserve chat, affinity, character, memory and restore marker',async()=>{
 const s=make();open(s);await coordinator().send(s,'Hello');
 s.recordMemory('a',{kind:'fact',topic:'hobby',content:'Enjoys walking'},{eventId:'memory-test'});
 const before=s.getSnapshot();let notifications=0;s.subscribe(()=>notifications++);
 s.removeContact('a');const after=s.getSnapshot();
 assert.equal(after.scene,null);assert.equal(notifications,1);assert.deepEqual(after.characters,before.characters);assert.deepEqual(after.conversations,before.conversations);assert.deepEqual(after.relationships,before.relationships);assert.deepEqual(after.memories,before.memories);assert.deepEqual(after.clock,before.clock);
 assert(after.sceneRuntime.engine.scenes.filter(x=>x.characterId==='a').every(x=>x.status==='closed'));
 const restored=core.restoreGame(s.serialize(),{sceneController:controller});
 assert(Object.hasOwn(restored.getSnapshot().removedContacts,'a'));assert.throws(()=>open(restored),e=>e.code==='CONTACT_REMOVED');
 let copy=restored.serialize();restored.removeContact('a');assert.equal(restored.serialize(),copy);
 open(restored,'b');assert.equal(restored.getSnapshot().scene.participants[1],'b');
});
test('removing a suspended contact preserves unrelated active scene and closes old scene',()=>{
 const s=make();open(s);open(s,'b');const before=s.getSnapshot().scene;
 s.removeContact('a');const after=s.getSnapshot();assert.deepEqual(after.scene,before);assert(after.sceneRuntime.engine.scenes.filter(x=>x.characterId==='a').every(x=>x.status==='closed'));assert.equal(after.sceneRuntime.engine.activeSceneId,before.id);
});
test('cancel only live appointments of removed contact and preserve cancellation memory',()=>{
 const s=make();open(s);appointment(s,'a1','a',true);appointment(s,'b1','b',true);
 // Move to a second distinct time to create another pending appointment.
 const now=gameMinute(s.getClock().now),snap=s.getSnapshot(),event={id:'propose-a2',type:'propose',appointmentId:'a2',actorId:'p',participants:['p','a'],terms:{start:now+300,end:now+330,location:{cityId:'city-1',placeId:'cafe-1',label:'Cafe'},travel:{p:{before:0,after:0},a:{before:0,after:0}}}};
 const next=appointmentEvent(snap.calendar,event,{now,actors:{p:{},a:{}},routeFeasible:()=>true});s.commitCalendar(next.calendar,snap.revision,event.id);
 s.removeContact('a');const after=s.getSnapshot();assert.equal(after.calendar.appointments.a1.status,'cancelled');assert.equal(after.calendar.appointments.a2.status,'cancelled');assert.equal(after.calendar.appointments.b1.status,'confirmed');assert.equal(after.memories.a.appointmentEvents.filter(e=>e.type==='appointment_cancelled').length,2);
 assert.throws(()=>appointment(s,'a3','a'),e=>e.code==='CONTACT_REMOVED');
});
test('pending turn and active in-person scene prevent removal atomically',()=>{
 const s=make();open(s,'a','in_person');let before=s.serialize();assert.throws(()=>s.removeContact('a'),e=>e.code==='ACTIVE_ENCOUNTER');assert.equal(s.serialize(),before);
 const q=make();open(q);const c=coordinator();c.ensureConversation(q);q.beginTurn({characterId:'a',playerMessage:'Hello'});before=q.serialize();assert.throws(()=>q.removeContact('a'),e=>e.code==='TURN_ACTIVE');assert.equal(q.serialize(),before);
});
test('legacy store without controller permits removal without appointment; legacy snapshot compatible',()=>{
 const s=make(false);open(s);const src=s.getSnapshot();delete src.removedContacts;
 const restored=core.restoreGame(src);restored.removeContact('a');assert.equal(restored.getSnapshot().scene,null);assert(restored.getSnapshot().removedContacts.a);
 const q=make(false,'quick');assert.throws(()=>q.removeContact('a'),e=>e.code==='INVALID_MODE');
});
test('legacy store with pending appointment refuses to partially remove',()=>{
 const s=make(false);open(s);appointment(s,'a1','a');const before=s.serialize();assert.throws(()=>s.removeContact('a'),e=>e.code==='SCENE_CONTROLLER_REQUIRED');assert.equal(s.serialize(),before);
});

test('avatar removal handler confirms, filters stale Discover/contact data and leaves to Story',()=>{
 const source=readFileSync(new URL('../ui/look-and-feel.v0.3.0.js',import.meta.url),'utf8');
 const helpers=source.slice(source.indexOf(' function contactRemoved('),source.indexOf(' function renderDiscovery('));
 const handler=source.slice(source.indexOf(' function removeCurrentContact('),source.indexOf(' function testScene('));
 const run=new Function('accepted','testMode',`
 let removed={},calls=0,page='conversation',saved=0,storyContacts=[{id:'a',name:'Jamie'},{id:'b'}],storyQueue=[{id:'a'},{id:'c'}],storyCurrent={id:'a'};
 const state={store:{getSnapshot:()=>({removedContacts:removed,scene:{channel:'chat'}}),removeContact(id){calls++;removed[id]={gameMinute:0}}}};
 const g={confirm:()=>accepted,alert:()=>{throw Error('unexpected error')}},ensureUnlocked=()=>{},selectedCharacter=()=>storyContacts[0];
 let chatError='';const set=()=>{},close=()=>{},pageTo=p=>page=p,autosave=()=>saved++;
 ${helpers}
 ${handler}
 removeCurrentContact();
 return {calls,page,saved,contacts:storyContacts.map(p=>p.id),queue:storyQueue.map(p=>p.id),current:storyCurrent?.id};
 `);
 assert.deepEqual(run(false,false),{calls:0,page:'conversation',saved:0,contacts:['a','b'],queue:['a','c'],current:'a'});
 assert.deepEqual(run(true,true),{calls:0,page:'conversation',saved:0,contacts:['a','b'],queue:['a','c'],current:'a'});
 assert.deepEqual(run(true,false),{calls:1,page:'story',saved:1,contacts:['b'],queue:[],current:'c'});
});
test('D06: cancelling an appointment in transit returns travellers home without advancing the clock',()=>{
 const s=make();open(s);s.sceneEvent({type:'world_ready'});
 const city=s.getSnapshot().sceneRuntime.world.cities[0],places=city.places.filter(p=>p.type==='cafe'||p.type==='park');
 const venue=places[0],origin=places.find(p=>p.id!==venue.id);
 const location={cityId:city.id,placeId:venue.id,label:venue.name};
 for(const actor of ['p','a'])if(!s.getPosition(actor))s.setInitialPosition(actor,{cityId:city.id,placeId:origin.id,roomId:null});
 const now=gameMinute(s.getClock().now),env={now,actors:{p:{},a:{}},routeFeasible:()=>true};
 let event={id:'prop-transit',type:'propose',appointmentId:'transit',actorId:'p',participants:['p','a'],terms:{start:now+600,end:now+630,location,travel:{p:{before:0,after:0},a:{before:0,after:0}}}};
 let r=appointmentEvent(createCalendar(),event,env);s.commitCalendar(r.calendar,s.getSnapshot().revision,event.id);
 event={id:'accept-transit',type:'accept',appointmentId:'transit',actorId:'a'};r=appointmentEvent(r.calendar,event,env);s.commitCalendar(r.calendar,s.getSnapshot().revision,event.id);
 s.startTravel({actors:['p','a'],destination:location,appointmentId:'transit'});
 assert.equal(s.getPosition('p').travelling,true);assert.equal(s.getPosition('a').travelling,true);
 assert.throws(()=>s.startTravel({actors:['p'],destination:{cityId:city.id,placeId:origin.id}}),/travelling/);
 s.advanceClockSeconds(1);const before=s.getClock().elapsedSeconds;
 s.removeContact('a');assert.equal(s.getClock().elapsedSeconds,before);
 for(const id of ['p','a']){const pos=s.getPosition(id);assert.equal(pos.travelling,false);const home=s.getSnapshot().sceneRuntime.world.cities[0].places.find(p=>p.id===pos.location.placeId);assert.equal(home.type,'home');}
 assert.equal(s.getSnapshot().calendar.appointments.transit.status,'cancelled');
});
