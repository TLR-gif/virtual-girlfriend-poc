# Character Lab 1.2.0

Independent developer module of Virtual Girlfriend APP. No API calls, no AI, no writes to saved games or production. Export/import JSON is explicit. All values are editorial game-design parameters, not demographic or psychological statistics.

## Run

Open the Developer Test Center (tools/index.html) and select Character Generator once deployed. For local testing, serve the repository root with `python3 -m http.server 8000` and open `http://localhost:8000/tools/character-engine/`. Fetch requires HTTP; opening index.html directly via file:// is not supported. Node 20+ runs `node tools/character-engine/test.mjs` (10,000 character rolls per mode, 610 schedules, 14,030 date-specific checks). No dependencies.

## Data

* catalogs.json: recovered v20261229-0351 catalog snapshot from the user's Character Engine preview (20 relationships, 291 situations, 203 outfits, 15 general styles, 13 acquaintance durations, 200 names, 46 interests and original preference and peculiarity lists). The original ID and numeric weights are retained. The approved sexual_desire -> sexual_openness coefficient is +1.15, Monogamy is uniform 1–5, Discipline is weighted 10/20/40/20/10. Physical attributes are uniformly drawn, gender-constrained where applicable. Age is uniform within the selected adult range (18–120). 61 occupations including the additional Artist entry are uniform.
* Quick Game: category weights 20/20/20/20/20, then uniform valid relationship inside the chosen category. Story: 90 strangers / 9 non-partner relationships / 1 partner. Duration is drawn using original duration weights and coverage ranges. Version 1.2 does not select a situation or scene outfit inside generate(), even for Quick Game. Call selectQuickSituation separately when starting an interaction. Story provides a new classified context. The Appearance Engine creates the complete wardrobe state.
* schedule-rules.json: profiles mapped to every occupation (shared templates with occupation-specific overrides), all 46 interest IDs, chronotypes, sleep duration, commute, routines, adherence table, decision weights and restrictions. Loves entries are person qualities, so they do not get fake hobby slots; if a future Loves item shares an activity ID with Interests it increases commitment. Class/practice, occurrence, target frequency, duration and availability windows are independently rolled.
* Baseline uses a 21-day repeating cycle (Monday epoch 2027-01-04) for rotating shifts. Cyclic intervals can cross midnight/week boundaries. Fixed, flexible, rotating, split, night and irregular profiles, variable days, holidays-free flag, optional remote work, commuting, preparation, sleep and routines, recurring hobby commitments. If no compatible slot exists the hobby isn't scheduled; frequencies are targets, not guaranteed. The holiday list is supplied by the game (no country-specific calendar assumed). No external clocks/timezone lookup; ISO dates represent game-local wall time and midnight is 1440 minutes after midnight.

## API

```js
import { generate } from './generator.mjs';
import { generateSchedule, validateSchedule, getBaselineDay } from './schedule.mjs';
import { createState, setMeters, actualDay, currentActivity, availability,
         evaluateDecision, applyDecision, spontaneousProposal,
         buildAIContext } from './state.mjs';

// catalog and rules are parsed JSON.
const generated = generate(catalog, {
  seed: 42, mode: 'story', gender: 'random',
  minAge: 20, maxAge: 45, interaction: 'Chat', scheduleRules: rules
});
const character = generated.character;
const schedule = character.schedule; // baseline, never rewritten by runtime decisions
const state = createState(generated.seed, {
  engagement: 65, rapport: 45, sexual_attraction: 70, romantic_interest: 55
}, ['2027-01-01']); // explicit game-supplied meters and holidays

const proposal = {id:'turn-001', action:'message', date:'2027-01-01',
  minute: 13*60, context:{critical_task:false}};
const decision = evaluateDecision(character, schedule, state, rules, proposal);
const aiContext = buildAIContext(character, schedule, state, rules, {
  date: proposal.date, minute: proposal.minute, decisionId: decision.id
});
// Send aiContext to the future text engine, which interprets rather than rerolls.
```

Generate without scheduleRules for a fast character-only draw. GenerateSchedule can add a baseline to a valid older character; the lab uses balanced Discipline 3 when absent on import, without writing the original file. Persist the returned character and dynamic state separately in the real game. IDs are idempotent and unique per decision; repeated identical proposals return the stored result. Do not retry a rejected outcome with a new ID unless a genuinely new event occurs. Meters must be set by the game; lab sliders start at 50 as test inputs only.

## Runtime rules

