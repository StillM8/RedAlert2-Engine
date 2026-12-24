# Original campaign entry and trigger qualification

These opt-in browser checks run a new game against an existing, owned installation. They do not copy game assets into this repository, run the original executable, or attest to a particular Steam/EA patch level. The SHA-256 values below identify the **scenario bytes actually handed to the game**, not an installer or edition inferred from the name of an archive.

## Reproduce

Use the dependencies and loopback HTTP configuration in [the retail skirmish instructions](RETAIL_SKIRMISH_GATE.md). For example, in `redalert2/`:

```sh
RA2_HTTP=1 bun run dev --host 127.0.0.1 --port 4000 --strictPort
# In a second shell, repeat with PLAYTEST_RETAIL_PROFILE=yr:
PLAYTEST_URL=http://127.0.0.1:4000 PLAYTEST_CHROME=/path/to/chromium \
PLAYTEST_CAMPAIGN=1 PLAYTEST_RETAIL_PROFILE=ra2 \
PLAYTEST_RETAIL_DIR='/path/to/your/owned/install' bun scripts/playtest-match.ts
```

The source only serves explicitly selected game data to the disposable local browser. The check requires the actual campaign selector and its bound controls, the expected local house and live mission, a home waypoint and a version-pinned trigger chain. It does not inject an event, change resources, advance the clock, or assign an outcome. It uses the selector's own handlers and the ordinary local unit-selection path rather than testing mouse hit boxes, keyboard layout, audio or a real GPU.

| Original scenario | Exact scenario SHA-256 | Intended acceptance check |
| --- | --- | --- |
| RA2 Boot Camp, `trn01t.map` | `4dcec9e12f2541e4c15bf1e7da78c6ff74932c794837c35029a02de5bf43cd71` | Before any commands, check the three target-range props still exist with positive health, the final lesson remains disabled, and the late completion message was not shown. Then select the live GI tagged by the tutorial. Observe authored event 33 complete and all three previously disabled follow-ups enabled. |
| YR first Allied mission, `all01umd.map` | `dee38769f2247a85908705486c175ef14a4cf90437899defe7c8b4c0d1c51fb0` | Observe the original opening briefing's two-game-second event 13 enable its initially disabled camera branch. Under a slow render that has missed the pending two-second timer, observe the same before/after transition on the thirty-game-second first-reinforcement timer instead; the gate prints which one ran. No debug command fires the script. |

**Observed engine behavior on this revision family:** In Boot Camp, all three untouched props were still alive and the terminal lesson locked at tick 71; selecting the tagged GI at tick 87 enabled three authored follow-ups. In YR, one run observed the opening briefing go from pending at tick 16 to its camera branch enabled at tick 31. Another run on the final campaign-AI change caught the first reinforcement scheduler pending at tick 36 and its follow-up enabled by tick 465. These are game ticks when the browser observed the conditions, not stopwatch measurements or native comparisons.

### Why these checks exist

Both original files mark multiple houses player-controllable: that is not the same as multiple local humans. The `[Basic] Player` house is authoritative. Campaigns use base/profile rules plus the map; demanding multiplayer mode #0, dispatching a shroud alliance update before shroud creation or indexing a high-numbered campaign waypoint as a skirmish starting slot each previously blocked entry. Boot Camp also attaches its GI selection trigger to another house, so filtering selection by the *trigger owner* silently ignored the human's actual input. Timed event 13 uses in-game seconds; the [FinalAlert mission tutorial](https://downloads.cncnet.org/updates/games/yr/live/Tools/Map%20Editor/FA2SP/Help/content/TUTTRIG3.HTM) illustrates a delay of 30 seconds.

**False completion caught:** With lobby/skirmish bots attached to mission houses, a house that owned only tutorial props resigned on tick 1. The resulting real destruction events fired final objectives before the player had done anything. The engine no longer attaches skirmish bots or their pending commands to a campaign. Authored team, reinforcement, production and trigger systems remain separate; this is not proof of a complete native campaign strategy planner.

The opening checks alone do **not** establish a mission is winnable, that every briefing renders, or that native behavior is identical. The optional full first training mission run is documented below. No original Windows comparison or campaign save/resume round-trip was performed, including restoration of an in-progress timed event. Reproducing the same inputs and timings in a version-matched original install is a separate production-readiness gate.

## Mental Omega 3.3.6

Use the same command with `PLAYTEST_RETAIL_PROFILE=mo-3.3.6` and `PLAYTEST_RETAIL_DIR` pointing at the existing, owned mod installation. The opt-in fixture checks the installer's version locally and only serves a fixed list of required data archives and campaign data. Native mod executables and DLLs are neither mounted nor executed.

The named scenario is **Red Dawn Rising**, `AREDDAWN.MAP`. The effective patch-97 map is 427,052 bytes, SHA-256 `e911e2bde0d52dafa9cf37abae01146752f572734b325519e9fee16aeeb0b182`. An older copy in a lower-priority archive has a different digest and must not pass. The normal campaign catalog contained 101 entries; the player is `UnitedStates House`. The original failure was specific: its map uses NewUrban tile 2342, beyond the 2,109 entries of the YR theater, but inside MO's 2,451-entry theater. The engine now resolves a profile's installed theater override without weakening the unknown-tile check. The other five analogous MO theater names are recognized; only the NewUrban mission was exercised here.

