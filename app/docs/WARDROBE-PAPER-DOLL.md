# Wardrobe Engine / Paper Doll / Wardrobe Lab v0.1.0 — 2027-01-01

Development branch `feature/wardrobe-paper-doll`, based on main at `1dfd6394786a467ce2f56b740736cd477522d565`. No production wiring, Perchance changes, or Pages deployment. Existing `app/app/` duplicates are left untouched; new code uses the canonical `app/` paths.

## Architecture and recovered evidence
- Main already contains Game State v0.1.0 (`app/core/game-state.js`): wardrobe records by actor ID, scene revision tokens, snapshot persistence and image snapshots. Chat coordinator does not emit wardrobe operations. UI catalog uses free-text profile outfit, not dynamic wardrobe.
- PD02 catalog recovered from the saved 42-type mapping, 85 profile outfits (10 application + 75 previous Character Studio). Three partial presets explicitly require clarification. The historical 200-situation options were supplementary text, not a confirmed live engine or a structured item catalog. No old standalone Wardrobe Engine found in this repository. Historical Rust RPG code is a separate project; its item IDs/status/history model informed the new schema, not copied as VG implementation.
- Recovered design rules: separate actor wardrobes, persistent worn/removed state, layer-compatible upper garments; prevent conflicting lower/full-body garments and duplicate footwear; bedroom coat is a contextual warning. Other combinations are provisional until validated in real situations.
- No AI or external runtime dependencies.

## Use
From a checkout of this branch run `python3 -m http.server 8000` from repository root; open `http://localhost:8000/app/tools/wardrobe-lab/`. Serving over HTTP is needed for JSON fetch. GitHub file view is not a running lab. GitHub Pages remains on production main.
Lab creates a new isolated demo game. Give each actor a context/style, generate a sample outfit, add/remove/wear/configure/change condition/destroy, inspect hidden/removed garment SVG independently of actual state, inspect JSON/history, apply a simulated chat JSON batch, run independent checks and export report. Reset throws away demo data only. No live storage, text/image calls, or game UI changes.

## Contract
Load core and `VGWardrobe.create(catalog)`. `read({})` is uninitialized; old free-text or arbitrary records are refused, not silently migrated. `initialize(raw,items)` and `apply(raw,changes)` produce fresh records; validation is atomic and failed changes do not mutate inputs. `commitInitial(game,actor,sceneToken,items)` / `commitChanges(game,actor,sceneToken,changes)` use the existing Game State setter, so stale revisions, inactive actors and locked turns reject. Read a fresh token for each accepted operation. State schema `vg-wardrobe-1`: initialized, revision, items, history. Item ID and type, category resolved from catalog, description, status (worn/removed/destroyed), condition, configuration and placement. Unknown types retained with warning. Destroyed items cannot be reworn. History capped at 200 events; inventory max 80 items, action batch max 40. Game State serialization preserves records.

Example: `engine.commitChanges(game,"character",game.getSceneToken(),[{action:"remove",id:"item-1",placement:"chair"}])`.
Actions: add (item), wear, remove, configure (configuration), condition (condition), move (placement), destroy. No guessing from narrative. Production chat should emit explicitly structured changes and commit only after turn validation; currently simulation only. `wornDescription` is an image adapter input, not a generated prompt.

Paper Doll derives a sorted layer model from the state and renders SVGs as independent images; same 180x330 viewBox, 2 neutral bodies, 42 generic garments. No detailed anatomy; colors are symbolic. Hidden garments can be inspected separately; condition/configuration displayed as labels, not yet separate geometry. Equal-z ordering is stable by item order. The male/female figures share anchors, not tailored fits. No automatic occlusion inference beyond visual stacking. Unknown items produce a warning, not a guessed graphic.

## Tests and limitations
Run `node --test app/tests/*.test.cjs`. Before changes 44 tests passed. New tests include 15 engine/render-model tests plus 1 lab DOM harness; 44 SVG XML documents were parsed separately. Actual Chromium could not launch in the current execution environment (missing binary); desktop/mobile visual review remains open. Browser wiring is covered only by DOM harness, not a real browser. The six demo contexts and simple style preference are illustrative, not the original 200-situation selection engine. No full legacy migration, live chat/image integration, production UI access, IndexedDB or real device test.

## Task register
| ID | Status | Notes |
|---|---|---|
| WE01 | Partial | Historical design recovered; old VG standalone code unavailable |
| WE02 | Partial | Recovered rules; exact old implementation unverified |
| WE03 | Partial | 42 types, 85 presets; full situation catalog not normalized |
| WE04 | Implemented v0.1 | Versioned schema, pending production review |
| WE05 | Implemented | Initial selection separated from dynamic changes |
| WE06 | Implemented | Independent pure JS module |
| WE07 | Implemented | Isolated Wardrobe Lab; browser visual QA pending |
| WE08 | Tested | Game State adapter, no production wiring |
| WE09 | Tested | SVG layer model |
| WE10 | Pending | Simulated structured chat changes only |
| WE11 | Pending | Worn-description adapter only |
| WE12 | Partial | Serialization/continuity tested; real save/load pending |
| PD01 | Complete | SVG, same repo |
| PD02 | Complete (initial) | 42 types and 85 presets; provisional catalog |
| PD03 | Implemented | Two neutral base figures |
| PD04 | Implemented | 42 SVG resources; visual QA pending |
| PD05 | Implemented | Read-only layer model and render |
| PD06 | Implemented | Standalone Wardrobe Lab |
| PD07 | Tested | Separate demo Game State, no production wiring |
| PD08 | Partial | Automated continuity tested, real scene validation pending |
| PD09 | Undecided | Developer-only for now |