* Baseline and actual calendar are separate. The actual calendar resolves and caches natural choices by date and seed: work attendance, holiday exceptions, adherence to sleep/wake, meals, chores and fixed hobbies, same-day hobby rescheduling/cancellation, opportunistic non-scheduled hobbies. Histories and overrides can be serialized. No repeated rolls on reading a message or date.
* Discipline influences adherence using the approved proposed test percentages (work 90/95/97/99/99.5, hobbies 55/70/85/93/98, sleep 25/45/65/85/95, wake 35/55/70/90/98; meals and chores as rules file). The 1/3 reschedule conditional probability preserves the original 10% cancel + 5% reschedule at Discipline 3 prior to feasibility checks.
* Player proposals: probability = clamp(base + weighted dynamic meters + relevant trait modifiers − (activity resistance + 12 × (Discipline−3)) × action cost, 0, 100). Actions have different costs and coefficients. Engagement (current interaction), Rapport (relationship), Sexual Attraction and Romantic Interest are distinct supplied metrics, plus Sociability, Curiosity, Initiative, Trust and Romantic Style where relevant. No redefinition of these metrics. Explicit critical/unsafe contexts, no phone access and sleep block reply; cannot-leave blocks meetings/reschedules. Context must come from actual game activity; e.g., driving or patient care. Potential availability and attention are not online status.
* A message or call decision does not cancel a work shift; a confirmed meeting can interrupt one feasible event, preserve elapsed time and resume the remainder. Reschedule only a hobby/meal/chores to a free future slot. Apply only once; conflicts lead to defer. Spontaneous initiative is independently seeded and can propose a message; future scheduling of dates via spontaneous proposals remains a next-stage extension. AI context describes actual activity, next activity, meters and stored decision; AI cannot alter baseline. Explicit game integration must call these APIs.
* Online/offline tracking, precise notification timing, message queue, fatigue carryover, production initialization/evolution of meters, advanced professional obligations and national holidays, consent/relationship boundaries beyond the existing personality catalog, are not implemented here. They are future integrations; no claim that the Perchance game is already using this engine.

## Lab

Character, schedule baseline/actual week, exact daily intervals, holiday toggle, hobby commitments, date/time, tester-only Discipline override and four dynamic meter sliders, decision roll and trace, spontaneous initiative, apply accepted plan change, exports and input JSON, batch tests. Changing holiday settings clears natural decisions and tester history (after a plan change, reset tester state first). No localStorage; reload with an exported JSON to reproduce state. On mobile week view is horizontally scrollable inside its own panel. HTML is static and can be served through GitHub Pages after review.


## Version 1.2 integration

See [Appearance Engine](../appearance-engine/README.md) for the new independent
scene/context/appearance API, deterministic modifiers, developer gap log and
Wardrobe Lab import. Full character exports now include optional
`appearance_state` and `current_appearance`; older character imports remain supported.
Unknown occupation profiles receive a **provisional** generic flexible-work baseline
and a catalog gap; unknown interest IDs do not invent booked hobby times and record a gap.
The generated baseline has `catalog_gaps`, which a host can forward to the gap logger.
These provisional hours are game defaults, not actual occupational statistics.

## Future appointments (Schedule extension v0.2)

`appointments.mjs` extends the existing agenda; `state.mjs` projects confirmed
commitments into `actualDay(...,{calendar,actorId})` and `currentActivity`.
The original 21-day baseline is immutable. A single shared calendar stores
proposals, confirmed terms, amendments, cancellations, arrival checks, explicit
starts/finishes, extensions, missed appointments and idempotent event history.
Use `gameMinute(YYYY-MM-DDTHH:mm)` to convert the Game State clock to the
schedule epoch (2027-01-04, floating game minutes); no real wall clock.

Host contract:
1. On a structured proposal interpreted from chat, supply participants, date,
   duration, stable city/place IDs and movement-engine travel estimates for
   each participant. The proposer accepts by proposing; the other participant
   accepts or rejects. `evaluateAppointmentResponse` reuses the established
   meter/trait/resistance formula for NPC decisions; never reroll the same
   proposal revision. The host must enforce the result before sending accept.
2. `appointmentEvent(calendar,event,env)` returns a new canonical calendar
   plus effects. Supply known actors, rules, their runtime schedules, the game
   minute, route feasibility and physical feasibility of changing protected
   activities. Existing confirmed appointments cannot be silently overwritten;
   explicitly cancel or modify them first. Unverified routes cannot confirm.
3. Save the returned calendar via `GameState.commitCalendar(next, revision, event.id)`
   after validating it; use its serialized snapshot on restore. Event IDs are
   stable and history persists effects for replay. Read only a participant's
   records through `visibleAppointments`; private NPC routine is tester-only.
4. The configured Scene Integration dispatches tick on game clock advancement; the host displays reminders and handles movement when travel is due.
   Send arrival only after real movement; start only after both are present and
   the scene engine can start. Game State dispatches appointment start/finish atomically to the configured Scene Transition controller; Game State records important appointment effects in the character memory bucket; display and relationship-score consequences remain host responsibilities. Do
   not independently create an encounter based on scheduled time. An active
   meeting does not automatically end; explicitly extend when necessary and
   finish. Defaults: reminder 15 minutes before earliest departure, grace 30
   minutes. Both are configurable game parameters, not user-approved constants.
5. The Character Lab Schedule tab supports simulated routes and arrivals,
   proposal by either side, NPC decision, amendment, cancel, tick, start,
   extension, finish and JSON export/import. No new tester page.

`node tools/character-engine/appointments.test.mjs` exercises the lifecycle
and save/load. The production conversation interpreter, actual routing,
player-facing reminders and relationship-score consequences require their host
integration; the tester does not exercise live Perchance or actual maps.
