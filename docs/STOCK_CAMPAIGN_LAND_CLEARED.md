# Stock YR campaign Event56: Land Units Destroyed

## Narrow native rule

In the community-matched YR1.001 source at
`gibbo101/ra2-decomp@c2166a428ebb1393ed1ec78b404eecdb1d9e803d`,
`src/tevent.cpp` lines 346–349 compares the native standing ownership
counters: `CurUnits - OwnedNavy` and `CurInfantry` must both be nonpositive.
This is not a destruction-event latch. Event56 is not in the time-based
event list (lines 659–670); Event55 is separately a standing `OwnedNavy`
condition.

`src/house.cpp` lines 3665–3758 distinguish ordinary score-counted tracked
ownership from active map occupancy. Each counted vehicle contributes to
`CurUnits`, but only a naval vehicle with zero maximum passengers is also
in `OwnedNavy`. A conventional positive-capacity naval ferry therefore
blocks the land-clearance objective whether occupied or empty. A surviving
ordinary zero-passenger warship does not. Ordinary tracked ground vehicles
and conventional countable infantry independently prevent the objective.
Ordinary buildings are not units; the native special undeployer condition
is intentionally outside this slice (`src/building.cpp` 8715–8718,
`src/builtype.cpp` 1894–1897 and house tracking above). Aircraft use a separate
native counter, but actual aircraft-bearing houses are held outside this
narrow qualification.

Native infantry init/destruction tracks ownership (`src/infantry.cpp`
202–208 and 247). Absorbed infantry have different counting; building
entry explicitly adjusts ownership (863–879). A normal vehicle passenger
instead enters limbo and attaches to the transporter (892–898), with
active-only tracking removed (`src/techno.cpp` 1385–1430,
`src/house.cpp` 4634–4723; see `src/foot.cpp` 2699–2723 and 3751–3756,
`src/object.cpp` 575–609). This does not decrement native `CurInfantry`.
The new read-only predicate checks such a same-owner genuine settled
ordinary foot passenger against its exact transport and owned indexes;
it does not infer the count from limbo alone.

## Engine scope

Only selected mounted stock legacy YR offline solo campaign, canonical
numeric one-operand Event56, unambiguous actual map country/house and
matched initial authored/live roster. Ordinary score-counted nonmorphing,
nonabsorbing/occupying buildings are ignored; qualified conventional
Track/Normal ground vehicles, Ship/Float/Water surface vessels and
positive-capacity Hover/Amphibious naval ferries count according to their
canonical raw type rules. Conventional live foot infantry and proven
ordinary same-owner settled vehicle-held foot passengers count.
Unsupported/malformed initial ownership, complex cargo, special buildings,
airborne/aircraft, morph/absorb and other content profiles retain existing
behavior; if an admitted roster later becomes unproved the standing
predicate holds false, never invents a zero. No native counter is serialized,
no casualty latch added, and no synthetic unit, order, cost or damage.
Selected false scalar and no event mark are the only valid progress.
Content marker: `yr-stock-campaign-land-cleared-v1`. Other trigger types,
including Event55, and all legacy unselected profiles retain their own
previous behavior.

## Actual authored evidence

The original authored tiny harbor fixture uses normal MapFile production
and typed orders. A paid $100 CUTTER born tick74 destroys PATROL in real
reciprocal combat at182, with a living 300-HP Guard ferry; the old Event56
incorrectly wins183, corrected remains nonterminal600. Empty/warships-only
initial scope correctly ends tick1. Real ground and foot combat deaths
are unchanged at victories75/39. Delayed activation after ground/infantry
deaths and initial-zero correctly reaches scripted victory362; recreated
ground/infantry reinforcements at240 prevent a stale victory at362. Real
same-actor ferry transfer tick165 allows victory167 with a surviving
warship. Paid loaded ferry actual ordinary foot at tick347 and settled
water destination remain counted; real loaded complex vehicle at362 is
held unsupported. Malformed and conflicting owner cases remain legacy;
actual later malformed replacement holds false. See dedicated authored
unit and mounted browser runners for cold replay, mixed identity and
forged progress qualification.

These are bounded original authored engine behavior checks and source
semantics, not a native executable, retail asset, absolute native frame
timing, general campaign parity or CnCNet interoperability claim.
