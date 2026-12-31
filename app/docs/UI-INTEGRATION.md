# Virtual Girlfriend APP — Step 5: UI integration 0.1.0

## Source and scope

The reference is the approved Look & Feel tester HTML
`HTML.AI-DATING-APP.v2.0.3-UNIFIED-THEME.txt` (version 2.0.3).
The original responsive CSS, visual theme, HTML structure, SVG brand/icons
and UI catalog are retained. The HTML tester logic has been replaced, not
ported with a second mutable clock or conversation engine.

This is an integration preview, not yet a playable AI conversation. It does
not call either AI provider and does not use localStorage or IndexedDB.
Current profiles and games are ephemeral. Closing/reloading the tab loses them.
The old tester's storage and its engine behavior are untouched.

## Files and responsibilities

| File | Role |
|---|---|
| app/ui/look-and-feel.html | Approved interface fragment, minus tester-only controls |
| app/ui/look-and-feel.css | Original responsive, unified theme plus minimal status styling |
| app/ui/ui-icons.js | Approved icon set |
| app/ui/ui-catalog.js | Provisional Studio data extracted from approved tester |
| app/ui/ui-state.js | Adapter to Game State 0.1.0 (scene, channel, clock) |
| app/ui/look-and-feel.js | UI navigation, form drafts, provisional discovery, coordinator entry point |
| app/tests/ui-state.test.cjs | Core integration tests |
| app/tests/ui-wiring.test.cjs | Mock-DOM interaction checks, no actual browser rendering |

## Contract to next steps

The Perchance loader loads the UI files and the existing
`app/core/game-state.js`, then calls `VGProductionUI.mount(host,providers)`.
It retains the existing Lists imports and exposes the instance as `VGApp`.
`VGApp.getGameState()` returns the active Game State store or null.
`VGApp.getDiagnostic()` reports the snapshot, providers' callable presence
(not a fresh generation test), and current UI page/viewport.

Quick creates one new game and starts a scene; Story uses the same game
for all selected contacts until a new game is started. In-person maps to
`in_person`, camera preview changes remote channel to `webcam`.
Clock comes solely from Game State; it starts on 2026-12-31 23:55 (same
fictional initial time as the tester). It does not advance by real time
or word count; Chat Engine turn commits will control it later.

Profile drafts are separate from active Game State. Basic completeness is
defined for this preview as name, adult age 18–120, and gender. Editing a
profile already committed to the current game creates a new draft ID; no
silent modification of an existing scene. The random options and initial
situations are provisional, not weighted production rules. Discovery has
a local pool of five sample profiles plus selected eligible imported profiles.
Only on starting a scene is a profile copied to core. Each contact retains
its registered profile in the current game, but no chat history is invented.

The buttons for actual AI chat, image generation, persistent loading,
appointments, and related exports are intentionally inactive. The camera
displays an explicit placeholder, not a fictional live image. The three
photo slots are visible; avatar selection is not connected. Character
Studio input is provisional; the stricter production generation/validation,
full spoiler/knowledge rules, and character creation report are later steps.

## Validation

Test commands from repository root (requires existing game-state.js):
```sh
node --test app/tests/ui-state.test.cjs app/tests/ui-wiring.test.cjs
```
The state tests check profile validation, scene participant registration,
Story switching, webcam channels, midnight rollover and state serialization.
The UI wiring tests simulate 1396px and 384px with a small mock DOM,
validate navigation, start Quick, webcam toggle, Story contacts, and
Character Studio edits. These tests are not visual/browser validation.

## Manual acceptance

Open the production main URL on desktop and a real mobile device:
- Home shows Alex (provisional), menu works, navigation follows approved theme.
- Quick: choose gender, randomize character/situation, Start; intro appears.
- Chat: Send is intentionally disabled; camera toggles a placeholder.
- Home > Game > Story > New game > Start. Like a profile; return to Discover,
  open a contact, check that a session already present uses the same game ID.
- Character Studio: edit identity, physical fields and traits, Use this
  character. Three image placeholders indicate the next step.
- Development tools > Integration status shows Game State snapshot and
  provider flags. Export Game State downloads JSON after starting a game.
- Check responsive layout, especially 384px mobile and camera on desktop.
- Reload loses this temporary session as expected; no persistent writes.

Next: connect the validated Chat Engine to Game State transitions, wire
the composer to real turns, and only then attach the image/wardrobe
engines and persistence.
