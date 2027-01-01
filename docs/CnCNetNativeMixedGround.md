# Strict recorded mixed ordinary structures and one foot mover (offline only)

Adds a distinct bounded local projection for the pinned public c69d7d7
YRRP v1 writer and YRpp 5118a57 source contract. See
[baseline and exact source provenance](CnCNetNativeMixedGroundBaseline.md).
It neither changes existing production-only and loose inspector behavior
nor interprets arbitrary events or contacts CnCNet, loads a native game,
or schedules a stock/mixed-engine session.

Use the complete authored/native-format recording, exact effective generated
map bytes, and independently observed identity manifest:

```sh
bun scripts/qualify-cncnet-replay.ts native-mixed-ground-plan match.yrrp bindings.json generated-spawnmap.ini
```

The CLI prints only bound evidence (no project engine action bytes and no
loaded-world proof). Its manifest `ra2-native-mixed-ordinary-ground-1`
retains all ordinary production identity fields (see
[production](CnCNetNativeProduction.md)) and adds:
- `projectStart`: independently witnessed numeric project GameFactory id
  and seed sequence, next-object counter and project initial deterministic
  hash; distinct from the recorded native full startup. This hash includes
  the project's own PRNG state, not a claim of native RNG or CRC equality.
- `objects`: exactly one independently identified already-existing ordinary
  unarmed foot infantry, native RTTI 52/handle, exact project ID, rules name,
  canonical player name, startup cell and `ordinaryGroundInfantry:true`.
  A native generic handle does not identify a project object's index;
  no numeric inference or native identity authentication is provided.
- `groundCells`: explicit separately witnessed ordinary Move destinations
  (distinct from any declared placement cell). Both coordinate domains are
  bounded. Native cell TargetClass is X+1000Y, not engine tile stride or
  a native building heap index.

The complete strict mixed mode retains all the ordinary strict production
bounds, including clean recording from frame0 to header last frame, the
full matching native recordedStart, exact map bytes and ordinary Battle launch roster,
one zero-delta event/frame, at most 1024 events, no dropped house,
unknown/lifecycle/side-channel/selection-trigger blocks, changing or later
speed blocks and no partial plan. As in strict production, one exact
single-byte frame-zero tag4 matching the valid native header speed is
a redundant startup observation, not a timing conversion. Duplicates,
malformed or contradictory values and every later tag4 remain held. The only allowed event types are land BuildingType
Produce/Place and standard MEGAMISSION Move=2 with empty Target/Follow,
planning0, explicit Cell destination and mapped generic handle. Must
contain both production and movement. Formation, attack/stop/queued or
planned mission, other event, missing/ambiguous identity, foreign owner's
Move, mismatched start/map/type/cell and all unknown variants are held.
A no-ticket or illegal ordinary Place is still an ordinary input; normal
project actions, not the binder, decide payment and actual placement rules.

The separate loaded-world preparation seam verifies fresh actual ordinary
human Battle project configuration, production types/cells, exact
independent project startup witness, owner and actual starting object
identity/name/cell, live idle ordinary selectable unarmed infantry
(Walk/Foot/Infantry locomotion, nontrainable, not engineer, CanDrive or
VehicleThief, deployer, transport,
air/naval, disguising, harvester or extension role), actual flat z0,
nonbridge, positive foot-passable ground startup/destinations. Holds actual
authored map triggers/tags, enabled crates and superweapons, special movers,
ramps/bridges/elevation at declared endpoints, armed/foreign or unknown movers.
No guarantee about intermediate path geometry or native pathfinding is made. The caller independently
constructs the actual fresh world from those supplied exact generated map
bytes and its independently established rules. The supplied map is compared
byte-for-byte; the world state/hash and live object/cell checks are
additional project-side evidence, not a duplicate raw-byte map receipt.
No bytes are exposed by the preparation seam until every tape, binding and
actual world check has passed. It then uses the existing project production
action layout or ordinary singleton SelectUnits + explicit unqueued
ground Move. It returns an offline plan/action array only; it applies no
actions and does not expose native event scheduling as project timing.

## Actual authored qualification target

```sh
bun test src/test/network/CnCNetNativeMixedGroundBaseline.test.ts src/test/network/CnCNetNativeMixedGroundPlan.test.ts
```

Ten writer-authored tapes are regenerated from the independently pinned
public writer with `python3 scripts/fixtures/emit-yrrp-mixed-ground.py
/path/to/pinned/spawner` (compiles only public writer methods and an authored
driver, not a game executable). The two supported tapes retain actual
normal ordinary ActionsApi/LAN/cold project replay oracle observations,
including Blue SCOUT#3 to [23,22] then [22,22], two untouched decoys,
PLANT heap42 → engine type1, fully paid $120 held Ready, placement t120 at
[19,22], credits880, and independent premature/no-ticket/occupied controls.
Foreign owner and all unsupported authored tapes are whole-plan negatives.
Other independently authored malformed reader/binding cases and actual
loaded world identity/role negatives exercise fail-closed validation.
Direct CanDrive=yes and VehicleThief=yes are separately parsed active
Ares roles that can share the same actual initial project hash as an
ordinary unarmed mover. They are explicitly held before any project
action bytes are returned; explicit disabled roles remain admissible.

No actual native IDs, native game replay or state timing, bridge/air/naval
or general orders, stock native simulation/RNG parity, active-projectile
saves or public/consenting mixed-client transport have been qualified.
