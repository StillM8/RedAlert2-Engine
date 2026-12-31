# Ordinary stock solo campaign: team infantry deployment

A **bounded ordinary campaign scripting correction**, not verification of all
stock missions, all deployable troops, native behavior, or installed game
content. The [official FinalAlert2 editor's published team mission support](https://github.com/electronicarts/CNC_TS_and_RA2_Mission_Editor/blob/6abf0f557469baea73079c6bf6550709e2e3584e/MissionEditor/ScriptTypes.cpp#L171-L186)
identifies **ScriptType 9** as deploying deployable team members. The independent
[WorldAlteringEditor ScriptActions reference, lines 77–79](https://github.com/CnCNet/WorldAlteringEditor/blob/3c1863d31cde808d34f7db24badc3688868832ae/src/TSMapEditor/Config/Default/ScriptActions.ini#L77-L79)
identifies the instruction as having no operand. These are semantic editor
references, not native engine execution traces. The program, actors, map and
all gameplay input used below are independently authored fictional fixtures.

## Actual original failure and narrow admission

Exact public predecessor `5ce5d39b7a80114a699ec8be34b33c4da891b877`, tree
`3a8e1abe4d73d72c07220837fb6989576ffc2323`: natural elapsed-time trigger action 7
creates SENTRY id4, 60 HP, [19,19], ordinary Ground Foot deployer, stance 0.
The authored program `3,2;9,0;39,8` is held in full. At tick430 the same
live object remains at [19,19], no script/order/event, target 33 HP and no
objective or victory. Desired original RED: one failure and ten controls pass
(59 assertions). The independent actual ordinary player `DeploySelected`
control after previously supported movement reaches [21,21], changes stance
and weapon, defeats the real target and wins at tick103. Plain movement/flag
control still reaches its destination without falsely winning.

The candidate admits exactly one `9,0` only in the existing explicitly
marked ordinary offline solo campaign (`stockTeamObjectiveScripts: true`,
legacy engineer policy, no Phobos/NPatch or canonical LAN marker). It permits
only preceding supported waypoint/stock-cell moves and subsequent existing
flag/flash instructions. The actual authored task force has one conventional
owned, spawned Ground Foot infantry with a real ordinary deployment trait and
primary/secondary, non-area-fire defensive weapons. Exact one authored house,
task-force entry, owner and tile identities are checked. No vehicle, MCV,
morph, transport, special area-fire/deploy direction, mixed/extra task-force
entry or repeated/other operand is admitted. Complex deploy programs remain
held; previous legacy-supported programs remain unchanged.

An existing `DeployOrder` is issued only after the real preceding movement has
settled at its exact destination. The real `UnitOrderTrait`/`DeployerTrait`
path performs the order and emits the deployment event. No direct stance
write, manufactured event, or fake player-order record is used. The actual
order's same-tick processing receipt and the same surviving member's real
stance must agree before advancing the program. A replacement player deploy,
real Stop, lost member, unexpected move/ownership/limbo state or already
changed stance cannot manufacture the script's objective. No generic deploy,
movement, attack, or player-order behavior is changed.

## Actual authored progression and strict persistence

| Tick | Observed event |
| --- | --- |
| 16 | Actual timed reinforcement produces SENTRY id4, 60 HP, [19,19]. |
| 17–56 | Existing MoveTask and real arrival at [21,21]. Deployment waits for idle. |
| 69–70 | Actual autonomous `DeploySelected` order queued, existing order processes; genuine UnitDeployUndeploy event at70, stance3. |
| 71 | Same id4/60 HP, actual deployed stance and secondary FortifiedProbe; script has not yet set flag. Ordinary recorded local Attack against the real hostile target. |
| 71, 86, 101 | Real secondary WeaponFire and same weapon/actor-attributed 11 HP damage, target 33→22→11→0. |
| 101–103 | Genuine target destruction, both authored flags satisfied, actual scripted victory, next scenario ridge.map. |

The actual record contains only the ordinary attack selection and attack order
at71, not a fake autonomous deploy action. Independent live repeat and
record-only ReplayTurnManager viewer reproduce every committed Game/PRNG row
through 103, and repeated serialized record bytes are equal. Actual strict
cold continuation succeeds before reinforcement at10, deployed but before
flag at71, and settled after flag at72. The pending actual autonomous order
frontier at70 refuses strict restore before mutation; omitted script/order
and actual cold active save are also refused. No new generic active-order/task
codec is claimed. Real player Stop and replacement DeploySelected each enter
the recorded normal action path without advancing the script flag. In the
separate recruited member control, actual authored tagged destruction at30
while moving prevents deployment and false victory. Malformed arguments,
unknown/repeated script, no-deployer, multi/malformed task force, area/morph,
post-deploy movement, historical unmarked, Phobos, NPatch and nonsolo lanes
remain held.

## Compatibility and exact qualification

The explicit unconditional prepared graph marker
`|stock-team-infantry-deploy-script-v1` keeps all prior marker meanings and
historical CRC projections unchanged; it intentionally changes the current raw
content identity even for other profiles. Old/new records and mixed-build
LAN peers are **not** compatible. The independent empty-profile raw vector
`6fdd76a9` → `8290bd48` and the full seven historical/profile vectors are
verified. GUI and LAN identity controls retain the strict rejection paths.

Frozen exact source `55c8e0a10a36c9e305aabd6e31a1219281909025`, tree
`526c347baad410bdb9701992dedaa02860422ee2`: asset-free 464 tests / 18,181
assertions / 46 files, zero failures; both entry and e2e TypeScript checks
exit0. Reconciled production/test-only source `2395ae05342d86870e29fb8a963ebbb5336004a2`,
tree `2618c71db4a6816730593f2b27152b4f78eb44c1`, parent
`246896d5aaaa73a9047ffc1218517ca250903dc9`: all 14 operating/test source
blobs identical, only the eight separately added offline native diagnostic
paths differ from the frozen source. Combined targeted 169 tests / 12,351
assertions / 13 files, zero failures, both TypeScript checks exit0.

Both exact previous/current authored Chromium 147 qualification pairs were
actually exercised. Same engine version 0.1.0-beta.14 and exact authored map
CRC `1c268a4`; prepared raw identity `d35011e3.yr.mod:none.none` →
`cbf2cfff.yr.mod:none.none`, shell `31244897` → `b96e3eca`, independently
confirmed by reversing/reappending the final version bytes and marker.
The prior runtime is genuinely partial at260; the new runtime saves the
same real deployed actor at71 (before the flag), accepts the ordinary attack
through the genuine action queue, and ends with actual scripted victory103,
world hash 693041252, PRNG 3663915369. Each exact pair tested 20 production
manual-load/direct-load/ReplaySel/direct-viewer/background route admissions:
10 cross-runtime refusals before GameFactory construction/restore, 10
matching cold/record-only continuations with equal committed rows. All six
actual OPFS records' bytes, SHA/header and action metadata remain unchanged
across the refusals. Wrong-runtime background mismatch clears the marker.
No unexpected HTTP/socket/page-error events. Presentation/terrain are authored
fixture adapters, not installed-game rendering. No original game data,
music, native binaries or external peers are involved.

Reproduce the source checks in `redalert2` using Bun 1.3.10:

```sh
bun test src/test/campaign/StockTeamDeployScript.test.ts \
  src/test/compatibility/ExtensionProfileHashMarkers.test.ts
bun run typecheck:entry
bun run typecheck:e2e
```

For cross-runtime OPFS qualification, compile the same test-only
`stock-team-infantry-deploy-identity.browser.ts` entry in the exact previous
source with its frozen dependencies and run
`scripts/qualify-stock-team-infantry-deploy-identity.ts` in the new source with
`RA2_OLD_CAMPAIGN_BUNDLE` pointing to that JavaScript and, if needed,
`RA2_CHROMIUM` pointing to a verified Chromium executable. This is an authored
campaign and identity gate, not installed RA2/YR/MO/native crossplay parity.
