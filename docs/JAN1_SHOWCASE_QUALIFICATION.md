# January 1 desktop prototype: showcase qualification

**Prototype, not a full game release or a stock-client replacement.** This is
an engine-only browser package that runs against each player's own lawful,
matching game installation. The evidence below distinguishes actual installed
content from authored test content and from work that is still unqualified.

The packaged Deadline9 reference is source commit
`a952af9c945c5be8839349846c2af887a06bdccd`, tree
`176f2a3103665bc82b39eb5c2517f13930fc2850`. The independent YR playtest
ran the local `d863ef6` commit with the **same tree**. Earlier named gates
retain their original runtime identity; later documentation does not make
an older run a new exact-build qualification.

## What can be demonstrated honestly

| Area | Observed result | Boundary |
| --- | --- | --- |
| Original RA2, human economy | **Actual installed content, partial core gate.** Ordinary MCV deployment, four paid buildings (power, barracks, refinery, war factory), real ore delivery and bank increase, paid infantry and tank delivery. | The first repair probe misattributed a real damage event; the corrected RA2 paid repair/outcome rerun is not established. [Core economy](RETAIL_CORE_ECONOMY.md#observed-owned-ra2-evidence-runtime-a150acf). |
| Original Yuri's Revenge, human economy/combat | **Actual installed content, completed named core gate.** Normal lobby on a stock map, MCV deployment and four paid buildings, ore payout, paid infantry and tank, attributable weapon hit (yard HP 1000 → 961), paid repair (961 → 987), and five ordinary building sales leading to genuine local defeat and the score screen. | One controlled match, with a sale-driven defeat rather than a military victory over the AI. Not all units, maps, campaigns or native timing. [Completed YR rerun](RETAIL_CORE_ECONOMY.md#completed-owned-yr-rerun-exact-deadline9-runtime). |
| Mental Omega 3.3.6, named skirmish | **Actual version-pinned installed content, completed named unit gate.** Foehn vs Pacific Front on Burning Streets: normal deployed base, paid Windtrap and barracks, paid Knightframe, original scene-attached sprite, ordinary movement/scouting, 50 HP attributed weapon hit, and same AI's new buildings/mobile units. | One named match/unit, not every faction, mod feature or installed artwork. Garrison, conversion, victory, cold save, multiplayer and native mod parity are separate. [MO gate](MO_UNIT_QUALIFICATION.md#owned-mo-336-knightframe-acceptance-gate-one-actual-named-skirmish-passed). |
| Land/naval/air and armor (authored content) | **Authored two-browser LAN fixture, completed match.** Eight independently paid deliveries across infantry, land vehicles, naval and aircraft; armor-dependent HP loss, land/naval and air/ground/air damage, vessel dock repair, aircraft docking, an actual winner and defeated player. | This proves representative engine mechanisms using original test-authored content, not all installed stock or MO units. [Mixed-force gate](LAN_MIXED_FORCE_ACCEPTANCE.md). |
| Original RA2 coastal air/naval | **Actual installed content, completed named coastal gate.** American airport and paid Orca, three ordinary airborne scout moves and real airport return; paid shipyard on a water foundation, two paid Destroyers, normal water movement, attributed 36 HP controlled friendly force-fire and paid dock repair from 564 to full 600 HP (five pulses, ten credits). | No eligible visible hostile contact or actual air strike in this selected match. Controlled friendly-fire is not hostile naval combat. No all-unit or native parity claim. [Actual coastal result](RETAIL_COASTAL_NAVAL_AIR.md). |
| Project-to-project local network (authored content) | **Real loopback WebSocket relay, complete authored match.** Two independent browser contexts, same selected map, ordinary inputs; all 1,587 authoritative per-tick hashes agreed through the match outcome. | Two independent browsers on one host, not two separately owned physical devices or a finished stock-content match. [Relay operation](LAN_LOCAL_RELAY.md), [mixed-force result](LAN_MIXED_FORCE_ACCEPTANCE.md#reproduced-desktop-browser-result). |
| Project-to-project local network (original RA2 content) | **Actual installed content, live two-human partial gate.** Both independent clients resolved the same official `mp21s2` map and content identity, joined the real local relay, loaded separate GameScreens and deployed original MCVs. Six committed gameplay records agreed on both sides; each paid 551 of 800 credits for the power plant before the inherited 180-second wall-time limit (natural ticks 365/366). | No completed paid plant, ordinary move, common replay-hash receipt, or entire stock match from this run. Slow software rendering exceeded a harness wait; no memory abort. Physical devices and native CnCNet crossplay remain unverified. [Actual stock LAN evidence](OWNED_STOCK_LAN_PARTIAL_91D8CE28.md). |
| Campaign, save and replay | **Earlier separately observed installed milestones** include RA2 Boot Camp completion, YR opening, MO Red Dawn Rising opening, and stock skirmish save/restore/defeat and YR held paid queue restore. Authored branching/win/save fixtures also exist. | Not a complete retail/MO campaign played from start to finish, native save interchange, or a new run on the packaged revision. [Campaign gate](RETAIL_CAMPAIGN_GATE.md), [skirmish/save gate](RETAIL_SKIRMISH_GATE.md). |
| Portable package and build identity | **Engine-only package built and checked** on exact Deadline9 public source: production build, known-asset-path staging check, extracted package checksums, 59 launcher/package Python tests, and extracted relay CLI admission/forwarding/foreign-Origin rejection/clean shutdown. | These package/transport checks are not a packaged actual-content two-device gameplay receipt. No originals are bundled, no public distribution or rights clearance is implied. [Portable package](PROTOTYPE_PORTABLE.md). |
| CnCNet/native platforms | Offline launch/recording/trace checks and local transport work exist. A selected actual CnCNet single-player launch/map pair cannot establish multiplayer peer parity; it is correctly rejected as a multiplayer manifest. | **No stock CnCNet cross-play, public matchmaking, official-compatible lobby, complete native Windows/macOS/Android/iOS gameplay, or physical-device install qualification.** [CnCNet boundary](CnCNetCrossplay.md), [native Mac evidence](MACOS_ARM64_PLAYER_RELEASE.md). |

The new installed-content gameplay probes suppressed music/media/audio and
required bounded local data access. They do not establish soundtrack or audio
behavior. The game files, user launch data, screenshots and private recordings
are not part of this evidence document or the distributable ZIP.

An authored paid-production regression also reproduced a stale infantry
delivery target after a legal late structure placement blocked the factory's
cached exit. The scoped retry recovery delivered the same paid members without
teleportation or duplication, with normal delivery controls retaining their
sampled hashes. This is not proof that the separate preplaced-blocker stall
observed in an actual stock map has been fixed.

## Operator checklist (two desktop players)

1. Give both testers the **same** engine-only ZIP and its SHA-256. Verify the
   exact printed source SHA from each launcher, not the shared beta label.
   For the packaged Deadline9 reference, the ZIP SHA-256 is
   `ae3a20073cde6cc1b78e98785cc8830ee5d540e14ed2b6a930f820ceeb72335d`.
   If a newer ZIP is supplied, use its own manifest and checksum instead.
2. On each computer extract the entire package and run its launcher
   (`Start-Prototype.cmd` on Windows, `Start-Prototype.sh` on Linux/macOS).
   Keep the terminal open. Each opens its **own** `http://127.0.0.1:4000/`
   in a normal desktop Chromium browser. Bun 1.3.10 is recommended for the
   relay; the static launcher also supports an installed Node 18+ runtime.
3. Each tester imports their own complete matching game folder in the normal
   **Select folder…** path (RA2, RA2+YR, or already-patched YR+MO), or uses
   the complete local data-only mod archive flow described in the package.
   Test a local skirmish first. Allow the large MO import/startup to finish;
   a previously observed headless run took minutes, not a device benchmark.
4. For two devices on a trusted private LAN, the host starts the package's
   actual relay in a second terminal:
   `bun lan-relay.ts --listen <host-private-IPv4> --port 4001`.
   The host alone uses the host code. The guest only uses the guest code.
   Never port-forward, share the host code, expose the game data publicly,
   or disable content/build/security checks.
5. Host enters **LAN → Create Room → choose map → Local Relay** and connects
   with the host code; only then does the guest connect from **LAN → Local
   Relay** on their own launcher. Verify map, slots, teams and readiness;
   Start only after both clients are admitted with matching content. The
   [full rehearsal](PROTOTYPE_PORTABLE.md#two-device-rehearsal-jan-1) explains
   firewall, client-isolation and browser-permission troubleshooting.
6. Exercise ordinary selection/movement and queues from both sides; verify
   actual paid completion and delivery, then damage/repair/end outcome as
   the chosen map permits. Record whether each step really happened on both
   clients. Stop/restart the transient relay for a new room. Do not call a
   lobby connection an actual finished match or the authored LAN arena a
   stock-content match.

If the network path fails, first demonstrate the already-qualified local
skirmish milestones on each desktop independently. Record the specific
failure (import, identity mismatch, lobby, start, order, factory, outcome or
presentation); keep the tester's installation/logs private, and do not bypass
a failed gate. Later qualification should complete the actual matching owned-content
LAN movement/checkpoint and production gate, hostile naval and air combat, additional MO faction
and unit cases, and a separate physical/native or consenting stock-client
rehearsal rather than broaden the claims above.
