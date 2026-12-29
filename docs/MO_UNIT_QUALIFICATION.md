# Mental Omega unit qualification
## Installed multiplayer map identities
The previous MO owned browser source only exposed its campaign catalog. The
separate multiplayer qualification now also exposes the installed
`INI/MentalOmegaMaps.ini` and regular, bounded `.map` files inside
`MapsMO/` to the same ephemeral loopback browser origin. Native libraries,
executables, arbitrary INI files, symbolic links, private configuration,
and unrelated directories remain excluded. The campaign source is unchanged.
An installed map's relative path is its identity: do not substitute another
map with the same basename when a specific catalog entry is missing.
Full-path HTTP and VFS reads preserve a legitimate wrapper directory but reject
a missing path rather than silently substituting a different scenario.

Verify this without original assets:
```sh
cd redalert2
PLAYTEST_CHROME=/path/to/chromium bun scripts/qualify-mo-map-source.ts
bun test src/test/compatibility/PlaytestRetailSource.test.ts \
  src/test/engine/VirtualFileSystem.test.ts src/test/engine/MapList.test.ts \
  src/test/engine/EngineMapList.test.ts
```
The cloud Chromium gate loaded the authored Standard and Special versions of
`Twin Arena.map` through their exact distinct catalog paths, rejected the
missing third path and ambiguous bare HTTP basename, and made no non-loopback
requests or uncaught page errors. The test owns all its synthetic data and does
not make any claim about MO gameplay. The targeted suite passed 40 tests
(239 assertions).

## Owned MO 3.3.6 Knightframe acceptance gate (one actual named skirmish passed)
Use the existing read-only owned installation source. From `redalert2`,
start the local dev server as in [the retail gate](RETAIL_SKIRMISH_GATE.md) and
run:
```sh
PLAYTEST_URL=http://127.0.0.1:4000/ \
PLAYTEST_CHROME=/path/to/chromium \
PLAYTEST_RETAIL_PROFILE=mo-3.3.6 PLAYTEST_MO_UNITS=1 PLAYTEST_NO_AUDIO=1 \
PLAYTEST_MO_MAP=MapsMO/Standard/burningstreets.map \
PLAYTEST_RETAIL_DIR="/path/to/your/owned/Mental Omega" \
bun scripts/playtest-match.ts
```
The gate requires the explicit version manifest, original archives and
multiplayer catalog. It records map digest and loaded rules provenance. The
ordinary skirmish lobby selects Foehn Guild2 and Pacific Front, an easy AI,
10,000 credits, and MCV-only starting options. It requires the actual MO
Knightframe (`KNIGHT`) rule entry, absent from original YR, with authored
strength, cost, primary and occupancy weapon fields. It must be unavailable
before its factory, then become purchasable after the normal player deploys the
MCV and builds/places the power structure and barracks through the normal
sidebar/production/placement commands.

A passing unit must be delivered with a new object ID through the real factory
event with the queue fully paid, have the installed MO archive's original
scene-attached sprite, reach a nearby tile after a real recorded movement
order, and inflict positive health damage attributed to that same actor with
its authored primary weapon. The same AI must have constructed a building and
produced a mobile unit beyond its initial counts. The gate fails closed if
any evidence is missing, including if there is no visible eligible ground
target. It never injects cash, units, shroud visibility, map flags, damage,
state or victory.

For an urban map available from the installed current-mode catalog, set
`PLAYTEST_MO_MAP` to its relative map identity and optionally
`PLAYTEST_MO_GARRISON=1`. The latter additionally requires the produced
Knightframe to enter an actual eligible neutral building via the recorded
Occupy order, with its authored garrison weapon. The map should provide
appropriate reachable targets. No map-specific assets are bundled.

### One actual owner-provided 3.3.6 acceptance run (29 December 2026)

The silent local Chromium qualification completed with exit code **0** on
`MapsMO/Standard/burningstreets.map`, ordinary Standard skirmish, Foehn Guild2
against Pacific Front easy AI, 10,000 credits and MCV-only start. Original
version-pinned content was mounted privately through the test-only loopback
source; native executables and the soundtrack were not retrieved or used.
The loaded map's exact 112,554-byte installed source matched the live lobby
CRC and byte size before its SHA-256 identity was recorded privately. Runtime
`rulesmo.ini` came from `expandmo99.mix`; the base YR registry does not contain
`KNIGHT`. The run used the Deadline8 runtime source at `6723a0ed` plus the
qualification-only provenance, scouting, diagnostic and timing changes. No
simulation, rule, credit, damage, shroud, opponent or victory state was injected.

