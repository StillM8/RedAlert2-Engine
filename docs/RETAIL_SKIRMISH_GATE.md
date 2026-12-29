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

Add `PLAYTEST_MOD_FIXTURE=1` to the owned-data command above. The optional test builds a ZIP **in the disposable local browser**. A wrapper folder contains a normal `MODCD.INI`, authored combat-vehicle strength overrides, ordinary campaign-client metadata, and the exact `bus.vxl` and `bus.hva` from the player’s own mounted install under each original MCV art name. Only the test recipe ships; no original asset or generated ZIP leaves the browser. The real Mods screen imports it, its visible list item is double-clicked, and Home is restarted **without** a content parameter before the skirmish is launched. Only the operating system’s file picker is substituted.

The gate checks the original MCV definitions change to their distinct expected values, a real human-owned MCV spawns with its matching value, and the ordinary AI construction and production gate still passes. It also checks both winning art resources against their donor bytes and the actual scene-attached model geometry against the donor section; a filename-only or placeholder success does not count. A menu that merely labels the mod “installed” cannot pass. Startup now uses the same complete-base test for local and HTTP-served installs; half of one installation plus half of another is never treated as a complete base.

The clean RA2 rule values on the checked installation were Allied/Soviet MCV Strength **1000/1000**. After a cold load with the authored fixture, the live match definitions were **27001/27002**, and the human’s spawned Allied MCV had **27001**. In the separate owned RA2 visual run on `mp21s2.map`, the stock Allied and Soviet bodies had 21,119 and 19,426 voxels respectively. The live Allied renderer instead used the original **SCHOOL BUS** section: 6,786 voxels, 16,074 mesh position vertices. Both loose files won over `local.mix`; the AI completed two buildings and one mobile unit. The test can also target YR with `PLAYTEST_RETAIL_PROFILE=yr`; do not infer a YR *modded-art* pass from the prior YR stock skirmish. This is a plain, data-only SDK mod on a vanilla map; it is not certification of arbitrary mods, Yuri’s Revenge, native DLL integration or Mental Omega gameplay.

## Qualify original Yuri’s Revenge separately

Set `PLAYTEST_RETAIL_PROFILE=yr` on the owned-data command, pointing to an original RA2+YR installation. All six names are mandatory for this gate: `language.mix`, `multi.mix`, `ra2.mix`, `langmd.mix`, `multimd.mix`, `ra2md.mix`. Only the original optional base archives above and `mapsmd03.mix`, `thememd.mix` are also eligible. The runtime must actually select the YR profile, use the YR engine and resolve the Yuri MCV definition before the same match/AI-production gate can pass. It cannot silently fall back to a vanilla simulation. Invalid profiles and incomplete required sets fail. No third-party archive, native executable or extension DLL is included.

This checks the engine with the game data supplied, not its provenance or exact release patch. For Mental Omega, pin the mod revision, compatible original game build and any required official compatibility fix in a distinct comparison; neither a YR skirmish nor parsing the installed mod proves a playable Mental Omega mission.

Verified independently on owned YR data: `xmp29u2.map`, live profile `yr` / engine `YurisRevenge`, Yuri MCV strength **1000**. From the first observation at tick **33** to **1008**, the world grew from **701** to **704** objects; the same AI completed **two new buildings and one new mobile unit**. No YR campaign, multiplayer, named mod or battle outcome is claimed by this run.

## Save, cold resume and match outcome (separate opt-in)

Set `PLAYTEST_SAVE_OUTCOME=1` with the same explicitly owned data and clean browser setup. This is a **different criterion** from passive observation of AI production. It uses a two-player short game, selects and deploys the human MCV via its ordinary player order, invokes **Save Game**, quits, reopens the actual persisted item via **Home → Load Game**, and sells the restored construction yard via the game's normal Sell action. With no other significant human asset, the expected real result is a **local defeat**, not a victory. Merely reaching Score by choosing Quit does not satisfy the outcome gate.

The restored match must agree with the on-disk checkpoint about the match and content identity, map, slot, human funds, construction yard, ownership and tile. The saved mobile-to-building order and the post-load sale must be recorded; the game must reach Ended and Score with the same surviving opponent. A new ordinary skirmish started at tick zero cannot substitute for reading the save. This checks the **engine's own** replay-backed save format, not importing or exporting the original game’s `.sav` files.

Large JSON snapshot sections now use a versioned 32-bit byte length where necessary. The older small valid v1–v3 layouts remain readable. Earlier builds could lose a 65,536-byte block or truncate a 70,000-byte block before JSON parsing. Only the format changed: no original game assets or native plugins are required for the boundary regressions.

