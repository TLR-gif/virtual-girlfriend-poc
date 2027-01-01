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

## Wardrobe Lab v0.2.0 — 2027-01-01

- Load a local JSON file or paste an export. Supported: `vg-game-1` Game State, diagnostic `game` wrapper, report `snapshot` wrapper, individual profile, array of profiles, or player/characters collections. Select each actor independently or retain a dummy. Copy only name, adult age, gender, outfit and structured wardrobe; do not copy conversations or private profile fields. A profile-only exact catalog preset maps to an initial outfit; unmatched text or unknown legacy schema is explicitly marked unresolved. No automatic inference from free text.
- The lab constructs a disposable Game State with internal actor IDs. Imported state and original file remain untouched. No localStorage, IndexedDB, uploads, AI calls, automatic persistence, or export button. Refresh/reset discards edits. JSON is shown for inspection. Select status, configuration, condition and placement; rejected changes restore controls. Conditions are symbolic CSS effects. Five new SVG variants show closed jacket/coat/cardigan/robe and open shirt; other configurations still appear as text.
- For an offline/mobile-friendly distribution, download `app/tools/wardrobe-lab/wardrobe-lab-standalone.html` from this branch and open it as a local HTML document. All scripts, catalog and SVGs are embedded, CSP blocks all network requests. Regenerate with `python3 app/tools/wardrobe-lab/build-standalone.py`. The branch also contains modular HTML for HTTP serving. No production Pages branch/settings changed; GitHub file view is not a running web app.
- 65 tests pass (44 existing + 21 Wardrobe/Paper Doll/Lab tests). Real-browser visual QA is still pending because Chromium binary unavailable in executor. WE07/PD06 improved; WE12/PD08 remain partial until visual testing on the user's actual devices. No changes to WE10/WE11/PD09.

## Wardrobe Lab v0.3.0 — 2027-01-01

- WE03 / PD02: original 10 application presets and 75 Character Studio presets now selectable per actor (82 applicable; 3 incomplete explicitly disabled). Recovered all 200 historical situation IDs/titles and 1,918 original alternatives from `situation_wardrobe_options.txt` as a reference-only list. Their garment mapping and context/gender selection remain pending; the six demo contexts are not equivalent to the historical situation engine.
- WE07 / PD06: always-visible written state per actor, grouped by worn/removed/destroyed; status, condition, configuration and placement explicitly labelled per item. Isolated SVG preview does not alter this state. Preset and generation selectors preserve their selection during redraws.
- PD03 / PD04: original stylized adult fashion-mannequin SVG bases with softer proportions, simple face/hair and shaded surfaces; shared 180×330 anchors retained for all 42 garment types and 5 variants. Still schematic; individual fit, garment color and remaining configuration geometry are pending.
- Automated suite: 66 passed; 49 SVG files parsed. Existing Game State, engine, game integrations and production files unchanged. Standalone HTML regenerated for isolated Pages tool; no persistence, AI, Perchance or live game connectivity.

## Wardrobe Lab v0.4.0 — 2027-01-01

Historical source recovered: `HTML.character-studio-image.v20261229-0351.txt`, initial wardrobe generation instructions (stable IDs; situation base authoritative; decompose into individual garments including implied hosiery/underwear; context/identity/preferences and known weather only; dress replaces main top/bottom; no outdoor coat in bedroom or swimwear outside water context; hidden garments remain worn; preserve garment details and actor isolation). The old code used an AI call. The new rules are deterministic conditional logic with injected RNG and a separate JSON config. Numerical odds in `app/data/wardrobe-rules.json` are newly agreed tester defaults, not historical measurements.

