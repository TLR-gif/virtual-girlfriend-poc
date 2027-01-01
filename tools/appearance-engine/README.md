# Appearance Engine 1.0 — Virtual Girlfriend APP

## Architecture
- Character Engine 1.2 creates a persistent profile (identity, immutable physical attributes, personality, preferences, relationship, general style, baseline schedule). No initial situation or current outfit is selected.
- Quick Game scene selection is game-owned and separate: `selectQuickSituation` takes the existing profile, chosen channel and optional explicit situation ID. Compatible relation/duration, role and original scene weights are preserved. No compatible scene => provisional generic context + developer gap; never reroll the profile. Story Game may request a new contextual classification; it does not draw from predefined scenes.
- `interpreterRequest` builds an AI-neutral prompt and controlled schema for the host's conversation model. It classifies the actual current situation (not the subject of chat or an unconfirmed plan); it never selects garments. The tester can paste the returned JSON or use form controls. The host adapter in `story.mjs` accepts the conversation model’s JSON directly or an injected provider callback, with a bounded timeout (2.5 seconds by default). Invalid JSON, timeouts and provider errors preserve existing clothes; first interaction gets a generic provisional context. It never directly calls any external service.
- Appearance Engine deterministically selects clothing from qualified scene options or a contextual category pool. The shared Wardrobe Core from validated Wardrobe Lab resolves mapped ensembles, fills missing layers using its original D100 probabilities and enforces layer compatibility. The same `vg-wardrobe-1` object is returned to the game and Wardrobe Lab; AI payload derives from it, not independent generation.
- Fixed physical traits are copied. The current context supplies posture/expression/gaze through the controlled vocabulary; grooming and presentation can be generated with dice. Paper Doll deliberately stays in its fixed pose and renders only supported visual attributes. Detailed hair styling, makeup and specific garment art are not fully represented yet.
- Existing clothing and item IDs survive consecutive interactions in the same actual context. If a new event changes actual clothing requirements, or a completed explicit outfit-change event is provided, generate a new outfit; the previous worn garments move to wardrobe, old items beyond the 80-item snapshot limit are retained in `archived_wardrobe`. Explicit item-state operations apply atomically via Wardrobe Core. No reroll on reread; repeated event IDs return the current snapshot without modifying state.

## Context and weighting
The controlled category set lives in `context.mjs`: casual, smart_casual, business, formal, evening, sportswear, outdoor, winter, extreme_weather, workwear, uniform, swimwear, homewear, sleepwear, lingerie, costume and bath. Environment, temperature, protection, channel, posture, expression and gaze are validated enum fields. Extreme outdoor cold overrides casual/formal; rain restricts to compatible outdoorswear. Category pools reference original outfit IDs; profession uniforms require recognized occupation matches. For Quick Game, role/condition/gender filters precede weighting. Contextually unsuitable or incomplete mappings use a compatible generic fallback, not invented specific garments.

Original sexy/formality pressures are preserved (+0.65 game bias, +0.65 confidence, +0.85 openness, -0.80 humour). The logical outfit is drawn before visual lookup; missing mappings are recorded rather than silently filtered out of the probability pool. Style affinity adds +0.65 for the identical style outfit, +0.30 for its catalog category, and -0.025 per point of sexy/formality distance. Attraction nudges the sexy pressure (+0.35 centered), romance nudges formality (+0.20). Presentation level is a separate roll (well_worn/everyday/well_presented/carefully_styled) driven by sexual attraction +0.65, romantic interest +0.65, engagement +0.45, rapport -0.22, familiar relationship -0.12, discipline +0.35. Discipline also biases the practical preference score (8 for outdoor/sports/workwear, 6 casual, 4 other); environmental requirements are mandatory. These additional coefficients are provisional game-design defaults, not empirical statistics. Meters omitted in testing default to 50. Presentation descriptors are attached to relevant garment descriptions without misusing damaged/wet/dirty conditions.

## Resolution / developer diagnostics
- **exact**: known configuration and mapped catalog ensemble (the Paper Doll art may still be schematic).
- **equivalent**: known context but missing exact option or specialized visual; a compatible generic garment template replaces it. The outfit reference and wardrobe remain aligned. Extreme outdoor weather is deliberately marked provisional: schematic clothing is NOT certified specialist gear.
- **not_cataloged**: unrecognized context without a known alternative; a generic provisional representation, never claimed to satisfy unknown real requirements.
- New context/scene, unmapped ensemble, specialist/visual detail, invalid garment requests and schedule occupation/hobby gaps are diagnostic only. Do not send the gap log to either AI or the player. Does not publish play data or automatically modify catalogs.
- `gaps.mjs` stores bounded, deduplicated safe taxonomy tokens and counts; no character names, transcripts, or geolocation. It supports browser-local persistence and explicit export. The lab records an event once; production must use unique event IDs across all characters/interactions. Host should use persistent game-local state and export/aggregate only authorized logs.
- The lab uses a safe fallback when local storage is unavailable. A failed storage write does not interrupt the appearance engine. A malformed host API call is a developer error, distinct from a missing catalog entry.

## Integration example
```js
import {generate} from '../character-engine/generator.mjs';
import {selectQuickSituation, interpreterRequest} from './context.mjs';
import {createAppearanceState, generateAppearance} from './appearance.mjs';
// catalog and wardrobeData are parsed catalogs.json and wardrobe-data.json.
const {character} = generate(catalog, {seed: 7, mode:'story'});
let state = createAppearanceState();
// For Quick Game:
// const {context} = selectQuickSituation(catalog, character, {seed:7, interaction:'In Person'});
// For Story, send interpreterRequest(currentNarrative) to the game's model and parse its JSON:
const context = {category:'extreme_weather', environment:'outdoor', temperature:'extreme_cold', channel:'in_person'};
const result = generateAppearance(catalog, wardrobeData, character, state, {
  event_id:'interaction-0001', seed:7, context,
  meters:{engagement:70,rapport:55,sexual_attraction:80,romantic_interest:65}
});
state=result.state;
// AI conversation and image generation consume result.appearance.ai.
// Wardrobe Lab imports JSON.stringify({character,current_appearance:result.appearance}).
// A completed explicit clothing adjustment: event_type:'appearance_change',
// change:'none', wardrobe_changes:[{action:'configure',id:...,configuration:'open'}].
// For a complete outfit replacement set change:'outfit'; for grooming use 'grooming'.
```

Open Developer Test Center → Appearance & Catalog Gaps. Generate or import character,
select Quick Game or Story context, run New interaction, export appearance JSON and
load it in Wardrobe Lab (choose the character slot). The tester does not touch production saves.
No API keys or live AI/provider calls; the actual Perchance host still needs to call the
interface for real gameplay. To reuse its already-classified response use
`resolveStoryAppearance(catalog, wardrobeData, character, state, event, {response: modelContextJSON})`.
Alternatively provide `{narrative, invoke: modelAdapter, timeoutMs: 2500}`.

## Tests
`node tools/appearance-engine/test.mjs` validates 1,500 Quick Game contexts,
850 Story contexts and multiple continuity/fallback events per context, actual Wardrobe Lab
import, physical-trait identity, determinism, deduplication and export.
`node tools/character-engine/test.mjs` validates 20,000 profiles and existing schedule rules.
