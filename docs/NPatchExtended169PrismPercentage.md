# NPatch Extended #169 B05: layered global prism percentage

[The maintainer's build #169 manual](https://ppmforums.com/topic-29537/npatch-extended-finally-released/), bug 5, is the reference for retaining a previously supplied prism support percentage when later General sections omit it. This is a gameplay acceptance test, not binary or visual equivalence.

**Reproduction on qualified B31 tree a12c5b8.** The rule loader already preserved or replaced the correct value. The actual support event was dispatched, but just before firing the ordinary beam's provider was discarded: the recheck compared a distance in leptons against a range in tiles. An ordered 40-damage shot therefore did only 40 damage regardless of the parsed global percentage. Six of 20 regression worlds failed; the other 14 were controls. A beam event or parsed value alone was not a sufficient test.

**Correction.** The ordinary implicit General.PrismType connection in the explicit #169 profile now compares distance and range in the same unit at revalidation. An unprofiled match and explicitly configured Ares forwarding at either endpoint retain their prior branch. There is no parser change to percentages, no reinterpretation of Ares range, and no change to the underlying map merge order. B05's candidate edition marker is v31; integrate only after the separate v29 and v30 features, preserving their markers and combined-family regressions.

**Fixture.** Two authored buildings and an opposing 1000-HP gauge. GameFactory applies the base rules, a mod, two additional rule files, and the map. Distinct height, delay and duration fields prove unrelated layers applied. Attack and Stop are actual queued actions; the fixture records target HP, participant IDs, support event, source/target, and a 90-tick post-stop control. With a base pulse of 40, the supported results are:

| Input | Target loses |
|---|---:|
| Base 150%, all later percentages omitted | 100 HP |
| Mod 125%, later omitted | 90 HP |
| Later scenario 75%, map omitted | 70 HP |
| Map replaces earlier layers with 200% | 120 HP |
| Explicitly replaced with 0% | 40 HP, support event still sent |
| Never set, default 100% | 80 HP |
| Provider absent or five tiles away (range four) | 40 HP, no support event |
| Provider exactly four tiles away | 100 HP |
| Explicit type-level Ares forwarding override | unchanged 40 HP in this authored baseline |
| No #169 profile | all 40 HP, unchanged from B31 |

No original artwork, sound, music, executable or maps. Native patched gameplay, stock-client multiplayer, cross-family forwarding networks, save/load of active prism sequences, slope and bridge geometry, and exact original rendering are not qualified here. For isolated tests see `src/test/game/NpatchPrismPercentage.test.ts` and `scripts/qualify-npatch-prism-percentage.ts` in redalert2.