- WE13 / PD11: item IDs shown in current summary, item cards and history; duplicate IDs and mutually exclusive worn slots/layers rejected (including on structured import). Separate identical garment types in inventory retain their separate identities. No two worn pairs of shoes. Optional color/material/pattern/cut attributes are preserved when supplied.
- WE14–WE17: complete basic layers and footwear for initial outfits; context-based underwear/bra and shoe-dependent hosiery draws (heels/loafers/flip-flops recognized from historical source). Separate tights/socks permitted; swimwear suppresses inferred underwear/hosiery. Initial beach/bath/sleep and coat constraints checked; unusual transitions can be represented as warnings. Dress and lower garments, incompatible main tops, duplicate base swimwear and duplicate layers rejected. Explicit garment mappings are authoritative. Weather is not fabricated; cold context is selectable. The 10-garment cap is for generation, not ongoing inventory. Style/gender preference is deliberately basic, not a reconstruction of missing original trait scores.
- WE19: 200 source situations, 1,918 alternatives preserved verbatim. Of 373 distinct strings, 301 have schematic mappings (1,608 occurrences); 72 distinct / 310 occurrences remain marked partial. Role/timing labels preserved; random selection excludes qualified options unless explicitly matched, and selecting a qualified option requires the operator to confirm suitability by applying it. Generic costumes, unspecified ensembles and fitting-only ambiguous swimwear need review, not invented garments. Former 85 presets are still available (82 applicable); completion adds implied layers. Historical context classification is a provisional interpretation of the named outfit, not the live scene/weather. Schematic types do not guarantee exact fabric, cut, or colors.
- WE20: per-actor generation log with base/template or historical source, each D100 probability and decision, inferred base pieces, and compatibility checks. Imported structured wardrobes are not regenerated; exact profile-only mapped outfits are completed and logged.
- PD10: derived visible / partially_visible / hidden / not_applicable; hidden clothes remain worn and individually inspectable; removed and destroyed are not rendered. This is coverage approximation, not pixel-exact physical occlusion. Layer order improved (sweater over shirt, coat over jacket, socks over tights).
- PD12: New test outfit resets only selected actor's temporary inventory, Change outfit retains previous garments as removed and adds fresh IDs; rejected operations atomic. Core Game State API and persistence architecture unchanged.
- WE18: seeded 10,000-outfit validation with totals, independent context counters, observed D100 rates and capped failure samples; additionally all mapped historical occurrences tested for both genders. 72 automated tests passed; the tests cover 44 original game tests, engine, import, lab wiring and SVG catalog. No live game integration or Perchance modification, no auto-saving. Published standalone copy only in main at tools/wardrobe-lab/index.html.

### WE / PD register update
| ID | Status |
|---|---|
| WE03 / PD02 | Partial: 1,608 historical occurrences mapped; 310 remain unresolved |
| WE13 | Implemented and tested |
| WE14 | Implemented for tester contexts; historical trait scoring still pending |
| WE15 / WE16 | Implemented configurable probabilities |
| WE17 | Implemented initial compatibility and transition validation; further visual/context review pending |
| WE18 | Implemented seeded 10,000 outfit validation |
| WE19 | Partial: schematic normalization; ambiguous source options preserved |
| WE20 | Implemented generation trace |
| PD10 / PD11 / PD12 | Implemented and tested in sandbox |
| WE10 / WE11 / WE12 / PD08 / PD09 | Live integration, runtime persistence, device QA and developer-only placement remain pending |

## Wardrobe Lab v0.5.0 — 2027-01-01

