import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createSceneIntegration} from '../scene/integration.mjs';
import core from '../core/game-state.js';
import engineApi from '../chat/chat-engine.js';
import coordinator from '../chat/chat-coordinator.js';
const read=p=>JSON.parse(readFileSync(new URL('../../tools/'+p,import.meta.url)));
const controller=createSceneIntegration({scheduleRules:read('character-engine/schedule-rules.json'),catalog:read('character-engine/catalogs.json'),wardrobeData:read('appearance-engine/wardrobe-data.json')});
function game(mode='story'){
 const g=core.createGame({player:{id:'p',name:'Alex',age:35,gender:'male'},mode,startAt:'2026-12-31T23:55',gameId:'calendar-chat-test',sceneController:controller});
 g.addCharacter({id:'c',name:'Jamie',age:30,gender:'female',relationship_id:'strangers',acquaintance_duration_id:'just_met'});
 g.startScene({characterId:'c',channel:'chat',situation:'Talking remotely'});g.sceneEvent({type:'world_ready'});return g;
}
function event(g){
 const ctx=g.getAppointmentContext('c'),venue=ctx.venues.find(v=>v.type==='cafe')??ctx.venues[0];
 const p='Meet there',r='Yes, I agree';
 for(let h=12;h<24;h++)for(let day=2;day<8;day++){
  const e={action:'agree',actor:'player',place_id:venue.id,datetime:`2027-01-0${day}T${String(h).padStart(2,'0')}:00`,duration_minutes:30,player_evidence:p,character_evidence:r};
  try{const x=controller.chatAppointment(g.getSnapshot(),'c',e,p,r,1);if(x.feedback.status==='confirmed')return e;}catch{}
 }
 throw Error('Fixture has no feasible appointment');
}
const reply=(e,msg='Yes, I agree')=>JSON.stringify({character_response:msg,rapport_events:[],affinity_events:[],appointment_event:e});
test('one AI call records explicit Story agreement, map routes, calendar and memory; enter/finish encounter',async()=>{
 const g=game(),e=event(g);let calls=0;
 const chat=coordinator.create({engineApi,rng:()=>.42,generateText:async({instruction})=>{calls++;assert.match(instruction,/appointment_context/);return reply(e);}});
 await chat.send(g,'Meet there');assert.equal(calls,1);
 const snap=g.getSnapshot(),a=Object.values(snap.calendar.appointments)[0];assert.equal(a.status,'confirmed');
 assert.equal(snap.conversations.c.transcript[0].appointmentFeedback.status,'confirmed');assert.equal(snap.memories.c.appointmentEvents[0].type,'appointment_confirmed');
 const stored=core.restoreGame(g.serialize(),{sceneController:controller});stored.enterAppointment(a.id);
 const x=stored.getSnapshot();assert.equal(x.scene.channel,'in_person');assert.equal(x.calendar.appointments[a.id].status,'in_progress');assert.ok(x.scene.encounterId);
 stored.finishAppointment(a.id);assert.equal(stored.getSnapshot().calendar.appointments[a.id].status,'completed');assert.equal(stored.getSnapshot().scene,null);
});
test('unilateral proposal is not confirmed; accept previous proposal in a later turn; bad evidence does not mutate calendar',async()=>{
 const g=game(),e=event(g);let response=reply({...e,action:'propose',character_evidence:''},'Let me check.');
 const chat=coordinator.create({engineApi,rng:()=>.42,generateText:async()=>response});
 await chat.send(g,'Meet there');let a=Object.values(g.getSnapshot().calendar.appointments)[0];assert.equal(a.status,'proposed');assert.equal(a.accepted.length,1);
 response=reply({action:'accept',actor:'character',appointment_id:a.id,character_evidence:'not in reply'});
 await chat.send(g,'Are you sure?');assert.equal(g.getSnapshot().calendar.appointments[a.id].status,'proposed');assert.equal(g.getConversation('c').transcript.at(-1).appointmentFeedback.status,'not_scheduled');
 response=reply({action:'accept',actor:'character',appointment_id:a.id,character_evidence:'Yes, I agree'});
 await chat.send(g,'Can we confirm?');assert.equal(g.getSnapshot().calendar.appointments[a.id].status,'confirmed');
});
test('Quick does not expose a calendar or accept appointment events',async()=>{
 const g=game('quick');assert.equal(g.getAppointmentContext('c'),undefined);
 const chat=coordinator.create({engineApi,rng:()=>.42,generateText:async()=>reply({action:'agree',actor:'player',player_evidence:'Meet there',character_evidence:'Yes, I agree',datetime:'2027-01-02T18:00',place_id:'unknown',duration_minutes:60})});
 await chat.send(g,'Meet there');assert.deepEqual(g.getSnapshot().calendar,{});
});
