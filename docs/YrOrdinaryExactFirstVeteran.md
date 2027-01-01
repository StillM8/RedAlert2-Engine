# Selected stock YR: exact ordinary first veteran rank

The pinned community matched YR 1.001 source gives a direct,
source-backed first-rank boundary (not an independently run native
executable):

- [TechnoClass::Record_The_Kill (0x00702D40)](https://github.com/gibbo101/ra2-decomp/blob/c2166a428ebb1393ed1ec78b404eecdb1d9e803d/src/techno.cpp)
  uses the defeated type's cost against its house; for the credited
  ordinary direct destroyer, it also obtains the destroyer's type cost
  against that same victim house. Veteran/elite victim values and
  special credit routing are separate paths.
- [TechnoTypeClass::Cost_Of (0x00711F00)](https://github.com/gibbo101/ra2-decomp/blob/c2166a428ebb1393ed1ec78b404eecdb1d9e803d/src/techtype.cpp)
  combines raw type cost and the category-specific country and factory
  plant multipliers. [HouseClass::Cost_Multiplier (0x0050BDF0),
  Factory_Plant_Cost_Multiplier (0x0050BEB0), CalculateCostMultipliers
  (0x0050BF60)](https://github.com/gibbo101/ra2-decomp/blob/c2166a428ebb1393ed1ec78b404eecdb1d9e803d/src/house.cpp)
  establish the distinct infantry and unit price categories.
- [VeterancyClass::Made_A_Kill (0x0074FF50), Is_Veteran
  (0x0074FF90), Is_Elite (0x00750010)](https://github.com/gibbo101/ra2-decomp/blob/c2166a428ebb1393ed1ec78b404eecdb1d9e803d/src/veteran.cpp)
  add kill value divided by destroyer cost times VeteranRatio, cap
  accumulated experience, and treat exactly 1.0 as veteran. With
  nominal 200 infantry, defeated nominal 600 vehicle and VeteranRatio=3,
  the first actual kill awards exactly 1.0 independent of binary
  precision.
- [TechnoClass::Fire_At](https://github.com/gibbo101/ra2-decomp/blob/c2166a428ebb1393ed1ec78b404eecdb1d9e803d/src/techno.cpp)
  applies VeteranCombat when FIREPOWER is an active ability, so the
  subsequent actual normal shot shows the live rank consequence.

The existing engine uses a historical XP storage threshold
`cost * ratio + 1`. Previously the one exact full-rank kill above left
a zero-XP rookie at 600 XP against a threshold of 601. This narrowly
maps that proved native exact first rank to one whole existing storage
threshold, with zero remainder and the existing full promotion event,
instead of changing `gainXP`, initial bonuses, all price arithmetic or
the historical representation.

Admission is limited to mounted-stock YR legacy, the actual canonical
human-owned conventional foot infantry itself, trainable rookie with
zero stored XP, actual ordinary selected primary positive direct
invisible non-area weapon and current target, canonical defeated
hostile human-owned conventional ground Track vehicle with ordinary
death and rookie rank. The transient kill attribution must carry the
actual same killer player as the actor's owner; extended recipients,
special state, altered types, Ares XP/promotion, discounts, country
prices and uncertain float arithmetic are held. Both relevant country
categories, current live house quotes and equal nominal purchase/type
prices must agree; the actual nominal award must exactly equal
`cost * ratio` with binary32 integer witnesses and no alternate ratio
or cap. No persistent kill metadata or new XP state is minted.
Nominal purchase price alone is not a general proof of historical paid
production; the fixture separately observes a real paid production
event. Adjacent already-above / just-below, combined previous XP,
zero value, friendly forced damage, nontrainable and other profiles
keep the previous runtime. In particular, a combined 200 + 400 award
is **not** a newly qualified native accumulated-XP boundary. Native
veterancy accumulation, promotions from veteran/elite, alternate
recipients, native animation/timing and cross-engine interoperability
remain unqualified.

## Actual authored result

On exact baseline `3185da2880b6caf4c754443016020b9a1ea46600`,
ordinary 200-credit paid FIELDMAN born tick65 and settled rookie
XP0/HP150 at86. Actual recorded normal Attack at86 fires three
real positive direct 100-HP shots at ticks86/106/126, destroying a
hostile 600-value conventional WAGON from HP300. Baseline leaves
rank0 XP600 and no promotion event; a separate recorded normal
Attack yields a real 100-HP hit on another hostile conventional vehicle
(600 -> 500). Candidate observes rank1 XP0 and a genuine promotion
event at the kill; the subsequent normal Probe hit is 150 HP
(600 -> 450), applying the authored VeteranAbilities=FIREPOWER and
VeteranCombat=1.5. Both paths observe actual paid production, actor,
target, weapon and damage attribution, and independent recorded viewers.
No original assets, music, native executable or external services used.

The independent selected-stock content identity marker is
`yr-ordinary-direct-exact-first-veteran-v1`, after the selected stock
captured-tech recovery marker; it prevents old and new prepared stock
saves/replays or mixed peers from pretending to share an identical
simulation. Excluded profiles keep existing identities.

Independently rebuilt old/current Chromium 147 invokes the real
GameLoader creation method using authored YR-mounted VFS content and
inert tile/theater adapters. Actual exact, 599-under and 601-over kill
paths each match independent replay viewers. The corrected exact case
has 134 authoritative recorded rows (old 150); both under/over controls
retain their same actual behavior. Mounted exact content identity changes
`e03b9ab9.yr.mod:none.none` -> `a44a4d8.yr.mod:none.none`.
Separate actual prepared skirmish OPFS manual/direct save load,
selector/direct replay viewer and background resume give ten matching
admissions and ten mixed-runtime refusals before game construction.
Prepared raw identity changes efc0d5a -> b371a60, shell cf2fd55d ->
10117fa6; independently reversing and reappending CRC confirms the
sole new selected marker. This is not arbitrary active combat
checkpoint or retail-native promotion-timing certification.