- WE21: Canonical status is now only `worn` / `removed`. Condition is `intact`, `wet`, `dirty` or `damaged`. Legacy `destroyed` status normalizes to `removed` + `damaged`; legacy condition maps to `damaged`. Old destruction actions remain accepted as compatibility aliases for remove + damage; historical records are retained. The demo can rewear a damaged garment. No schema version bump: legacy readers are tolerated by the new engine, but old consumers will not see a dedicated destruction flag in newly produced JSON.
- PD13: Masked water streaks, stains and jagged damage marks are distinct effects on every SVG garment silhouette; inventory thumbnails also show removed/hidden pieces, and isolated preview retains actual status text. Where relevant, open/closed/unfastened show front-panel geometry or fasteners; rolled shortens sleeves, hems or sock cuffs; adjusted changes placement schematically. Controls offer applicable configurations; previously imported unsupported configurations are preserved and explicitly shown with a normal schematic. Effects are visual conventions, not physical simulation.
- PD14: Reused the *logical character generator v1.1.0* `catalogs.json` physical keys and exact English categorical values, not the old Character Studio. The extracted reference `app/data/paper-doll-physical.json` contains 10 skin colors, 10 hairstyles, 10 hair colors, 9 facial-hair choices (male), 5 body types, 3 height categories and 5 breast-size categories (female). Values use the same uniform independent draw logic, gender applicability and keys as the logical generator. This is a snapshot of its current development catalog; when both branches integrate, compare with `tools/character-engine/catalogs.json` and use the shared catalog directly. SVG rendering is symbolic and ignores detailed facial features; stature/build scale the entire garment rig, chest shape is approximate and may be obscured by clothes. No body measurements invented. The paper doll exposes a pure normalized appearance adapter for future character-sheet integration. For now, traits are randomized when actors are loaded/reset or explicitly rerolled; wardrobe changes retain appearance. Existing character imports also get random appearance at this stage; age/name remain from their supplied profile. No appearance values are persisted to Game State.
- Automated tests: legacy migration, catalog identity, gender-dependent applicability, deterministic RNG, visual states/configuration uniqueness, lab menu/status and appearance stability; previous generation and continuity tests retained. No Perchance or live game integration. The standalone tester is the only publishable main-branch change.

| ID | Status |
|---|---|
| WE21 | Implemented; legacy state migration tested |
| PD13 | Implemented; schematic condition/configuration previews; device QA pending |
| PD14 | Implemented against logical generator v1.1.0 catalog snapshot; live character-sheet connection pending |

## Wardrobe Lab v0.5.1 — 2027-01-01

- PD15: Redrawn female base as an original stylized adult fashion mannequin, with mature proportions, smaller head, adult face cues, refined limbs and smoothly shaded chest volume, without explicit anatomy or built-in clothing. Five chest profiles use the existing logical-generator category labels. Existing shared 180×330 garment anchors retained; female hats, masks and glasses share the resized head transform. The static fallback SVG matches the generated body.
- PD16: Added a reversible **Preview base mannequin** mode for each actor. This hides clothing layers visually only, leaving the actor's current outfit, JSON, inventory, and history unchanged; Show all layers restores the view. Garment generation and individual inspection restore their respective layer previews.
- Validation: 76 automated tests (including previous 10,000-outfit stress test); SVG render inspection of base, five chest profiles, and a dressed mannequin with glasses. Chest and body shapes remain schematic; a front-view 2D rig cannot accurately model individual garment fit or every physical proportion. No production integration or Perchance change.

## Wardrobe Lab v0.6.0 — 2027-01-01

- PD17: Sculptural shaded adult male and female mannequin styles, with a single shared frontal pose (not a pose selector). Shared anchors for shoulders, wrists, waist, hip, knees, ankles and head accessories. Both bodies are original vector artwork, not photographs or a 3D model. Smooth masks blend separately lit limbs into one neutral body silhouette. The five logical chest volumes remain symbolic; no built-in garments or explicit anatomical details.
- PD18: Regenerated all 42 garment types and 5 existing SVG variants (47 total) using `app/modules/paper-doll/build-garments.py`. New silhouettes, gradients, seams, collars, cuffs and footwear align with the fixed rig. All original IDs/category mappings and state logic preserved, including wet/dirty/damaged and configuration previews. Both genders use the same resized hat/glasses/mask anchor. A `Surface: character skin / neutral grey` preview toggle changes visual material only, never profile or Game State.
- Validation: 77 automated tests, historical generation/stress tests retained. Rasterized examples and checked base and outfitted figures. Fit is a shared schematic, not individually tailored for every body type or chest shape. Some overlaps and styling are intentionally simplified. No game production or Perchance modification.
