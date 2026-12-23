# Real skirmish start and production gate

A rules parse, a screenshot or an advancing tick is not by itself a playable skirmish. This opt-in browser check uses the normal Home → Skirmish → Start handlers with a clean, disposable browser profile. No game commands, units or resources are injected after Start.

## Reproduce with an owned Red Alert 2 installation

From `redalert2/`, install the locked dependency set (`bun install --frozen-lockfile`). Start the development server bound **only** to the loopback interface:

```sh
RA2_HTTP=1 bun run dev --host 127.0.0.1 --port 4000 --strictPort
```

In another terminal, also in `redalert2/`:

```sh
PLAYTEST_URL=http://127.0.0.1:4000 \
PLAYTEST_CHROME=/path/to/chromium \
PLAYTEST_RETAIL_DIR='/path/to/your/Red Alert 2 installation' \
  bun scripts/playtest-match.ts
```

The default vanilla source opens only `ra2.mix`, `multi.mix` and `language.mix`, plus the optional base `maps01.mix`, `maps02.mix` and `theme.mix`. It generates a manifest in memory, reads the files in place, and restricts the temporary HTTP source to loopback and the expected page origin. No retail data is copied into the repository, installation or build. Requests to other origins are blocked in this mode. It does **not** expose executables, saved games or other files. The default selection qualifies **vanilla RA2** even if the directory also contains expansion files. The existing externally configured development content source remains supported when `PLAYTEST_RETAIL_DIR` is absent.

The probe must observe a human and an AI, a nonempty world, monotonically advancing sampled ticks, changing fingerprints, and the **same** AI completing both a building and a mobile unit after the first snapshot. Starting forces, deploying an MCV, changing credits and a human's production do not count. Browser exceptions are failures. A failed goal exits nonzero. Default observation is at most 30 × 10 seconds and stops as soon as the criteria are met. `PLAYTEST_SAMPLES` and `PLAYTEST_INTERVAL` adjust those bounds (interval in milliseconds). `PLAYTEST_SCREENSHOT` picks the output PNG; otherwise it is saved in a fresh temporary directory. A screenshot is a debugging aid, not the pass criterion.

## Observations and limits

- On the unpatched default skirmish the official two-player `mp21s2.map` reached the lobby but Start reported a zero-player maximum. The map really has two starts. The engine was interpreting editor campaign flags on multiplayer maps and looking for a campaign home waypoint instead. The engine now honors `[Basic] MultiplayerOnly` without discarding authored houses or suppressing explicit campaign launch checks.
- Replayed from clean storage on Linux/Chromium 159 against owned base-game files with engine `d5ae916`. The same map ran from tick 0 to 942 with 400→403 world objects; the AI deployed its initial MCV (not counted), completed its first new building by tick 572, a second by tick 849 and its first new unit by tick 942. This run did not play through a win or reload a save. Seed, timing and faction can vary; the gate checks behavior, not these exact ticks. One optional pre-import CSF parsing error was logged and did not prevent play.
- An opt-in installed-content regression also checks `mp02t2.map` (two starts) and `mp03t4.map` (four), plus asset-free tests for explicit multiplayer and legacy campaign inputs. Reproduce the archive checks with `RA2_RETAIL_DIR='/path/to/install' bun test src/test/compatibility/VanillaRetailContent.test.ts`.
- This smoke does not play to victory, test multiplayer networking, compare balance to the original executable or prove save/reload fidelity. A mod still needs its own map, economy, triggers, AI and match-result checks; native DLLs are not tested.

## Install an ordinary mod and use it in a real match

Add `PLAYTEST_MOD_FIXTURE=1` to the owned-data command above. The optional test builds its own tiny ZIP: a wrapper folder containing a normal `MODCD.INI` descriptor and an authored `MPBATTLE.INI` override. It contains no original game files. The real Mods screen imports it, its visible list item is double-clicked, and Home is restarted **without** a content parameter before the skirmish is launched. Only the operating system’s file picker is substituted.

The test fails unless both original MCV definitions change to their distinct expected values, a real human-owned MCV spawns with its matching value, and the ordinary AI construction and production gate still passes. A menu that merely labels the mod “installed” cannot pass. Startup now uses the same complete-base test for local and HTTP-served installs; half of one installation plus half of another is never treated as a complete base.

The clean RA2 rule values on the checked installation were Allied/Soviet MCV Strength **1000/1000**. After a cold load with the authored fixture, the live match definitions were **27001/27002**, and the human’s spawned Allied MCV had **27001**. This is a plain, data-only SDK mod on a vanilla map; it is not certification of arbitrary mods, Yuri’s Revenge, native DLL integration or Mental Omega gameplay.

## Qualify original Yuri’s Revenge separately

Set `PLAYTEST_RETAIL_PROFILE=yr` on the owned-data command, pointing to an original RA2+YR installation. All six names are mandatory for this gate: `language.mix`, `multi.mix`, `ra2.mix`, `langmd.mix`, `multimd.mix`, `ra2md.mix`. Only the original optional base archives above and `mapsmd03.mix`, `thememd.mix` are also eligible. The runtime must actually select the YR profile, use the YR engine and resolve the Yuri MCV definition before the same match/AI-production gate can pass. It cannot silently fall back to a vanilla simulation. Invalid profiles and incomplete required sets fail. No third-party archive, native executable or extension DLL is included.

This checks the engine with the game data supplied, not its provenance or exact release patch. For Mental Omega, pin the mod revision, compatible original game build and any required official compatibility fix in a distinct comparison; neither a YR skirmish nor parsing the installed mod proves a playable Mental Omega mission.

Verified independently on owned YR data: `xmp29u2.map`, live profile `yr` / engine `YurisRevenge`, Yuri MCV strength **1000**. From the first observation at tick **33** to **1008**, the world grew from **701** to **704** objects; the same AI completed **two new buildings and one new mobile unit**. No YR campaign, multiplayer, named mod or battle outcome is claimed by this run.
