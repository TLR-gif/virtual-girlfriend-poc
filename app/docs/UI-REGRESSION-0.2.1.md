# Look & Feel regression audit — Production UI 0.2.1

Reference: HTML.AI-DATING-APP.v2.0.3-UNIFIED-THEME.txt.
Compared original CSS, HTML IDs and render/event functions to production
UI 0.2.0; original approved CSS is identical except for two minor integration
status rules appended in step 5. No palette changes are included here.

## Restored
| Difference | 0.2.1 |
|---|---|
| Desktop time missing because CSS hides .bubble-time and meta lacked timestamp | Desktop name + hour; phone retains hour in bubble. Player message uses turn-start minute (current engine fixed +2); reply uses committed minute. |
| No date separators | Restore date separators, also midnight rollover. |
| Raw marked actions mixed with dialogue | Square-bracket or single-asterisk marked stage directions become approved action bubbles; hidden in remote text-only chat and not shown retroactively if originally unobservable. Underlying transcript unchanged. This is visual parsing, not action inference. |
| Player label used character name rather than You | Restore You and avatar fallback; if actual avatar URL exists use it. |
| Webcam label lacked icon/green indicator, extra header button | Restore green active label and camera icon; webcam control lives in the menu instead of a second header button. Channel active does not imply actual image. |
| Contacts only showed "Chat" | Restore name, age, date/hour of last remote message or No messages yet; recent activity first. |
| Like navigated to conversation | Like adds contact and moves to next Discover card. Explicit click on contact opens conversation, with independent chat sessions retained. |
| Dating-card content reduced to a generic label | Restore existing avatar/bio if present, plus available public interest/love tags. No fabricated bio/images. |
| Developer Tester removed; Integration status auto-expanded output | Restore Tester panel, device override, collapsed output by default, timestamped text export. Keep JSON export. |
| Read scroll reset on renders | Preserve position on non-forced message rerenders; scroll to bottom when opening conversation or sending. |

## Test mode
Use Developer tools (code icon) > Test mode: OFF/ON, or Tester > Start test mode.
On entry a separate, temporary Game State is created with the active character
(or a neutral sample) and a copied player. The production game remains untouched.
Device override is available in Tester. Test scenario and clock controls are
enabled in Test mode. The local composer accepts exact developer commands:
- /wave, /sit, /stand, /look (scripted action and acknowledgement)
- /chat, /camera, /inperson (channel)
- /day, /night (advance test clock to next 06:00 or 20:00)
- /sample, /clear (fixture transcript)
A typed command outside this list displays available commands, not a fictional
AI reply. No provider request, personality override, automatic unrestricted
obedience, nor updates to the real transcript, dice or relationship values.
Exit Test mode restores live game, page, input and previous device setting.
Image buttons remain disabled until Image Engine is connected.

## Remaining known differences / not visual regressions to silently simulate
- The original tester can generate portraits, photos and webcam frames; real
  image engine, selected avatars, picture correction and wardrobe continuity
  are intentionally pending. Existing avatar references can display; no
  generated image is asserted. The camera placeholder is genuine.
- Original Story appointments/encounters, contact deletion, unread status,
  saved games, and full biography generation rely on pending functionality.
  No fake versions implemented. Story contacts/Discover and session state work.
- Original Character Studio spoiler/knowledge rules and profile validation,
  weighted situation/relationship selection and persistent storage still
  await integration; canonical relationship/duration selects intentionally
  differ from original free text.
- The original tester has a live/demonstration engine selector. Production
  Test mode replaces it with a clearly isolated local test fixture; live AI
  remains unchanged for real games.
- The new renderer has no structured thought/action/photo payload from the
  existing Chat Engine; only explicit bracket/single-asterisk action markers
  can be split. Raw provider reply stays in the archive.
- Visual browser/zoom differences require manual same-viewport comparison.
  CSS palette and dimensions are preserved; no claim of pixel-perfect
  browser rendering. Test suite uses a mock DOM, not a real browser.

## Validation
`node --test app/tests/ui-regression.test.cjs` (6 tests):
desktop/mobile timestamps and flow, Like stays in Discover, manual contact
selection, webcam, manual profile IDs, retry/discard, unavailable text
provider, test isolation and action-bubble splitting. The original engine and
Game State were not edited.