| Actual live evidence | Observed result |
| --- | --- |
| Unit definition and prerequisite | `KNIGHT`: cost 450, HP 270, `KnightGun`, `UCKnightGun`, prerequisite `FABARR`; unavailable before the factory. |
| Normal deployed Foehn base and Windtrap | Construction yard HP 2500; ordinary `FATRAP` queue Add at tick 510, paid 1200 at 1055, placed at (34,82) at tick 1082; live Windtrap HP 1100, power generated 560. |
| Normal Foehn barracks | `FABARR` available and enabled after the Windtrap; exact ordinary queue Add tick 1239, paid 600 at 1522, placed at (35,85) tick 1536; live barracks HP 900 and InfantryType factory; Knightframe became enabled. |
| Paid named infantry | Exact ordinary human infantry Add tick 1697; partial payment 37/450 tick 1715; actual paid factory delivery tick 1913, new `KNIGHT` object, full 450 paid, production count increased. |
| Original art | Non-placeholder, scene-attached `knight.shp`, 412 frames, 221,843 bytes from installed `expandmo97.mix`. |
| Ordinary movement | Produced actor reached (41,87) at tick 2251, then four actual recorded scout movements towards the known opposing start (no synthetic reveal or hidden-target guidance). |
| Attributed actual combat | Visible eligible `E1` ground target; exact recorded local target order tick 3837, exact same `KnightGun` fire and `KnightSA` damage event tick 4083. Authored base damage 50, target authored `flak_t1` armour, effective Versus 1, integer HP 135 to 85 (50 lost). |
| Same AI production | Pacific AI produced five buildings and 33 mobile units by tick 4227; no premature defeat or terminal event. |
| Isolation | GameMusic module creation disabled by the explicit test-only seam; theme archives excluded, media/audio playback suppressed. Zero attempted off-origin requests or WebSocket connections and zero uncaught page errors were required by the passing runner. |

The first actual run admitted the same map and paid/placed Windtrap, but timed
out before an enabled barracks offer. The diagnostic rerun reproduced the
same authored map and established that the actual barracks was enabled both
before and after Windtrap placement (the latter queue was empty); the exact
ordinary human Add and placement records then qualified both buildings and
the paid infantry. The earlier timeout did not recur and its cause is not
established. No runtime fix is claimed. The added focused evidence tests
exercise project ReplayRecorder wire records and genuine projectile WeaponInfo
attribution (2 tests, 41 assertions). The previous direct-attacker-object
comparison could not recognize the real `WeaponInfo.obj` event; the test now
requires the exact selected live weapon instance, actor, owner, target, order,
fire and integer/clamped HP loss rather than unrelated damage.

Observed wall-clock startup on this specific cloud/headless run was about
225 seconds from application open to live match, including 82 seconds after
match request. Logged sound warm-up took about 0.27 ms, voxel warm-up about
2 ms, and the large texture catalog (1191 buildings, 2458 animations) used
its existing deferred path. These are qualification timing observations, not
a device performance benchmark or evidence of a voxel warm-up bottleneck.
Private screenshot captures showed the original sidebar and cameos but the
camera was not centered on the unit; they are not a visual showcase of the
unit in the viewport and are not bundled.

### Optional ordinary player-camera evidence (not yet run with the owned installation)

The actual named combat run above used direct ordinary action commands and did
not exercise player camera hotkeys. Its private captures showed a predominantly
shrouded viewport with a narrow revealed strip, so scene-attached original art
alone must not be presented as proof that an ordinary player could see the unit.
The read-only source audit confirms that initial `WorldView` pan uses the
assigned starting waypoint through `MapPanningHelper`, while actual edge
scrolling responds to ordinary pointer movement at the canvas edge. An authored
geometry control using the shipping map bounds/isometric camera projects a
similar near-edge start to interior logical pixels (390,345); the same tile at
an ordinary top-scroll limit projects below the viewport (390,841). That is a
plausible explanation, not a reproduced installed-game defect.