Verified on owned vanilla `mp21s2.map`: the real manual checkpoint held the human Soviet construction yard (`NACNST`, object 691, human slot 0, tile 66/80) and **10,000 credits** at tick **107**. After closing the original match and a cold reload, Load Game restored those exact values at tick **107**. A normal Sell on the restored yard ended the match at tick **172** with local defeat, AI slot 1 surviving, and the actual Score screen. No debug victory, object destruction, or forced end was used. The optional startup locale also stopped logging the spurious HTML-as-CSF parsing error during both boots of this check.

### Hold a paid Yuri production queue across save and reload

Run the Vite dev server locally, then in `redalert2`:
```sh
PLAYTEST_URL=http://127.0.0.1:4000/ PLAYTEST_RETAIL_DIR="/path/to/owned/install" \
PLAYTEST_RETAIL_PROFILE=yr PLAYTEST_STOCK_YR=1 PLAYTEST_SAVE_PRODUCTION=1 bun scripts/playtest-match.ts
```

The fixture uses the original **The Alamo (2)** map, the ordinary skirmish lobby callbacks,
Yuri at start 1, an Easy American opponent at start 2, $10,000, and zero extra units.
It deploys the player's MCV, left-clicks the sidebar Bio Reactor and right-clicks to
hold it **after** part has been paid. A real manual save is cold-loaded; every field of
the held queue (including fractional production credit), the yard location, and player
funds must match before resuming. Another sidebar click must finish the paid building.
Selling the player's sole yard must end at the normal local-defeat score screen. This
does not validate stock save-file interchange. `PLAYTEST_PRIVATE_SHOTS` may name an
existing private folder for local lobby, yard and held-queue screenshots; never publish
owned artwork or redistribute the installation.

**Evidence, 0431f7d (with the test harness only):** a $600 YAPOWR was held at 16.83%,
$101 paid; exact save and resumed tick 906, $9,899 remaining. It completed at tick 1276
with $9,400 remaining. The sale ended the game at tick 1332, with the AI the sole survivor.
These ticks are observations for this run, not timing-parity criteria.

**Original comparison:** an independently run original Westwood Yuri’s Revenge **1.001**
(`RA2MD.exe` / `gamemd.exe`, not a spawner) displayed Single Player → Skirmish, The
Alamo, both selected factions/starts and the matching economy. In a fresh profile it
offered **10** starting units; the replacement offered **0** before matching settings.
Native lobby game speed showed **5** (its INI stored 1); the replacement default was 1
on its own lobby slider. This is a UI comparison, not proof that default tick rates differ.
The original entered its match loading screen. The isolated Linux/Wine graphics backend
then presented a black surface; another renderer could not present to that isolated
display. Original in-match input, AI, construction timing and win/loss are **not**
compared. A repeat on supported native Windows graphics is still required. No seed
was selectable in the original lobby, and no public CnCNet traffic or mod DLL was used.

**Default discrepancy fixed:** the bundled override forced zero troops/no crates/no
superweapons regardless of what the original or mod rules specified. That override
is gone. The original YR INI encodes speed 1 for the visible speed 5; this inversion
now happens when reading the INI only, never on a saved preference. A fresh, owned YR
Chromium lobby displayed **10, 5, $10,000, crates on, superweapons on** before the
matched scenario selected zero extra units. On this rerun the live $600 Bio Reactor
was held at 17.5% ($105 paid); the save at tick 1098 restored that exact held queue
and $9,895. Resuming finished at tick 1535 with $9,400; sale produced local defeat
at tick 1602. Saving is independent of the time taken to repaint the load UI.

**What the two lobbies visibly shared and did not share:** Both displayed The Alamo's road pattern and both player starts in the right-hand preview. The observed original YR 1.001 screen (1024×768) had a purple parachute backdrop; the browser's 800×600 menu centered in a 1280×720 window had a red map backdrop. Resolution and possible menu-background variation were not controlled, so this comparison does not identify which original image should be used in every configuration. The browser also exposed Upload AI Bot, Destroyable Bridges, Multi Engineer and No Dog Engineer Kills, which were not visible in that stock lobby. These are presentation differences, not reasons to disable mod-defined rules. The stock image and owned game files are not part of this repository.

**Subsequent matched run on beta base 23133e9 plus the three owned-data changes**, runtime tree `057f46e8104a1619ad769b9a89bb34cca788ef53`: the initial browser defaults matched the original's 10 units, speed 5, $10,000, crates on and supers on. After explicitly matching the MCV-only scenario, yard #936 at (51,96) held `YAPOWR` 13.83% complete, $83 paid, $9,917 remaining. The manual save and cold restore both showed tick 411. Resuming completed the $600 reactor at tick 794, and normal HUD sale of the yard produced the local-defeat score at tick 859. These are actual browser outcomes; the original Windows battle's timing and outcome remain unmeasured.
