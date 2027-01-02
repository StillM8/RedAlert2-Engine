# Stock campaign team Spy at Waypoint (ScriptType 15)

The bounded admission is a **single terminal canonical instruction** `0=15,w`
in an explicitly marked, mounted stock Yuri's Revenge offline solo campaign.
It recruits an already-existing, ordinary unarmed conventional Agent + Infiltrate
foot infantry using the existing Action 4 team mechanism. It is not a new
factory demand, generic quarry resolver, disguise/sabotage simulation, or
reinforcement route. The waypoint must resolve to an initially clear whole
ground cell with one exact live hostile ordinary 1x1 Spyable storage building.
Other effect types, mixed/extra occupants, nonterminal programs, unsupported
profiles, and missing or ambiguous members/targets retain their previous hold.

## Native source basis and limits

The pinned community-matched YR source at
[gibbo101/ra2-decomp c2166a4](https://github.com/gibbo101/ra2-decomp/tree/c2166a428ebb1393ed1ec78b404eecdb1d9e803d)
is a reference to the original behavior, not official EA source or evidence of
executing the native game. Relevant files are `team.cpp` (1723–1746: Spy uses
the waypoint's cell object; 1109–1113: capture infantry uses MISSION_CAPTURE;
325–338: empty formerly active team removal), `infatype.cpp` (329, 339, 349:
Infiltrate and Agent), `infantry.cpp` (1208 assigns destination to a Spyable
building; 801–814 calls real Infiltrate and Delete_Me), `building.cpp`
(8612 onwards, 8660–8666: storage fractional credits), and `cell.cpp`
(495 onwards: whole-cell object selection). This narrow route does not claim
the native selector for cells with alternate or multiple objects.

The engine issues its existing valid ordinary `OccupyOrder` and binds only the
real resulting `InfiltrateBuildingTask`. It never directly edits credits or
health, consumes a spy, or grants a synthetic team completion flag. The actual
entry path is retained, including the precise shared ground path-node reservation
made before the actor's current cell reaches the building. Additional occupants
are not accepted. Both actor and target identities, ownership, task isolation,
and current team ownership are checked throughout; invalidation cancels the
ordinary task. If that task still exists after team retirement, strict save
refusal and its deterministic detached identity are retained until actual
settlement. Ordinary manual infiltration tasks are unbound and unchanged.
The preflight rejects offered active/detached state before game construction,
including absent/mismarked identity. No active task serialization is invented.
Content identity adds `yr-stock-campaign-spy-waypoint-v1` to the selected stock
YR profile to prevent mixed interpreter saves and replays.

## Authored gameplay evidence

Original fictional campaign fixtures, no retail content: the previous exact
512e9aff source leaves the single spy idle at [19,19] through t320, $10/$200,
no entry, theft, or mission result. A legitimate old manual Occupy order
enters at t147 and yields $110/$100, then real terminal t148. In the new
automatic route the same actor receives its actual task at t17, enters the
original storage building at t134 (EnterObject, ordinary unspawn, and
BuildingInfiltration; bank $10/$200 to $110/$100), and actual independent
tagged **Spied By** + Money conditions yield t135 victory. The actor leaves the
world/owner through existing ordinary engine unspawn, not a synthetic death.
A separately purchased spy ($100 actual paid factory birth at t74) delivers
normally, recruits by a real tagged selection/Action 4, enters t117, and wins
t118. Actor/target destruction, ownership change, team destroy, normal Stop,
and retarget controls do not award the original objective; legal manual
retarget to a different genuine vault may still perform ordinary theft.

Source tests also exercise genuine detached cancellation, strict checkpoint
refusal, exact initial and settled cold continuation, and independent recorded
player-input replay. The asset-free Chromium qualification uses mounted stock
profile recognition, actual GameLoader and GameScreen, browser OPFS storage,
ReplayScreen, LoadGameScreen, and real ScoreTable, without claiming native
execution, retail mission completion, or general campaign parity.