Add `PLAYTEST_MO_VIEWPORT=1` to the silent named gate above to attempt the
separate player-facing acceptance. The test moves the real pointer to a
neutral canvas interior before the match, records the first live MCV's
unclamped projection and actual applied/expected camera **before** focus input,
and presses the configured physical CenterBase hotkey. Once the real paid
Knightframe is idle, physical CenterBase and NextObject inputs locate its base
and select/frame the exact produced unit; ordinary arrow-key scrolling moves
the camera, and the actual configured CenterView hotkey must restore the
selected unit's expected applied camera. The actual original sprite and visible
scene chain must be unshrouded and inside the viewport without coordinate
clamping. Ordinary mouse hover/click must pick the same unit. No debug camera
transform, forced selection, shroud bypass, or synthetic state is used. If
`PLAYTEST_PRIVATE_SHOTS` is supplied, captures are taken only after verified
normal input and kept privately. The authored projection and key-binding
controls pass (2 tests, 15 assertions); the optional actual viewport run
remains unqualified until completed and its captures inspected. The earlier
actual named gameplay/HP proof is unchanged.

**Scope:** this is actual installed 3.3.6 gameplay for the named Foehn
Knightframe on one map, not full Mental Omega or original-client/native
parity. Garrison entry/fire, Nanofiber Loom to Kingsframe conversion,
additional factions/units/abilities, later campaign progression, victories,
cold saves, network play, physical device/browser camera interaction and
version comparisons remain separate requirements. The prior Red Dawn Rising
opening evidence is separate.

### Qualification evidence for official map selections
The official catalog can omit the debug handle used for custom-map
imports. The local diagnostic helper distinguishes an actual retained
loaded-map handle from an exact installed map read, and requires the
chosen source to match the live lobby CRC and byte length before hashing
it. Any missing or mismatched source fails the evidence check. The
authored tests cover handle precedence and missing/mismatched results.

This is a qualification-harness correction, not by itself an engine
gameplay result. The separate actual named run above passed. Private
installation manifests, exact map fingerprints, raw logs, screenshots and
owner archive contents remain unbundled.

### Actual Epsilon Archer / Bio Reactor correction (29 December 2026)

For a separate installed 3.3.6 gameplay gate, select
`PLAYTEST_MO_SCENARIO=epsilon-archer-reactor`, keep `PLAYTEST_MO_UNITS=1`,
`PLAYTEST_NO_AUDIO=1` and use the exact installed Standard map above. The
existing default `foehn-knightframe` scenario remains available. The new
scenario selects PsiCorps (Epsilon) against Pacific AI via the normal lobby,
with the same MCV-only start and 10,000 credits. It requires original `HARP`
(Archer) absent from stock YR: cost 200, HP 150, `Longbow`/`UCLongbow`,
`YABRCK` prerequisite; the actual source has `Longbow` damage 55 and warhead
`ARROWWH`. The gate follows the ordinary exact recorded `PCV` deployment,
paid and placed `YAPOWR` and `YABRCK`, prerequisite admission, paid Archer
delivery and installed original scene art.

The actual original `YAPOWR` rule in `expandmo99.mix` has Power 150,
ExtraPower 50, InfantryAbsorb yes, UnitAbsorb no, 5 passengers and HP 750.
The original runtime's legacy `YAPOWR` special case hardcoded +100 per
occupant. The isolated verifier
requires a normal single actor Occupy order into the actual fully paid,
healthy reactor; the same Archer in the real limbo/occupant roster and the
exact owner's power event; a normal DeploySelected evacuation from the same
reactor; the same surviving spawned Archer and recorded evacuation event;
and the exact +50/-50 changes in both the reactor's nominal contribution and
house's live power ledger while drain, health, and other producers remain
unchanged. It fails explicitly after both events if the actual deltas differ.
If the reactor gate passes it continues through real ordinary movement,
legitimate visible-target scouting and attempted attributed `Longbow` damage.
No credit, actor, shroud, damage or other state is injected. No soundtrack
or original media is played or exported.

#### Actual red and corrected positive stage

