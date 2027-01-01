# Ordinary YR whole-fee building wrench repair

The pinned community matching retail YR 1.001 CD source reference
([c2166a4](https://github.com/gibbo101/ra2-decomp/tree/c2166a428ebb1393ed1ec78b404eecdb1d9e803d),
target MD5 `937b14db32f07ee47e92a8114ebdbdde`) marks
`BuildingClass::Repair_AI` 0x00450630,
`TechnoTypeClass::Repair_Cost` 0x007120D0,
`TechnoTypeClass::Repair_Step` 0x00712120, and
`BuildingTypeClass::Raw_Cost` 0x0045ED50 as MATCH in its
[progress report](https://github.com/gibbo101/ra2-decomp/blob/c2166a428ebb1393ed1ec78b404eecdb1d9e803d/data/progress.csv).
The source's [building repair](https://github.com/gibbo101/ra2-decomp/blob/c2166a428ebb1393ed1ec78b404eecdb1d9e803d/src/building.cpp)
requires the whole fee before adding the prescribed step and clamps to
full health. Insufficient funds turn repair off instead of consuming
partial money and restoring fractional HP.

The [type-level cost rules](https://github.com/gibbo101/ra2-decomp/blob/c2166a428ebb1393ed1ec78b404eecdb1d9e803d/src/techtype.cpp)
compute the number of steps with integer division, divide the raw
price by that number, apply the repair percentage, and charge at least
one credit. [Special building raw costs](https://github.com/gibbo101/ra2-decomp/blob/c2166a428ebb1393ed1ec78b404eecdb1d9e803d/src/builtype.cpp)
can depend on free units and aircraft prices.

This correction is intentionally limited to conventional paid
human-owned mounted stock YR buildings with known undiscounted
integer price, strength, step, and an unambiguous integer fee under
both ordinary and native-float evaluation. Special free-unit,
refinery, dock, aircraft-pad, upgrade, signed/invalid percentage,
nonintegral prices, explicit pause-on-insufficient-funds, and
non-stock profiles retain prior behavior. The ordinary repair
cadence is deliberately unchanged; native shared frame-clock parity
is not claimed. The existing trait checkpoint schema is unchanged.

In the authored fixture a damaged $230 building has max 100 HP,
step 10, and 25% repair cost. A real normal RepairMode click/action
previously drained the last $1 for 1 HP; the corrected path does not
spend it. With $100, each full $5 pulse now repairs ten HP (rather
than approximately 8.7 HP per pulse). Having $6 yields one step then
cancels at $1; a near-full building pays one full fee and ends
repair at full HP. Recorded actions independently reproduce the
observed per-turn state. A new selected-stock fingerprint prevents
older content from silently loading on the changed simulation.
No installed-native comparison or general repair/AI/crossplay parity
is claimed.
