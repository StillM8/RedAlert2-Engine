# Mounted stock YR: captured tech ground-vehicle recovery

This is a bounded correction to the ordinary captured machine-shop-like
house grant, based on the pinned community matched YR 1.001 source
(not a measurement of a running native executable):

- [BuildingTypeClass INI loading](https://github.com/gibbo101/ra2-decomp/blob/c2166a428ebb1393ed1ec78b404eecdb1d9e803d/src/builtype.cpp)
  reads `UnitsGainSelfHeal` and `InfantryGainSelfHeal` as integer counts.
- [RulesClass defaults and General loading](https://github.com/gibbo101/ra2-decomp/blob/c2166a428ebb1393ed1ec78b404eecdb1d9e803d/src/rules.cpp)
  define the separate unit and infantry frame/amount values. This slice
  only qualifies explicitly authored positive integer unit values.
- [BuildingClass::Grand_Opening (0x00445F80), Captured (0x00448260), Limbo
  (0x00445880) and Do_MISSION_DECONSTRUCTION (0x00449C30)](https://github.com/gibbo101/ra2-decomp/blob/c2166a428ebb1393ed1ec78b404eecdb1d9e803d/src/building.cpp):
  an opened provider contributes its integer count to the house, transfer
  removes the prior contribution and adds the new owner's, and Limbo
  removes the opened contribution (including ordinary completed sale).
- [HouseClass::Has_Unit_Self_Heal (0x0050D9D0) and GetUnitSelfHealStep
  (0x0050D9F0)](https://github.com/gibbo101/ra2-decomp/blob/c2166a428ebb1393ed1ec78b404eecdb1d9e803d/src/house.cpp)
  use a positive house count and the global amount multiplied by that
  count.
- [TechnoClass::AI (0x006F9E50)](https://github.com/gibbo101/ra2-decomp/blob/c2166a428ebb1393ed1ec78b404eecdb1d9e803d/src/techno.cpp)
  separately applies that free unit pulse to living wounded nonorganic
  UnitTypes on global frame multiples, clamped to remaining strength.
  Infantry/organic types and AircraftTypes are not part of this ordinary
  nonorganic UnitType path. Personal self-heal is a separate rule.

The previous engine had Ares garrison healing and a distinct NPatch #169
aircraft exception, but no ordinary mounted-stock YR owner-wide ground
grant. The new branch executes at the recipient's ordinary vehicle update.
Only one live, Ready, actual currently owned returnable tech building
with verified original passive neutral house/country and explicit
`UnitsGainSelfHeal=1` qualifies. No new counter, cooldown, grant trait,
persistent capture flag or snapshot state is introduced. Ownership is
read each pulse from the canonical live owner/building/object graph.
Both the real living wounded recipient and provider must be actual
ordinary unbridged clear-ground occupants. Conventional nonorganic
Track/Vehicle/Normal recipients heal during ordinary movement and at rest;
personal/veteran self-heal, dock/reservation, transport, special movement
and other unqualified extension/status paths are held. Native default
values, initially owned non-passive-origin providers, multiple/unsupported
grant counts, custom grant/rate definitions, alternate profiles and other
classes are held.

A provider which is destroyed, unspawned, no longer owned or not Ready
cannot grant a pulse. Native completed sale removal is source-backed
through Limbo; precise mid-deconstruction/sale cadence is not qualified
by this Ready-only slice. Original passive provenance is the existing
canonical original return-house identity, not a newly fabricated
engineer receipt. No claim is made for arbitrary scripted ownership
changes, temporary mind-control, active checkpoint codecs, complete native
provider-count stacking, infantry/organic/aircraft house-wide grants, or
native per-object update/animation parity.

## Genuine authored action and viewer witness

Exact baseline `df5f99f3ba2b37ca8991444f85ecb88641830e18`: paid
400-credit conventional TREAD born tick64, settled at 116 with HP200,
actual attributed 60-HP hit tick119, ordinary neutral capture order
wire144, engineer consumed and captured provider event164. Prior
runtime leaves HP140 indefinitely even with a live Ready provider,
then ordinary hostile attack genuinely destroys the provider at tick199.
Candidate's same action trace gains seven HP at state ticks
169,176,183,190,197 (actual update frames 168,175,182,189,196), ending
HP175; credits stay 600/1000, normal movement continues, no healing
follows destruction. The same exact original return-house identity
transfers to Amber after a separate actual competing engineer recapture
event228; deeper Blue injury remains HP163 after transfer and previously
wounded Amber chassis begins its own owner grant, reaching HP128 at
tick257 without expenditure. A separate 13-HP injury caps exactly at
200, not above. Independent replay viewers match each authoritative
row. All fixtures are independently authored; no retail files, original
media, native executable or service was used.

The new selected-only content identity marker is
`yr-ordinary-captured-tech-ground-heal-v1`, following the stock naval
funded-step marker. Other profiles retain their preceding identities;
new and old selected-stock content records cannot be treated as the
same simulation.

Independently rebuilt old/current Chromium 147 runtimes invoke the real
GameLoader creation path with authored VFS YR-mounted rules and inert
theater/tile assets. Both destruction (228 ticks) and reciprocal capture
(257 ticks) matches are independently replayed with exact authoritative
state. The mounted destruction-fixture raw identity changes from
`1d4e6739.yr.mod:none.none` to `e5df157c.yr.mod:none.none`.
Separately, real prepared skirmish OPFS manual/direct save load,
selector/direct replay viewer and background resume give ten matching
admissions and ten mixed-runtime refusals before game construction.
Prepared raw identity changes 71014ac5 -> efc0d5a, shell d06f3357 ->
cf2fd55d; an independently reversed/reappended CRC confirms the sole
new conditional marker. This is not an arbitrary active tech capture
or moving-vehicle cold world snapshot certification.