Both silent local Chromium runs used the exact owner-provided 3.3.6
installation, original installed `MapsMO/Standard/burningstreets.map`
(112,554 bytes, exact live map CRC/length matched the source), real PsiCorps
against Pacific easy AI, 10,000 credits and MCV-only start. The exact
original map and file fingerprints remain private. The baseline runtime was
`da2976c0` plus test-only fixture `994d972`; the corrected candidate was
`85b19bb`. No original data file was changed.

| Genuine observed live milestone | Unchanged runtime | Corrected runtime |
| --- | --- | --- |
| PCV→YACNST (HP 2500) | Exact DeploySelected tick 292; morph 318 | Exact DeploySelected tick 234; morph 260 |
| Paid and placed reactor (cost 600, HP 750) | Add 594; paid 875; placed 905 | Add 511; paid 783; placed 814 |
| Paid and placed barracks (cost 500, HP 900) | Add 1055; paid 1274; placed 1295 | Add 995; paid 1231; placed 1246 |
| Paid HARP (HP 150) | Add 1475; exact paid delivery tick 1530, 200 credits | Add 1445; exact paid delivery tick 1500, 200 credits |
| Original art | `harp.shp`, 638 frames, 216,836 bytes, installed `expandmo95.mix` | Same original non-placeholder scene-attached art and provenance |
| Empty control | House power 210/drain 10, reactor 150 | House power 210/drain 10, reactor 150 |
| Actual Occupy and PowerChange | Order 1744, event 1854; house 310, reactor 250 (**+100**, incorrect) | Order 1685, event 1795; house 260, reactor 200 (**+50**, authored) |
| Actual DeploySelected, BuildingEvacuate and PowerChange | Order/events 1895; house 210, reactor 150 (**−100**, incorrect) | Order/events 1825; house 210, reactor 150 (**−50**, authored) |

In both runs the actual paid Archer was the sole reactor occupant and then
the same live evacuated object. Reactor and Archer HP, other producers and
owner drain were unchanged. The baseline verifier failed exactly on the
observed +100/−100 versus authored +50/−50 discrepancy, with the ordinary
board and exit events already proved. The corrected run **passed the full
reactor lifecycle stage**, then the same paid, evacuated original Archer
reached (32,82) tick 1950 and five additional normal scout waypoints toward
the known opposing start, reaching (72,48) tick 3185. The subsequent strict
combat gate did not find a visible, legitimately attackable ground target
using its exact `Longbow` primary within the bounded scout run, so the overall
runner exited 1; **no attributed Archer combat/AI-production or full match
qualification is claimed**. This does not negate the completed corrected
power and movement receipts. Both runs had no terminal event, zero attempted
off-origin HTTP/WebSocket traffic, zero uncaught page errors and no music
playback; local development HMR remained on the same application origin.

#### Narrow correction and non-regression

Only the existing exact `YAPOWR` BuildingType battery's amount now reads an
explicit own-section positive decimal integer `ExtraPower`. It must fit
signed 32 bits and a safe integer capacity product. Absent, inherited-only,
empty, malformed, fractional, percentage, exponent/hex, zero, negative or
out-of-range fields retain the original +100; the positive battery role,
existing occupancy and capacity, all unrelated building and image aliases,
base/health power calculations and normal order/event paths are unchanged.
There is no change to `PowerTrait`, save/replay schema or checkpoint format.
The actual changed authored amount intentionally changes the simulated
power/hash when occupied; prior occupied mod checkpoints/replays and native
client parity are not requalified.

The unchanged-runtime narrow test run had 3 passing and 2 expected failing
tests against authored +50. The corrected candidate passed **81/81 tests**
(4,213 assertions, 11 files), including the new strict parsing and bounded
explicit-value cases, actual repeated entry/evacuation in asset-free worlds,
identical repeat-run hashes, unchanged no-tag/zero/malformed +100 gameplay
hashes, adjacent garrison/occupancy and power paths. Both entry and e2e
TypeScript checks passed. The authored control is deliberately distinct from
the actual owned-file Chromium evidence above. Garrison weapons, authored
Archer combat, Nanofiber Sync / Kingsframe conversion, full campaigns/matches,
physical devices, native-client interoperability and original soundtrack
remain independent requirements.
