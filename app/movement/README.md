# Time & Movement Engine v0.1
Deterministic, no AI calls, no wall-clock simulation. The Game State owns the
single clock, and Scene Integration owns movement as part of the existing
serialized sceneRuntime. No separate save or calendar.

## Approved defaults
- New game: 2026-12-31 23:55:00; display DD/MM/YY HH:mm.
- One second per visible word (player + NPC). Legacy chat-engine minute counters
  remain affinity/session counters; they are no longer used to advance Game State.
- Explicit action duration: commitChatTurn(...,{actionSeconds}) takes the larger
  of the visible-word duration and the supplied activity duration, not their sum.
  Standalone actions use advanceClockSeconds. A conversation during a journey
  advances the same global clock and therefore consumes the remaining trip time.
- Urban speed 15 km/h; one logical city unit is one km. The actual generated
  grid uses cell=150 drawing units, so normalize by city.cell, not raw drawing
  coordinates. No alteration of existing city geometry. Grid streets, the
  diagonal boulevard and coastal promenade form the graph; access paths connect
  place centres to adjacent streets. No flying across blocks.
- Interior distance uses its own metre scale, 5 km/h and 4 m per stair connection
  (configurable provisional defaults). Room doors/corridors/stairs form its graph.
- Travel defaults to ellipsis; narrated travel is explicit and requires a shared
  in-person scene. A taxi is a narrative label, not a transport simulator.
- No route => atomic rejection; no clock or position change. No time while closed.

## Host API
Create/restore Game State with the existing Scene Integration controller.
`createSceneIntegration({scheduleRules,catalog,wardrobeData,movementConfig})`
accepts optional kmPerMapUnit, travelSpeedKmh, interiorMetersPerUnit,
interiorSpeedKmh, stairMeters. Configuration is persisted with the movement state.

```js
store.sceneEvent({type:'world_ready'}); // existing map lifecycle
const loc = {cityId:'city-1', placeId:'city-1/cafe-1', roomId:null};
store.setInitialPosition(actorId, loc); // only if position is not yet established
const estimate = store.estimateTravel(actorId, destination); // seconds, minutes, route
store.startTravel({actors:[actorId],destination}); // ellipsis, time advances once
// Shared in-person trip (both already at the same origin):
store.startTravel({actors:[playerId,npcId],destination,mode:'narrated',vehicle:'Taxi'});
store.getPosition(actorId); // stationary location OR remainingSeconds/progress/route
store.isAtLocation(actorId,destination); // false during transit
store.advanceClockSeconds(30); // or a normal successful chat turn
store.getClock(); // now (YYYY-MM-DDTHH:mm), display, elapsedSeconds, elapsedMinutes
```

Mapped first scenes initialize unknown actors; established in-person positions
cannot be replaced by a direct scene transition. Shared arrivals transition
the existing encounter at the exact game second; offscreen travellers need
no travel scene. Explicit narrated travel returns to a mapped destination when
the duration expires. Surplus conversation duration advances at the destination;
the already completed turn remains attributed to its original scene.
Independent simultaneous travel can be started using a single actors array
(mode ellipsis therefore advances by the longest route, not their sum).
The game clock processes each arrival before further elapsed seconds.
The game snapshot includes movement and route progress, so a save during a
narrated journey resumes at the same simulated instant.

Schedule uses estimateTravel(...).minutes as a conservative whole-minute
estimate and isAtLocation for actual arrival checks; Game State rejects integrated
calendar arrival/start events without mapped presence. Existing Schedule tick
runs when the clock advances, including travel arrivals. The host still decides
when a scheduled departure happens and sends the appointment arrival/start
events; the module does not autonomously schedule or narrate travel.

## Compatibility and scope
Legacy vg-game-1 snapshots with only elapsedMinutes are accepted, with exact
seconds starting at minute * 60. Existing relationship and memory events retain
their minute fields; new transcript turns also carry gameSecond.
For routine changes during offscreen chat, existing Scene Transition projections
remain; a host must explicitly request physical trips for actors with established
positions. No autonomous itinerary, background traffic, parallel autonomous
characters, intercity travel or live Perchance modifications. The original
RUST RPG movement source was not available in the inspected repository.
No new UI: the module is exercised through the existing game-state/scene layers
and automated tests.

## Tests
Run from the repository root:
- node app/movement/test.mjs
- node tools/scene-transition/test.mjs
- node tools/character-engine/appointments.test.mjs
- node --test app/tests/game-state.test.cjs app/tests/chat-coordinator.test.cjs app/tests/memory-engine.test.cjs
