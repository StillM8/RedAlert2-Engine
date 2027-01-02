# Selected stock YR ordinary paid full-magazine aircraft repair

## Source basis and correction

At the community-matched YR1.001 native source pin
[`gibbo101/ra2-decomp@c2166a428ebb1393ed1ec78b404eecdb1d9e803d`](https://github.com/gibbo101/ra2-decomp/tree/c2166a428ebb1393ed1ec78b404eecdb1d9e803d),
the ordinary linked `IsCanUnitReload` building sends reload before repair
([building.cpp 5126–5148](https://github.com/gibbo101/ra2-decomp/blob/c2166a428ebb1393ed1ec78b404eecdb1d9e803d/src/building.cpp#L5126-L5148)).
The aircraft radio handler delegates the normal full-magazine, targetless
reload to its base; the retained-target exception is held
([aircraft.cpp 1988–2001, 2025–2033](https://github.com/gibbo101/ra2-decomp/blob/c2166a428ebb1393ed1ec78b404eecdb1d9e803d/src/aircraft.cpp#L1988-L2001)).
AircraftTypeClass inherits TechnoTypeClass's repair cost/step without an
aircraft-specific override
([airctype.h 13–59](https://github.com/gibbo101/ra2-decomp/blob/c2166a428ebb1393ed1ec78b404eecdb1d9e803d/include/airctype.h#L13-L59)).
The generic native quote uses raw type cost, two integer divisions, then
RepairPercent, minimum fee one
([techtype.cpp 496–499, 568–577](https://github.com/gibbo101/ra2-decomp/blob/c2166a428ebb1393ed1ec78b404eecdb1d9e803d/src/techtype.cpp#L568-L577)).
The generic radio service checks whole available money, spends the fee,
and adds the independent step, clamping at full health
([techno.cpp 1029–1063](https://github.com/gibbo101/ra2-decomp/blob/c2166a428ebb1393ed1ec78b404eecdb1d9e803d/src/techno.cpp#L1029-L1063)).
The FootClass refuses navigation-time repair
([foot.cpp 1864–1866](https://github.com/gibbo101/ra2-decomp/blob/c2166a428ebb1393ed1ec78b404eecdb1d9e803d/src/foot.cpp#L1864-L1866)).
Native defaults are step5/25%/ConditionGreen1
([rules.cpp 730–736](https://github.com/gibbo101/ra2-decomp/blob/c2166a428ebb1393ed1ec78b404eecdb1d9e803d/src/rules.cpp#L730-L736)).
Native available money also includes stored tiberium, so this scope admits
only the proven cash-only player.

The old engine inverted its charged fee back to HP, over- or under-healing,
and sometimes buying a fractional pulse from an insufficient bank. For the
selected exact settled full-magazine route, the whole fee and health step
are independent. An affordable pulse adds the whole step or clamps the
final tail; an insufficient balance changes neither HP nor money.

## Explicit runtime and checkpoint boundary

Only genuinely paid, ordinary mounted stock-YR legacy human aircraft with
canonical raw nominal positive type cost/strength/ammo and a sole fully
paid Ready aircraft queue qualify. The original actual paid factory birth
and physical sole pad slot mint an immutable scalar origin. It is not
inferred from purchase value, preplaced objects, raw rules alone, or a
checkpoint. Owner change, unspawn, teleport and disposal clear it;
ordinary take-off/return keeps it. The existing full-magazine callback
must find the same actor and original same-owner ready powered single pad,
sole physical settled ground berth, full ammunition before the later
reload callback, no target/reservation/movement, exact undiscounted cost
and no storage/special/mixed/alternate route. Partial and last-round
service paths, the existing reload-before-repair admission, clocks, mission,
movement and departure behavior remain unchanged. No native absolute
timing, retained-target, multi-berth or mission parity claim.

The mounted stock content marker is
`yr-ordinary-paid-aircraft-whole-repair-v1`.
Only genuine origins contribute receipt state to the object hash. The
explicit receipt core field is independently replay-verified together with
the complete actor/linked factory/host/owner and relevant occupied cells,
duplicate movement and production envelopes, before either restore.
No generic UnitRepairTrait codec, clock override, invented receipt,
synthetic owner change or new flight-task support is added. Existing
qualified settled save paths continue from independently replayed clocks;
unclassified active flight remains held. The explicit receipt wire can't
be supplied in an unrelated profile, omitted, forged or resolved to a
different object.

## Original authored actual gameplay evidence

The real paid conventional one-pad aircraft launches, receives a real
hostile AA hit, uses ordinary Stop and Dock, and settles at full ammo.
The mounted browser fixture additionally exercises genuine own-force AA
damage through normal player orders, actual map support and loader.

- Default-step raw paid700/max300, genuine 50HP wound: previous first
  +3HP for2, selected +5HP for2. Actual ten whole pulses cost20 instead
  of seventeen old pulses costing34.
- Minimum fee raw paid80/max300: old +15HP for1, selected +5HP for1.
- Real bank1 following paid999/max300 purchase: fee4 means no HP or
  wallet mutation, where the old pulse bought one HP. Zero-funds held.
- Exact funded and two-HP tail, actual discount350/raw700, noncanonical
  raw price, alternate profiles and lower/last-round old behavior have
  genuine held controls. Normal engineer capture of the original pad
  transfers its aircraft, clears the receipt and returns to legacy
  repair. A preplaced ordinary aircraft never acquires paid origin.
- Genuine settled cold saves before pulse, during service and after
  service, ordinary replay and independently replayed forged/refused
  boundaries. No user-owned retail assets, original music, native
  executable, physical-device, full-game or native CnCNet claim.
