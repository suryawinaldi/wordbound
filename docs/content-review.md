# Content review — 20 November 2026

This is a coverage audit, **not a factual certification of MLBB data**.

- Legacy roster: 133 names, each retained in the new roster manifest.
- Playable editorial preview: 133 heroes, 665 clues.
- Blocked entries: 0.
- Clues with completed official patch review: **0**.
- Rewritten clues avoid copied voice lines, skin counts, item builds and release-date claims. Automated tests cover count, IDs, aliases, duplicate/empty clues, answer leakage and playable engine behavior. They cannot establish lore/skill accuracy or progressive difficulty.

On 20 November, five Indonesian clues per hero were authored for Hirara, Kalea, Lukas, Marcel, Obsidia, Sora and Zetian using their MLBB Tools hero profiles. Those entries link to the profiles in the in-game library. Official patch verification remains pending.

For every hero, compare the roster, current skills and stable lore with official/in-game material. The wiki links in `content.js` are unvisited review references, not proof. Record an actual source excerpt/location and review date, version/patch when applicable, and reviewer for each clue. Check ambiguity and ordering with human playtesting. Only then set verified statuses. `npm run check:release` refuses the current dataset, including hero-level flags without per-clue evidence.

The old twelve-hero preview has not been discarded: its IDs and compatible storage version are retained. Old local results remain readable; no Firebase documents or user data were modified.

## Follow-up audit of the playable catalog

The build checks all five positions on every hero, rejects answer and alias leaks, and compares normalized text across the entire roster. The 665 entries had no cross-hero text duplicates. The editorial pass revised 49 entries, including similar opening clues for noble families, repeated button-duration hints for Suyou and patch-sensitive skill names. All entries remain subject to source review. Passing the structural checks cannot establish current patch accuracy.

The offline FFmpeg pass checked all 133 playable recordings for decode errors, duration, signal and identical PCM. The browser check independently decodes the served files. The integrity manifest records the reviewed file bytes. Its checksum only identifies a file and does not prove the speaker or usage rights.

Seven legacy draft-pick texts contain a hero name or alias. A PocketSphinx 5.0.4 English scan of the original recordings gave these review priorities:

| Hero | Observation | Change or outstanding review |
| --- | --- | --- |
| Alpha | The recognizer identified the name at roughly 0.88–1.27 seconds. | Start the playable edit at 1.34 seconds. |
| Yin | The opening sentence follows the legacy pattern, with an uncertain word at 0.50–0.88 seconds. | Start the playable edit at 1.15 seconds as a precaution. |
| Gloo, Uranus | Recognition was inconclusive. | Listen to the actual recordings and compare against authoritative references. |
| Nana | The unusually long clip did not yield a reliable transcript. | Confirm language, speaker and exact line. |
| Popol and Kupa | The catalog uses a showcase clip. | Compare against its source separately from the legacy line. |
| Zilong | The detected opening differed from the legacy text. | Verify which selection line was used. |

The unedited originals are retained. Session restoration maps their old paths to the playable edits. Recognition errors are common for names, effects and stylized voices. No recording is certified spoiler-free, licensed or matched solely on this basis. The individual flags and catalog metadata are in [audio-audit.json](audio-audit.json).