**False defeat caught:** The mission's event-61 conditions ask whether four structures with named INI type IDs no longer exist. All four were present, yet the checkpoint before this fix fired the destruction watcher and its follow-up at tick 0, then carried out the scripted loss at tick 150. Coercing the internal names into numeric indices made each real structure look absent. The corrected lookup accepts both unambiguous names and legacy global numeric indices, checks actual rules identity and preserves owner scope. Unknown or ambiguous IDs are not proof of destruction. The browser gate requires the mission's own localized opening briefing and continuing play beyond the previous early exit; a working tile lookup or a score screen alone cannot pass.

**Corrected browser run:** `UnitedStates House` on the patch-97 scenario with 184 triggers. The mission's own localized `MISSION:RISINGP` briefing reached the HUD at tick 16. At tick 250, the world had 2,703 objects, all four protected structures remained alive and the false-loss follow-up was still disabled. This crosses the previous tick-150 failure without disabling legitimate defeat or modifying any proprietary map.

Scope: a named, already-installed data-only route through this engine; not a Mental Omega installer, complete native Ares/Phobos compatibility, full audio/visual parity, or evidence that every campaign/mission can finish. The mod's [official support notes](https://mentalomega.com/index.php?page=support) describe a compatibility fix for Steam/EA installations. That fix and original executable behavior were not independently verified on the reference installation.

## Authored branching mission and browser save/resume (not a retail completion)

The small **Relay beacon** campaign regression uses its own legal data: two couriers, map-tagged one-shot selection events, a four-second timer, local/global mission flags, a scripted victory, and two different next maps. It does not require original assets. Before the fixes the alternate courier still sent the winner to the primary map; a consumed selection trigger could also make a cold load reject the save as incomplete. For a delayed objective, replaying without the saved condition state could move the victory forward or backward.

Run the acceptance check from `redalert2/`:

```sh
RA2_HTTP=1 bun run dev --host 127.0.0.1
# In another terminal; RA2_CHROMIUM is optional if Playwright's Chromium is installed.
RA2_PLAYTEST_URL=http://127.0.0.1:4000 bun scripts/qualify-branching-campaign.ts
```

The gate clicks a courier; saves at tick 43 using the game's actual checkpoint builder and binary replay format; opens a fresh page; loads from browser file storage; and compares every remaining objective tick to the uninterrupted run. Both routes win at tick 84 and the score screen's **Next Mission** preserves Hard difficulty: the ridge courier launches `ridge.map`, the river courier `river.map`. No external services are needed. The input strip and terrain art are fixtures; the simulation, selection events, campaign result and score routing are production code. This is not a replay of a retail campaign, native executable, or community mod.

Mission variable slots now use the same IDs at write, condition check, save/load and alternate-route lookup. New saves also record condition clocks, sampled random delays without drawing again, destruction counts/latches, ambient threshold crossings and retired one-shot triggers/tags. Older checkpoints without the added fields keep their replay-derived progress; where old data already lost a variable's ID, the loader does not invent a replacement.

One cold-load case is still open: a locally selected, unlogged unit can disable a different one-shot timeout. If replaying the command log without that selection has already fired that timeout, restoring a save that still needs it refuses rather than re-running actions or silently changing the mission. This gate does not establish arbitrary retail-save or cross-version replay-hash compatibility.

## Boot Camp 1: scripted reinforcement, bridge repair and firing range

Run the same RA2 original-data campaign command above with `PLAYTEST_BOOT_CAMP=1` to exercise the whole first training scenario. Use a loopback server without hot module reload if changing any source during tests. The test selects the original GI, issues movement and attacks via the normal replay-recording player command API, and gives a real repair order to the engineer the mission supplies. It does not force a position, spawn a replacement, change a house, write a mission variable, or fabricate a win. It requires a scripted local victory to pass; a generated score screen or the mere disappearance of a prop does not count.

The previous engine spawned both reinforcement units but never ran their team instructions. Even after the GI reached the broken bridge, the transport and engineer remained in their starting house and the player never received the engineer. The fix interprets map/rules ScriptTypes rather than naming this scenario or unit. Supported instructions are move to waypoint (3), unload and retain/release the specified members (8), change house (20), set local variable (39), and flash (50). A program containing unimplemented instructions is not partially run. The transport carries a passenger that fits, travels under normal movement rules and unloads before the authored handoff. The delivered engineer can then be recruited, transferred and sent to repair the original hut. Script position, membership and in-flight movement/unload tasks participate in deterministic state.

The original map used for this gate is identified in the table above. It contains separate teams for transport delivery and engineer transfer; one successful range engagement is not by itself a full-game or original Windows parity result. For the instruction vocabulary see the [CnCNet World-Altering Editor script definitions](https://github.com/CnCNet/WorldAlteringEditor/blob/3c1863d31cde808d34f7db24badc3688868832ae/src/TSMapEditor/Config/Default/ScriptActions.ini).

**Observed completion:** On beta base 23133e9 plus the three owned-data qualification changes (source tree 057f46e8104a1619ad769b9a89bb34cca788ef53), Chromium selected the tagged GI at tick 75, ordered the delivered engineer to repair the bridge at tick 1632, and crossed it at tick 1876. After both rifle targets and the final training tank fell, the authored victory for Player House fired at tick 5701; the mission selected `GDI2A.map` next. No run of the second mission, stock executable combat, native save or whole campaign parity is implied. Observed ticks are not a performance target.
