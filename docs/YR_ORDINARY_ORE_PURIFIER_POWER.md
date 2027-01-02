# Selected ordinary YR ore purifier low-power payout

The selected mounted stock YR profile retains its existing ordinary harvester
unload cadence and formula. One bounded omitted standing purifier count is
restored before the existing bonus multiplication, when the genuine
conventional human harvester unload is fully settled at its same-owner ordinary
one-slot refinery and the only current same-owner purifier is an authoritative
live Ready 1x1 building with canonical `OrePurifier=yes` and `Powered=yes`.
The provider is normally turned on but the actual positive house supply is
less than drain, not a blackout, engineered special power state or upgrade.
The ordinary cash-only cargo is entirely full Ore, with canonical integral
native slot Value, unit country multiplier and quarter bonus; both additions
must be exactly representable in the bounded integer/binary32 domain.

Matched community YR 1.001 reference at
[gibbo101/ra2-decomp c2166a428ebb1393ed1ec78b404eecdb1d9e803d](https://github.com/gibbo101/ra2-decomp/tree/c2166a428ebb1393ed1ec78b404eecdb1d9e803d):
`src/unit.cpp:2712–2725` uses the actual refinery owner's
`NumOrePurifiers`, with separate positive bonus delivery and no aggregate
power check; `src/building.cpp:3273–3306,3414` records initial Grand Opening,
`3094–3115` removes an opened purifier on Limbo, and `4020–4023,4110–4113`
transfer the count on ownership change. `src/house.cpp:1404–1408` multiplies
amount by the slot credit value and country multiplier; `src/houstype.cpp:91,
193`, `src/rules.cpp:517,1677` supply the default one and quarter values.

No new counter, paid-origin requirement, synthetic ownership, timing,
transport, or checkpoint state is added. Existing full-power, unpowered,
multiple-provider, not-opened, gem/partial, custom multiplier, AI virtual,
storage, chrono, alternate/extension and unsupported task/save handling remain
as they were. More complicated or unproven shapes and state are deliberately
held. This is not a general native purifier arithmetic/timing or complete
retail gameplay parity claim.

The authored source tests exercise real paid building placement and miner
delivery, both normal unloads across power restoration, actual capture in
and out, hostile destruction/unspawn, and not-yet-Ready then Ready building,
without direct game state edits. The selected content marker
`yr-ordinary-low-power-ore-purifier-v1` fences old/current replay and match
content identity.
