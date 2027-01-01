# Selected stock YR: ordinary funded surface ship repair step

Evidence from the pinned community match of YR 1.001, not a retail executable
measurement or a comprehensive repair implementation:

- [TechnoTypeClass::Raw_Cost (0x00711EB0) and Repair_Cost (0x007120D0)](https://github.com/gibbo101/ra2-decomp/blob/c2166a428ebb1393ed1ec78b404eecdb1d9e803d/src/techtype.cpp)
  use the declared cost, integer division by the count of health steps, a
  floating RepairPercent multiplier, and a minimum fee of one credit.
- [UnitTypeClass::Repair_Step (0x00747F20)](https://github.com/gibbo101/ra2-decomp/blob/c2166a428ebb1393ed1ec78b404eecdb1d9e803d/src/unittype.cpp)
  returns the configured RepairStep.
- [TechnoClass::Receive_Message, RADIO_REPAIR](https://github.com/gibbo101/ra2-decomp/blob/c2166a428ebb1393ed1ec78b404eecdb1d9e803d/src/techno.cpp)
  requires the complete fee, then independently increases strength by the
  repair step (clamped on completion). [FootClass::Receive_Message](https://github.com/gibbo101/ra2-decomp/blob/c2166a428ebb1393ed1ec78b404eecdb1d9e803d/src/foot.cpp)
  refuses repair while a navigation command is set. The native
  [BuildingClass::Do_MISSION_REPAIR](https://github.com/gibbo101/ra2-decomp/blob/c2166a428ebb1393ed1ec78b404eecdb1d9e803d/src/building.cpp)
  has its own service state machine and repair interval. Its native timing,
  animations and mission transition parity are not claimed here.

For the authored conventional vessel costing 1000 with 600 max HP,
RepairStep=8 and RepairPercent=20%, both the engine's existing fully
funded fee and the native whole fee are 2 credits. Native health recovery
is 8 HP. Prior code instead recovers floor(2 / (1000 * .20 / 600)) = 6 HP.

The change reuses the existing selected mounted-stock YR ordinary surface
ship/depot occupancy witness and excludes partial or zero affordability,
short final deficits, discounts, organic or submerged vessels, special
traits, other profiles and different fee quotes. A native float
calculation and ordinary Number calculation must agree on the existing
whole fee. Only the amount of a fully funded previously short pulse
changes. The nominal raw-price witness is not a general proof of paid
delivery origin; no new persisted type provenance or service clock is
introduced. The old insufficient-funds predicate and legacy fee,
repairStep clipping, timing, docking, ownership and departure paths
remain unchanged. The independent selected-stock identity marker
`yr-ordinary-naval-funded-full-step-v1` follows the stock Country outcome
marker; older same-version prepared stock saves/replays and peers have
different content identity.

## Authored actual-action evidence

In the exact baseline `7d293fe00d3a279c8aa75b0b64c3a762deb38b89`,
a paid conventional Cutter (1000 credits) is built at tick 64, reaches
an idle water tile at tick 131 with HP600. Actual ordinary friendly
force-fire from a separate authored unit applies 48 HP damage at tick
133. The normal Dock action at tick 136 assigns the live same-owner
service berth at tick 223. The baseline applies eight charged pulses,
HP552 to HP600 by tick 357, spending 16 credits. Candidate applies six
8-HP pulses at ticks 224,243,262,281,300,319, spending 12 credits; the
ship releases the berth normally. Existing service timing between
pulses (19 simulation ticks in this fixture) is not changed.

The independently recorded and replayed normal action trajectory is
compared in every scenario. Paid controls hold the previous underfunded,
near-full, discounted, differing fee, already-exact, organic, unmounted, RA2, named
mod, NPatch and Phobos behavior. The existing native-payment,
ground depot, aircraft and other neighboring tests remain separate
regression evidence. No original game assets, audio, executable,
native service or external play was used.

An independently rebuilt old/current Chromium 147 test invokes the real
GameLoader creation path against authored YR-mounted VFS rules and
inert tile/theater adapters. Both recorded 483-tick vessel traces match
their independent replay viewers. The new selected profile raw naval
content identity is `f4848d89.yr.mod:none.none` (previous
`d228ca23.yr.mod:none.none`). Separate actual prepared skirmish OPFS
manual/direct load, selector/direct replay viewer and background resume
were qualified in both runtime directions: ten matching-current
admissions and ten mixed-runtime refusals before game construction.
The generic prepared identity changed b3b1dc9d -> 71014ac5, shell
456eed01 -> d06f3357; independent CRC reversal/reappend matches the new
marker. This does not certify arbitrary active naval checkpoint codecs.
