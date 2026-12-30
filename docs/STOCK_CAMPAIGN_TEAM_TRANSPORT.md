# Ordinary stock solo campaign: explicit team boarding

This is a **bounded ordinary campaign scripting correction**, not full stock
mission, AI, arbitrary transport, native executable, or save-format parity.
FinalAlert2's publicly released official editor
[ScriptTypes.cpp, team mission enum](https://github.com/electronicarts/CNC_TS_and_RA2_Mission_Editor/blob/6abf0f557469baea73079c6bf6550709e2e3584e/MissionEditor/ScriptTypes.cpp#L46-L63)
and [mission help](https://github.com/electronicarts/CNC_TS_and_RA2_Mission_Editor/blob/6abf0f557469baea73079c6bf6550709e2e3584e/MissionEditor/ScriptTypes.cpp#L171-L186)
identify **ScriptType 14** as loading compatible team members into a transport.
This is not trigger action 14 (ChangeHouse). The test inputs and all map
programs below are independently authored, not original mission scripts or
game assets.

## Actual failure and narrow admission

Exact original public source `63a1c93fc97ba80b8a2903eef0110735e477948d`, tree
`53fa7ec2f2ed474d378688cda9e31988f37546c0`. A natural elapsed-time trigger
action 7 creates a conventional VAN (id4, 40 HP, [19,19]) and compatible
MECHANIC (id5, 50 HP, [20,20]) for the same Guard house at tick16. Its authored
program is explicit load `14,0`, waypoint movement, unload retaining the
passenger, change house of the retained passenger, then set the local objective.
The old engine creates both live separate objects but does not admit a
ScriptType program or any entry task. At tick430 the same objects remain in
their unchanged places, hold and load queue empty, no target events, objective
or victory. Desired RED: one failure, 11 controls pass, 47 assertions. The
existing implicit preloaded route independently wins tick183 and plain foot
waypoint route tick129.

The candidate admits one **leading**, nonrepeated `14,0` in an otherwise
supported program, exclusively under the recorded ordinary offline solo
campaign profile already carrying exact `stockTeamObjectiveScripts: true`.
The actual initial formation is exactly one conventional stationary owned
ground Drive vehicle (normal zone, Track/Wheel) and one same-house compatible
ordinary Foot infantry, on real in-bounds ground tile identities, no bridge,
other hold occupant or load request, no special naval/hover/air/gunner/open
transport case. Physical capacity, eligibility and terrain are checked.
It submits the actual existing `EnterTransportTask`, not a fake player
order, manual limbo write, direct load event or teleport. The normal task and
its real inside movement govern admission/queue/physical boarding. The script
waits for the same actual held passenger before advancing. During the scoped
delivery, a lost or unexpectedly separated pair does not satisfy that stage
as a successful arrival; no later objective is manufactured. Existing normal
unloading, retention and ownership transfer execute in the ordinary runner.

Malformed nonzero argument, unknown tail, repeated or nonleading load, multiple
riders, absent carrier, insufficient capacity, unmarked history, Phobos,
NPatch and nonsolo alternate profiles remain held. Prior valid scripts are
unchanged. Other stock script instructions, multi-carrier or complex movement
forms, and actual installed mission coverage remain open; the public editor
documentation is a semantic reference, not a native runtime trace.

## Genuine authored progression and deterministic evidence

| Tick | Actual observed event |
| --- | --- |
| 16 | Real timed reinforcement creates distinct Ground carrier and rider. |
| 17–18 | Actual `EnterTransportTask`, live carrier load queue [5], ordinary approach. |
| 44–45 | Genuine EnterTransport + EnterObject(host4,rider5); exact hold [5], outside world but still the same 50 HP owned limbo passenger, cleared load queue. |
| 148 | Same carrier arrives [24,23] through normal movement, exact held passenger. |
| 209–210 | Genuine LeaveTransport; same 50 HP id5 returns to the world on [23,22] and transfers to the Commander. Host stays in original ownership. |
| 212 | Objective true, actual scripted local victory and next scenario ridge.map. |

The independent actual action 4 CreateTeam case recruits existing preplaced
carrier5 and rider4, without replacement or respawn, and wins tick208. In a
paired authored timer/tag control, actual action32 destroys that real carrier
at tick30 while the rider is approaching. The same rider remains alive in
its original house, no load or victory, no false objective through tick240.
These checks do not claim universal carrier-loss or pathfinding semantics.

A separate genuine recorded player selection action16 (wire `[2,0,0,0]`)
and natural timer produce byte-identical repeated records and equal full
Game/PRNG/actor/team/event rows through all 212 ticks in a live repeat and a
fresh actual record-only ReplayTurnManager viewer (no restored snapshot).
Final hash 3390572035 and PRNG 2562132122. Actual strict cold checkpoints at
tick10 before team creation and at tick45 immediately after **settled**
boarding reproduce every remaining row to victory. A real active approach
checkpoint at tick18 (actual queue[5], unclassified autonomous entry task)
still refuses strict restore before mutation; both omission of script/task
and an actual cold active save are refused. No new generic task codec or
player-origin exception is introduced. Other active boarding, moving/blocked
transport save phases and native save formats remain unqualified.

## Prepared content identity and actual independent old/current runtime

The prior exact launch marker is reused; existing normalization preserves
absence for older unmarked records. The shared ordered compatibility stream
adds `|stock-team-transport-script-v1` before the version bytes. Old and new
same-version executables cannot silently reinterpret a prepared campaign
record; all raw prepared content identities change, while existing coastal
and ordered-LAN suffix meanings are unchanged. The exact historical CRC
vectors remain independently projected, and the new seven expected raw
CRC values are `6fdd76a9,6fdd76a9,5c4651db,f9993d8e,fbd3bbf7,c333a602,eaec02f9`.
Do not treat a save from the earlier executable as cross-build compatible.

Independent actual Chromium 147.0.7727.0 compares exact old and new
production screen/storage/ordinary simulation paths via wholly authored
presentation adapters. Both runtime versions have app version
0.1.0-beta.14 and raw authored map CRC `27e234f`; prepared graph
`c517f9a3` → `d35011e3` (shell `1f20eb11` → `31244897`) exactly matches
independent zlib marker calculations. The old runtime records an actual
partial frontier, save tick10 through tick260 with no objective. The new
runtime records a settled actual boarded save tick45 with real 67 HP id5 in
host hold, followed by actual scripted victory at tick212. Manual Load,
direct GameScreen resume, Replay Selection, direct ReplayScreen and automatic
background admission each succeed on their matching runtime with exact
per-tick continued state; all ten wrong-runtime attempts refuse before
constructing a world or restoring a snapshot. The six genuine OPFS records
retain exact byte SHA-256/header across refusals. Both record-only viewers
match from tick0. Zero unexpected HTTP/socket or page errors. No owner
installation or presentation media used. Focused LAN identity checks are
separate, not real physical LAN or CnCNet compatibility claims.

## Reconciled source and verification

Exact fully tested original candidate `6555afba1e228700374d366d4443a952f84442f4`,
tree `014b6bdfed6b8c84593b9012937089f16366ac0d`: **486 tests passed, zero
failed, 17,782 Bun assertions across 57 disjoint adjacent files**, both
TypeScript checks green and actual old/current Chromium gate green.

Latest incoming static CnCNet reference parent
`e792e2cfd455b53b86cfca203267d67c18924ea4`, tree
`e006144f7f12f78ce2326de84c3693094e01f11a`, touches seven disjoint
source/doc paths. Exact composed qualification
`b134955edb91c3a26be102388d2e8fd9badc9494`, tree
`d3402ad634e34c1d9aa2fb8f0aa3a9f082d76dd5`: all 15 candidate blobs identical,
whole recursive source tree differs from the tested original candidate in
only the seven incoming static paths. Independently compiled browser bundles
differed in an embedded absolute 7z dependency checkout path, so the actual
old/new Chromium qualification was rerun rather than reusing evidence. Both
fresh source-pair gates passed with identical creator states and all 20
admission results; each independently verified its own genuine record bytes.
The combined targeted gate passed **314 tests, zero failures, 15,458 Bun assertions across 33 files**, both TypeScript
checks passed. The new static CnCNet reference scope remains independent and
does not establish live native CnCNet crossplay.

Repeat from `redalert2/` with the frozen Bun lock:
```sh
bun test src/test/campaign/StockTeamTransportScript.test.ts \
  src/test/campaign/StockTeamMoveCell.test.ts \
  src/test/campaign/StockTeamObjectiveScripts.test.ts \
  src/test/game/CampaignTeamScripts.test.ts \
  src/test/game/RetailScriptedTeamAssembly.test.ts
bun run typecheck:entry
bun run typecheck:e2e
```
For the actual current/prior browser gate use two independent exact source
checkouts. Copy only the identical authored test fixture
`scripts/fixtures/stock-team-transport-identity.browser.ts` and authored test
helper `src/test/helpers/StockTeamTransportScript.ts` to the prior checkout.
From its `redalert2/` directory, compile that test-only browser bundle:
```sh
bun -e 'const r=await Bun.build({entrypoints:[process.cwd()+"/scripts/fixtures/stock-team-transport-identity.browser.ts"],target:"browser",define:{"import.meta.env.DEV":"false","__RA2_TAURI_BUILD__":"false"}});if(!r.success)throw Error(r.logs.map(x=>x.message).join("\n"));await Bun.write("/tmp/previous-stock-team.js",r.outputs.find(x=>x.path.endsWith(".js"))!)'
```
From current:
```sh
RA2_CHROMIUM=/path/to/chromium RA2_OLD_CAMPAIGN_BUNDLE=/tmp/previous-stock-team.js \
  bun scripts/qualify-stock-team-transport-identity.ts
```
No prior/current generated browser bundle, game files, original art, music,
owner data or native binaries are published with this source.
