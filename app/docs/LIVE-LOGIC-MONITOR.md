# Live Logic Monitor v0.1.0

Developer-only diagnostic module; not a new game engine. The original agreement
(01/01/2027) was to run diagnostics only on explicit request, either as a deferred
log or a floating live window (the latter costs more rendering time). The
Game Orchestrator specification also requires tracing to be off by default.

## Use

In the v0.2.1 production UI, open **Development tools** (clock-side dev icon):
- **Logic monitor: Off**: no new events, no state subscription; existing trace
  may still be inspected or cleared.
- **Capture trace (deferred)**: capture in memory, without refreshing the panel.
- **Live logic monitor**: same trace, displayed live in a floating panel.
- **Inspect / export trace**: review and download JSON. Filter by module and
  expand event data; use Refresh for deferred capture. Closing the live panel
  switches to deferred mode, not Off.

The independent Developer Test Center entry opens a sandbox with the actual
Game State, Chat Engine and Chat Coordinator, and a labelled fixture provider
(no Perchance calls). Try successful turn, provider failure, retry and discard.
The fixture state and ordinary game state are never shared.

## Contract

`app/dev/live-logic-monitor.js` exposes the global `VGLiveLogicMonitor` (also
CommonJS): `create()`, `mountPanel(monitor)`. A monitor exposes
`enabled`, `mode`, `setMode(mode)`, `record(event)`, `attachStore(store)`,
`snapshot()`, `clear()`, `subscribe(listener)`, `destroy()`. Game State is
observed through its existing subscribe method. The chat coordinator accepts
an optional monitor port and passes a per-turn trace callback to the engine;
the engine never consults trace results. Retry observes the stored dice, not
new rolls. Relationship validation is labelled candidate until central commit.

Each event contains a sequence, wall-clock timestamp, module, operation,
optional turn/character IDs and structured metadata. The game provider's
actual request/receive/validation/failure lifecycle is recorded; no private
reasoning, raw prompts, raw replies, memory content or credentials are recorded
by shipped emitters. Game State events show the actual mutation name, revision,
clock elapsed minutes, scene revision, pending status. Module-specific events
are emitted only where a real hook exists; unconnected modules are not simulated.

Defaults chosen for this release: 500 most recent events (configurable
1–5000), no permanent storage, explicit JSON export, newest-first view,
one scheduled UI refresh per animation frame in live mode. Off never
erases existing traces; Clear explicitly erases them. The monitor is created
lazily from developer tools (no import unless explicitly activated); activation
during a pending turn starts Game State observation but engine instrumentation
starts at the next send/retry. No additional inference requests.

## Scope

Hooked: chat orchestration, real dice and modifiers, reply provider attempts
(including failures), relationship/affinity/engagement validation, Game State
mutations (including scene, memory, calendar and image operations when committed).
The details of individual wardrobe, image provider, movement, memory and
schedule engines still require their own explicit hooks. The future Game
Orchestrator should pass the same monitor port instead of creating another log.
The alternate legacy engine mirror is kept byte-identical to the primary
engine; the legacy UI is not independently wired.

Developer-only means accessible through the existing development tools, not
an authentication or role-based security boundary.

## Validation

Automated Node suite: `node --test app/tests/live-logic-monitor.test.cjs app/tests/chat-coordinator.test.cjs app/tests/ui-regression.test.cjs app/tests/relationship-lifecycle.test.cjs app/tests/game-state.test.cjs app/tests/memory-engine.test.cjs`
— 62/62 passing, including mobile/desktop mock UI regression, failed provider,
retry with identical dice, single central commit, buffer bounds, observer
isolation, off mode, and store switching. A real Chromium launch was attempted,
but the browser executable is missing in the execution environment; actual
browser/Perchance visual validation remains pending. No changes are made to
Perchance or Fuel Tracker.
