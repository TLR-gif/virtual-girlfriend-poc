# Virtual Girlfriend APP — Step 6: production Chat Engine

## Versions
- Chat Engine 1.0.0: exact byte-for-byte copy of the validated
  `VG.chat-engine.v1.0.js` (current Library revision 1).
  SHA-256: 242bc4a095826b6171c8fcd84e71b776f229cd727f5ed425f3c623ad232f4fa8
- Coordinator 0.1.0 (new).
- UI integration 0.2.0 (new HTML and JS files, existing approved CSS reused).
- Game State 0.1.0 unchanged.
- The two Perchance production wrappers are unchanged.

All generation and behavioral rules remain in the validated engine.
UI previews, provider routing and central state transactions are the
responsibility of the production host.

## Installation architecture

The new production main HTML loader imports two new scripts from
`app/chat/`, loads the existing Game State and shared UI files, and mounts
the new versioned UI. It uses the two provider imports already installed
in the main Lists panel. Calls to the validated text wrapper use
`root.vgText({instruction})`. The engine supplies the instruction,
but the adapter deliberately forwards only that supported parameter
(as tested by the production provider proof of concept).

## Character profile contract

The existing Studio catalogs contain exactly the same personality trait and
preference IDs as Chat Engine 1.0.0. The coordinator maps:

- `personality_traits` -> `traits`
- `preferences.interests/loves/hates/kinks` -> corresponding engine groups
- `relationship_id` and `acquaintance_duration_id` -> canonical IDs

The old free-text relationship and duration fields are replaced by selects
populated from the engine's actual catalog (20 relationships, 13 durations).
Manual profiles retain their choices. The preview random generator uses
temporarily fixed, transparent defaults: strangers / just met, except Quick
remote catch-up or planning situations which use acquaintances / about a month.
Story generated profiles are strangers / just met. Opening an imported contact
retains its selected relationship and acquaintance duration. The final
weighted relation and situation engines are still pending. Missing traits
stay unspecified, preferences are carried without inventing selections.
Both participants must have adult ages between 18 and 120.

The engine's existing normalized profile contains name, gender, personality,
preferences and relationship values; age and physical appearance remain in the
Game State profile and are not newly added to the engine's prompts. Clothing,
images, long-term memory and full relationship/situation probabilities remain
separate future modules.

## Turn lifecycle

1. Ensure one chat session is registered for the active character in the
   current game, once only. No provider request for creating that session.
2. On send, create the pending host turn, restore the session from Game State
   and prepare new engine dice. Checkpoint the pending session before the
   provider response resolves.
3. While a request/pending turn exists, send, webcam, contact navigation and
   destructive game creation are blocked.
4. The engine is invoked in its existing combined mode (normally one AI call,
   up to the engine's existing retries on malformed responses).
5. Commit through `GameState.commitChatTurn`. Only the central state updates
   committed transcript and relation, advances the fictional clock by the
   engine's elapsed-time delta (2 min), and invalidates scene revision.
6. On error, persist the pending turn and engine session in memory. Retry uses
   the same dice; discard leaves committed history, relationship and clock
   unchanged, and returns the pending message to the composer for editing.
   A timeout or late response cannot commit after failure.

Game State owns complete transcripts; the engine's limited context history is
not the full UI transcript. Chat state is per contact within a Story game.
No fictional/mock response is generated in the real UI. The UI renders the
provider result as plain text in the approved chat bubbles. Timestamps on
both sides of a completed exchange correspond to its committed game minute.
Webcam and In Person still use the image placeholder, but send the correct
channel to the chat engine. No automatic first message is requested.

## Known limitations

No IndexedDB writes or saved-game restore yet: reload clears the current game.
The actual provider may ignore cancellation; its late output is not committed,
but a manually retried request after timeout may incur a separate provider call.
No image or wardrobe update is triggered by the chat yet. There is no
cross-game or multi-character memory. The actual Perchance generation and
browser touch/layout must be tested by the user after deployment.

## Tests

From the repository root:
```sh
node --test app/tests/game-state.test.cjs app/tests/ui-state.test.cjs app/tests/ui-wiring.test.cjs app/tests/chat-coordinator.test.cjs app/tests/chat-ui-wiring.test.cjs
```
The new tests exercise the real engine with mocked providers, exact turn
transaction, pending retry/discard, restored draft retry, timeout, Story
independence, and UI interaction with simulated desktop/mobile DOMs. The
existing Step 5 UI files and test remain unchanged.

## Manual acceptance

1. Open production on PC. Single Chat → select gender → randomize situation
   and character → start → Begin chat. Send a neutral greeting, then a
   follow-up. Watch both messages, send lock, and the game clock (+2 min per
   completed answer; not during wait). 
2. Open Development tools → Integration status. Expected: chat engine 1.0.0,
   coordinator 0.1.0, text provider available, game.conversations has one
   transcript and engine state for each registered character.
3. Toggle webcam; subsequent response should use the webcam channel.
   Start In Person and verify the corresponding channel. No photo expected.
4. Story → New game → select a profile → send a message → Discover →
   select another profile → send → go back to the first contact.
   Verify its previous messages and relationship state remain.
5. On mobile, repeat the first steps and send via touch. Desktop Enter
   submits, Shift+Enter enters a newline; mobile Enter enters a newline.
6. If the provider fails, use Retry or Discard. If an issue occurs, use
   Development tools → Export for debugging chat logic. The JSON is the full
   Game State snapshot and may include private dialogue/profile details;
   share only if comfortable.
