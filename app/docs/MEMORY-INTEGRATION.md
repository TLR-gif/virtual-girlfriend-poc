# Memory & Knowledge Engine v0.2 (D01–D07)

The existing Game State owns the single `memories` block per character. It preserves the existing relationshipEvents and appointmentEvents arrays and stores extracted knowledge in records. Both validated milestone types are projected into retrieval without making another stored copy. No second persistence layer, extra provider request, new gameplay interface or autonomous simulation. Full transcripts remain canonical; scene summaries are generated extractively from previous scenes on retrieval (up to three excerpts, not a semantic/complete recounting). The current bounded chat history is retained.

- **D01/D02:** no automatic deletion; rank by game time, importance (1–5), repeat observations and topic-word overlap. At most eight records, independently of three previous-scene summaries. This is intentionally a deterministic lexical ranker, not embeddings or a separate model call. The context is capped at 11,000 serialized characters.
- **D03:** excerpts refer to actual scene and turn IDs; original transcript survives. Private-marked turn sources are excluded from summaries.
- **D04:** conflicting reports on the same kind/topic are disputed, unless an explicit correction supersedes the older record. For AI-classified corrections, recognized correction language must be present in exact player evidence; other phrasing stays disputed. No automatic truth inference.
- **D05:** secrecy is a record flag across kinds. Private records remain in the save and inspector; they are excluded from automatic retrieval. The ongoing dialogue still contains the player's own recent messages and the existing profile disclosure rules are unchanged. This is gameplay isolation, not encryption or guaranteed model confidentiality.
- **D06:** the same chat reply may include up to four memory_events with evidence taken verbatim from the current speech. Unusable/omitted metadata does not fail the dialogue; the full transcript is still kept. A reported fact is a player quote, not independently established truth. Assumptions are capped below certainty. No additional generation call.
- **D07:** continuity is per character, shared across chat, webcam and personal encounters. Extraction is part of the central successful-turn transaction. Retry reuses the saved memory context and dice. JSON saves include all records; old empty memories blocks load as before. No migration of old dialogue into semantic records.

## Contracts

`store.getMemories(characterId)` returns a copy for developer inspection.
`store.getMemoryContext(characterId, query)` returns bounded facts, assumptions, experiences and scene excerpts.
`store.recordMemory(characterId, {kind, topic, content, importance, private, correction, certainty}, {eventId})` is the trusted orchestrator contract for a witnessed/confirmed event (e.g. appointment or relationship change). Caller supplies actual witness, stable event ID and correct privacy. No global broadcast. It honors the pending-turn lock. The existing Relationship and Schedule Engines retain their own validated milestone writers; their records are exposed by the same Memory inspector/context without duplication. No additional schedule/relationship code has been replaced.

The core includes the dependency-free memory logic so legacy Perchance loaders that already load Game State, Chat Engine and Chat Coordinator need no new script. Browser and Node use the same code. The Lab is isolated from gameplay and uses synthetic data without any provider.

## Validation

`node --test app/tests/game-state.test.cjs app/tests/chat-coordinator.test.cjs app/tests/memory-engine.test.cjs app/tests/relationship-lifecycle.test.cjs app/tests/scene-integration.test.mjs tools/character-engine/appointments.test.mjs` (includes existing affinity/engagement regressions). The new tests use a mocked provider, exercise real core and coordinator, round-trip serialized JSON, and verify isolation/evidence/contradictions/retry. Real live model extraction quality and browser/IndexedDB integration require separate end-to-end testing. Existing saved game UI limitations are unchanged.
