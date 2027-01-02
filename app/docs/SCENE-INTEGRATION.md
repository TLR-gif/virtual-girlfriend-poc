# Scene integration — D01–D21

Feature branch only, based on main 8d3322b (including Chat Affinity). Reuses the existing scene lab and engines; no new UI or provider.

## Host contract
The existing production UI is mounted as before, but the consolidated Perchance loader should await:
```js
await VGProductionUI.mountWithScenes(host, providers,
  new URL('app/scene/integration.mjs', githubPagesRoot).href);
```
The three JSON catalogs are loaded once at startup. Existing `mount` remains compatible for old testers. No live Perchance generator has been edited. The integrated UI handles leaving/resuming remote chats, webcam switches and explicit finish of a personal encounter via Game State. The scheduled city initialization runs after entering the UI; if a turn is pending or generation fails, a known in-person encounter initializes the city on demand. No additional application UI.

Game State owns the serialized `sceneRuntime` block and the active projection. Restore with `VGGameState.restoreGame(json,{sceneController})` (same controller returned by loadSceneIntegration). The controller executes inside the core's existing transaction and honors its pending-turn lock. A new scene requests appearance evaluation; wardrobe and visual state are written from the Appearance Engine. No image calls. Scene IDs and encounter IDs are distinct; in-person transcript rows carry encounter IDs. Chat and webcam share remote history.

The future orchestrator can send confirmed events to the same store:
```js
store.sceneEvent({type:'transition',confirmed:true,reason:'location',
 context:{activityId:'meeting',label:'Moving to another room',
 location:{key:existingLogicalKey,kind:'venue',cityId,placeId,roomId}}});
```
Use stable actual IDs; non-existent rooms are rejected. D19: only known mapped room changes split scenes, not arbitrary room prose. D20: multiple scenes in one encounter keep the same encounter ID; remote transcript is separate. D21: appearance evaluation does not necessarily regenerate clothing and never calls image generation.

## Remaining integration boundaries
- The approved seconds-per-word clock belongs to the Time & Movement module. This adapter projects the current central clock, preferring elapsedSeconds when available. Existing Chat Engine still advances two minutes per turn; do not introduce a second clock or change the affinity engine independently. Omitted travel must be advanced by the future clock/movement orchestrator.
- The current Chat Engine does not return confirmed structured world events. Confirmed transitions are callable through the orchestrator contract; natural-language extraction, appointment starts and route feasibility are not implemented here. Known in-person café/park etc. resolve to real map venues. Unknown custom locations need a valid structured map context; unsupported custom situations are rejected instead of mapped to invented places. Work locations can remain unresolved. Schedule availability/attention is supplied to affinity, not an autonomous decision or automatic interruption.
- The existing preview Studio profiles without canonical routines get the schedule engine's provisional occupation fallback; no new character generator. Actual generated profiles retain their existing schedules. Appearance uses a conservative controlled category; an explicit classified appearanceContext can be supplied by the orchestrator. Full story context interpretation is pending.
- The save/restore test covers JSON only, not IndexedDB. UI mock regression does not prove a deployed browser/Perchance session. No production or main modifications.
- World-map-catalogs remains a separate branch; this integration uses the current main World & Map Engine. No new routing system.
- Existing legacy UI testers use mount without a controller; central production loader must opt in to mountWithScenes. Do not mix legacy scene IDs with the integration in an already running game; restore integrated saves only with their controller.

## Tests
`node --test app/tests/*.test.cjs app/tests/scene-integration.test.mjs`
and `node tools/scene-transition/test.mjs`. Real chat coordinator uses a mocked text provider in integration tests; no external AI calls.
