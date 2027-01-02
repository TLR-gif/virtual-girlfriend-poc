# Save & Load v0.2 — integration notes
Source: 03_Save_and_Load(1).md and D01–D10 (all approved).
Branch: feature/save-load-v0.2. Base main: 7e8f3d83f04feba90c345d727b818528780b6b01 (2027-01-02).
Feature branch subsequently synchronized with main bddb5d0c0b9349218b6d90ed449c29463222bcbe (Memory & Knowledge v0.2). No merge into main or Perchance/Fuel Tracker changes.

## Audit / contracts
- Game State `vg-game-1` is the canonical snapshot: clock, player, characters, transcript, chat session/affinity, relationship events, memories, calendar, wardrobe, visual state, image metadata and sceneRuntime. Serialized sceneRuntime retains city, buildings, routines, spatial and appearance state. Restore with the same scene controller; the adapter never reconstructs or rerolls these values.
- The current Chat Coordinator persists only accepted state; a live awaiting turn is not written. A completed or retryable failed turn can be saved. If the browser closes during a request, the last completed durable snapshot is recovered, not an uncommitted reply. The UI explicitly saves after the coordinator settles.
- The currently accessible main includes Schedule/appointments, Scene Integration, Relationship Lifecycle, Memory & Knowledge v0.2 and Game State; separate future modules are not implemented here. Memory records, including private records, round-trip in Game State without duplication. New JSON fields in Game State persist without bespoke transforms. No new clock, relation, memory or schedule rules.
- The proof of concept in poc/poc.js writes one marker and closes the DB only after the transaction completes. The same tested IndexedDB pattern is adapted to named stores; the diagnostic marker and its database remain untouched. No parallel persistence engine or server.
- UI v0.2.1 holds Discovery queue, liked contacts and current card outside Game State. They are saved as UI metadata (not recomputed). Test mode does not write live data. The old UI fragments remain unchanged.
- Storage is origin-specific: using a different browser, host, iframe partition or private session may not see the same data. The SHA-256 integrity check detects corruption, not malicious tampering. No encryption or synchronization.

## Adapter
Load app/core/game-state.js then app/storage/save-load.js (classic scripts). The scene-aware host `VGProductionUI.mountWithScenes` loads the adapter from the same GitHub location; direct mount must load it explicitly or inject providers.saveLoad. Existing hosts without it remain in-memory. No Perchance integration is published.

```js
const db = VGSaveLoad.create({core: VGGameState, sceneController});
const game = VGGameState.createGame({player, mode:"story", startAt:"2026-12-31T23:55", sceneController});
await db.save(game, {name:"Story 1", ui:{storyContacts:[]}});
const restored = await db.latest(); // { id, game, ui, name, recovered }
const unsubscribe = db.watch(restored.game, {getOptions:() => ({slotId:restored.id}), onError:console.error});
await db.flush();
unsubscribe.unsubscribe();
```

D01/D02: autosave on committed Game State and significant Discovery changes; manual naming, multiple independent slots, continue, load, new, export/import, delete in Saved games. Each new game gets a new ID; imports get a new slot without rewriting provenance IDs. A manual save updates the current slot, rather than producing a new duplicate of the same game.
D03: atomic writes to slots and active pointer, current/previous revision, rejected stale revision, validated fallback and preservation of corrupt original if recovered. Writes serialized per adapter. Other tabs can still have conflicting same-state UI metadata; avoid concurrent editing of the same slot.
D04: independent profile allowlist includes identity, personality, physical appearance/preferences/permanent avatar reference, including initial relationship and known-for configuration (D07 of the consolidation), not memories, affinity, evolved relationship state or runtime. UI stores explicitly accepted editor profiles; at load, the initial configuration is rehydrated from the shared catalog. A legacy profile without initial configuration defaults to strangers / just met.
D05: content-addressed image Blob via putImage, getImage; store only selected/permanent images and pass its ref to Game State (finishSceneImage) or profile (avatarRef). Never persist object URLs or embedded data URLs. Replaced/unselected images not referenced by either current/previous snapshot or profile can be removed via cleanup. Actual provider/selection of webcam and POV still pending in current UI. This adapter does not generate or independently decide which image is permanent.
D06: single JSON backup including version, checksum, state, sidecar, Base64 binary assets. Import validates manifests and hashes before atomically inserting a fresh slot. JSON is plaintext; treat as private.
D07: migration of the existing raw vg-game-1 preview export, preserving the original in originals store; future/unrecognized formats and missing assets rejected without overwriting. No invented migration of old unknown Perchance structures.
D08: navigator.storage.estimate, warning at 80%, explicit orphan asset cleanup; catches storage failures. Browser quota and data eviction are outside app control. Browser estimate covers whole origin, not just this application. Independent characters and retained backup originals are not automatically deleted.
D09: database vgapp_save_load_v2, stores slots/assets/profiles/meta/originals. Lab uses vgapp_save_load_lab_v2 and temporary unique databases. No Fuel Tracker access.
D10: tools/save-load/index.html, linked in Developer Test Center; test cases and manual persistent fixture tools. No calls to providers.
Catalog metadata currently records core and chat schema versions; specific content catalog version IDs are not supplied by the existing host, so those IDs remain an integration follow-up.

## Validation
```sh
node --test app/tests/*.test.cjs app/tests/*.test.mjs
python3 -m http.server 8765
```
Open http://localhost:8765/tools/save-load/ in desktop/mobile browser; Run all tests, Create game, Advance 5 min + save, Reload page, Continue last fixture, Simulate aborted write. Compare virtual date before/after. Export a fixture, delete, import, load. This is intentionally on an isolated database, not the live game.

Node automated regression: 74 tests passed (including 3 new suites/tests covering 11 scenarios, integrated Game State scene/world/calendar/memory/transcript round trip, and the real coordinator with simulated text provider and stored final turn). The storage tests use an async in-memory IndexedDB transaction double, NOT actual Chromium IndexedDB. A Chromium Playwright run was attempted but browser executable was missing. Real browser, mobile, origin/partition behavior and visual validation remain pending.
No main merge or production rollout; the GitHub Pages tester menu stays unchanged until authorized deployment.
