# Ordinary stock solo campaign: backward waypoint loop

This is a bounded independently authored campaign correction, not installed
RA2/YR mission coverage, arbitrary ScriptType control flow, native timing or
native replay parity. The [official FinalAlert2 editor](https://github.com/electronicarts/CNC_TS_and_RA2_Mission_Editor/blob/6abf0f557469baea73079c6bf6550709e2e3584e/MissionEditor/ScriptTypes.cpp#L163-L171)
identifies **ScriptType 6** as jumping to a script line to make a loop. The
[independent CnCNet WorldAlteringEditor](https://github.com/CnCNet/WorldAlteringEditor/blob/3c1863d31cde808d34f7db24badc3688868832ae/src/TSMapEditor/Config/Default/ScriptActions.ini#L52-L56)
explicitly specifies a one-based line operand. The RA2/YR-specific
[ScriptActions reference](https://modenc.renegadeprojects.com/ScriptTypes/ScriptActions)
corroborates that the zero-based authored key 0 corresponds to operand 1,
and arbitrary preceding lines can be loop targets. The public
[YRpp ScriptType layout](https://github.com/Phobos-developers/YRpp/blob/a0947eee9bea27badca201098fcb0fc9d672289b/ScriptTypeClass.h#L56-L61)
contains a 50-entry script action array; its native line dispatch implementation
is not supplied by this header. These references establish the narrow operand
and control-flow semantics, not original runtime tick behavior. All test maps,
actors, rules and actions below are independently authored, fictional data.

## Actual original failure

Exact beta `d12ab43f18f558e465f925798ca98f47dd6c7961`, tree
`6d2bbe955c717caab4bf83f5b48751f3e2ed84c2`. An ordinary elapsed-time trigger
creates one RUNNER id4 / 60 HP at [19,19] at tick16. Its actual authored
waypoint program is:

```ini
0=3,2
1=3,3
2=3,4
3=6,2
```

Here waypoints 2, 3 and 4 are the distinct actual Ground cells A=[21,20],
B=[24,21], C=[24,24]. A real EnterTile tag at C enables the initially disabled
return-B tag. The mission victory requires that return tag; initial arrival
at B before C cannot win. Before this correction the program was held in its
entirety: at tick380 the same actor was at its original cell, no movement
or entry event, no action record, no flag, no victory. The actual original
regression produced one desired RED and 18 controls passed (102 assertions).

The independent ordinary control without a jump enters A at51, B at112, C
at172. Its genuine recorded player Move at184 returns to B at230, with
actual scripted victory232. The same plain route without that player order
ends at C without return or victory. This establishes that the objective is
not a manufactured outcome.

## Narrow runtime admission

Only an explicitly marked ordinary offline solo campaign with the existing
`stockTeamObjectiveScripts: true` policy, legacy engineer behavior, no selected
Phobos/NPatch and no canonical LAN marker may admit this instruction. The
qualified program comprises real distinct in-bounds Ground waypoint moves and
one **terminal backward jump** to a preceding one-based line, with at least
two distinct repeated movement legs, at most 50 instructions. Authored
numeric keys must be the exact contiguous canonical 0 through N−1; no sparse
or aliased numeric indexing is interpreted after parser compaction. No other
script action is combined in this slice. Zero/negative/self/forward/outside
and one-leg-only targets, duplicate/missing waypoint, noncanonical/unknown
script, mixed unit type and task forces, alternative compatibility contexts
and unmarked historical programs remain held. Legacy programs with no jump
retain their previous handling.

The actual task force has one conventional owned and spawned Ground Foot
infantry with its ordinary locomotor/movement traits, exact single authored
task-force entry and unambiguous house. No transport, vehicle, deployer,
morph, engineer, agent/infiltration, cargo, or other special-unit mission.
Existing `MoveTask` owns physical movement. The script requires its **exact
issued task** and isolated ordinary queue; a natural Finished task, exact
member/destination and settled idle state authorize the next leg. It submits
no duplicate/replacement task after interruption. The terminal jump updates
only the script cursor (`operand − 1`), one instruction per simulation tick.
No fabricated player order, tile entry, event, position or victory is used.
Generic move and player-order semantics are unchanged.

## Actual observed authored progression

| Tick | Actual event or committed state |
| --- | --- |
| 16 | Natural timed reinforcement, same id4 / 60 HP. |
| 51 / 114 / 176 | Real A, B, C EnterTile events by that actor. |
| 177 | Actual C tag sets turnaround flag, enables return-B tag. |
| 188 | Same actor settled idle at C; cursor3, no pending order tick or task. |
| 189 | Only jump: cursor1, still idle at C, no task. |
| 190 | Genuine B-bound MoveTask dispatched, no fabricated player input. |
| 236–238 | Same id4 / 60 HP actually enters B, return flag237, scripted victory238 and next scenario ridge.map. |

The separate `6,1` case naturally revisits A, distinguishing the target
line from `6,2`. A no-victory variant repeats A→B→C→B→C→B through tick390;
actual TAGB and TAGC are each retired once and pending trigger events are
zero. Normal recorded Stop and replacement Move during an active leg abort
autonomous loop ownership without a false objective. Crucially, normal Stop
while the returning B leg is active at198 (after C already armed the return)
leaves the same id4 / 60 HP at [24,23] through318: C flag true, return false,
no second B entry or victory. The separate preplaced/team-recruit control
uses real authored tagged destruction at30 during movement and never
produces a false objective.

Independent same-runtime live repeat and record-only ReplayTurnManager viewer
reproduce every committed Game/PRNG/actor/team/event row through238, with zero
player-order records and byte-identical repeated serialized records. Terminal
world hash 3267884269, PRNG 61765656. Actual strict cold continuation before
team creation (tick10), immediately before the settled jump (188) and after
jump before next dispatch (189) reproduces every remaining row and victory.
An actual in-flight MoveTask at25 (target A, Running state) intentionally
refuses strict restore. The pending autonomous task-origin witness is not a
new generic checkpoint codec. Omitted/tampered script, cursor/order records
and real cold active save are refused before mutation. Other active loop
phases, including a still-active return task at mission end, are not
qualified as strict snapshots. Record-only playback is separately proved.

## Exact graph identity and qualification

The explicit unconditional raw prepared graph marker
`|stock-team-waypoint-loop-script-v1` preserves every preceding marker
meaning, but intentionally changes the current graph identity for all
profiles. This is a compatibility break: no new/old mixed build save, replay
or LAN admission is promised. The independent empty-profile identity moves
from `8290bd48.yr.mod:authored-profile.none` to
`354a0e95.yr.mod:authored-profile.none`; seven independent profile CRC
projections and prior historical vectors pass. GUI and LAN identity tests
cover both matching and mismatching graphs without weakening older checks.

Exact tested operating/source test commit
`0bd7dcaa292538cb4b88235f2801c982c9b72813`, tree
`ac539d0852f22681def0eb18f1a7faeb387535c2`, sole parent beta d12: final affected
source regression **452 tests / 46 files / 18,813 assertions**, zero failures,
entry and e2e TypeScript checks exit0.

Actual independently compiled old/current Chromium 147 OPFS qualification:
same engine version 0.1.0-beta.14 and authored map CRC `8b05dbf9`; prepared raw
`cbf2cfff.yr.mod:none.none` → `f62dc1be.yr.mod:none.none`, shell `b96e3eca` →
`372459f7`, independently confirmed by reversing/reappending version bytes
and the explicit marker. Prior runtime records actual partial380; the new
runtime saves an actual settled id4 at C, cursor3, tick188, and naturally
returns B for real scripted victory238. Browser terminal world 1734510079,
PRNG 1778328016. Only an ordinary unrelated initial CampaignSelection is
recorded; no synthetic loop player order. The actual campaign GameScreen,
manual/direct-load, replay selection/direct viewer and background routes
exercise 20 admissions: 10 wrong-runtime refusals before GameFactory/restore,
10 correct-runtime cold/record-only continuations matching every row. All six
OPFS records' bytes, SHA/header, and action metadata remain unchanged across
cross-runtime refusals; wrong-runtime background marker is cleared. Zero
unexpected HTTP/socket/page-error events. Presentation/terrain are authored
fixture adapters; no original content, audio, native binaries or external
game peers are involved.

Run the focused source checks from `redalert2` with Bun 1.3.10:

```sh
bun test src/test/campaign/StockTeamWaypointLoop.test.ts \
  src/test/compatibility/ExtensionProfileHashMarkers.test.ts
bun run typecheck:entry
bun run typecheck:e2e
```

For the cross-runtime actual authored OPFS gate, compile the same test-only
`stock-team-waypoint-loop-identity.browser.ts` entry in the exact previous
source with frozen dependencies, then execute
`scripts/qualify-stock-team-waypoint-loop-identity.ts` in the new source with
`RA2_OLD_CAMPAIGN_BUNDLE` pointing to that compiled JavaScript and, if needed,
`RA2_CHROMIUM` pointing to a verified Chromium executable. This specifically
qualifies the narrow authored backward waypoint loop, not broad native
campaign scripting, timing or installed-game parity.
