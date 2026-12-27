# NPatch Extended #169 B87: autonomous AI allied repair

**Evidence only, scoped ordinary passive repair.** The pinned
[NPatch #169 audit B87](NPatchExtended169Audit.json) requires
the AI to operate a repair vehicle against a damaged allied unit.
The exact combined B69 source already performs the ordinary
negative-primary allied repair, guard-area approach and return
described below. No runtime, targeting, AI strategy, repair traits,
simulation marker or checkpoint changes. The evidence does not
establish all allied-target classes or strategic squad assignment.

## Actual AI and different-country allied target

The real GameFactory creates one actual Brutal AI house
`@@AI1@@` (Ochre country) and two human houses. The local Blue
player is Indigo and genuinely allied to the AI. A third house
Amber is Ochre but hostile to that same AI. The ordinary authored
AlliesAllowed=yes and initial team settings produce the actual
live alliance, which is asserted separately from country.
The AI uses its real BuiltInBotAdapter, and starts with a genuine
base and support-only ground repair vehicle (ID4), not a mock AI
or a human-issued repair order. The vehicle is classified as a support unit, not a
combat squad recruit (`IsSelectableCombatant=no`), has ordinary
negative primary MEND, Damage=-25, Range=2, CanPassiveAquire=yes,
GuardRange=6, and ordinary `DefaultToGuardArea=yes` except in
the explicit idle controls. The authored steel warhead permits
passive acquisition and repair of friendly receivers.

The ordinary full-HP armored target (ID5) is separately owned by
Blue and starts five cells away at25,22, outside weapon range but
within the real guard scan. It has ordinary positive ThreatPosed=20.
An actual third-house hostile attacker ID6 receives a real
player Attack order at tick8 and Stop after its actual detonation.
This causes a genuine wound, not a preseeded wounded HP or
direct trait intervention. The only player-issued commands in
each positive world are that attack and stop on the independent
hostile attacker; none targets or orders the AI repairer.

| Event or settled tick | Actual state |
| --- | --- |
| Before tick16 | Full HP100, no repair target/task, repairer stationary at20,22 |
| Enemy fire/impact tick16 | Real hit HP100→40 on allied target at25,22 |
| Settled tick19 | Actual AI repairer passively acquires ID5 with its MEND primary; real AttackTask has passive=true, holdGround=false and MoveInWeaponRangeTask child targeting ID5 |
| Settled ticks36,48,56 | Actual repairer travels to21,22, then22,22, then23,22; target stays at25,22 |
| Actual fire/impact tick59 | MEND from23,22 heals HP40→65 |
| Actual fire/impact tick67 | MEND heals HP65→90 |
| Actual fire/impact tick75 | MEND heals HP90→100 (cap) |
| Settled tick77 | Receiver is full; target and attack task clear, no later shot |
| Settled tick78 | Real return MoveTask to its previous guard point |
| Settled ticks105,117,127 | Real return travel through22,22 and21,22 to20,22 |
| Settled tick154 onward | Return task and guard-area reference cleared; exact starting world position (5248,0,5760) restored, full receiver HP and no extra repairs through tick220 |

All actual repair events identify the AI-owned source vehicle,
its real selected MEND weapon, the separate allied receiver and
the precise impact cell. The real task state observes the
original source/target identities and movement child, not merely
a guessed outcome from HP. The repairer and receiver remain
spawned with their actual distinct owners and roster membership;
all credit balances remain unchanged. This is normal weapon
healing, not a paid depot repair or strategic own-depot rotation.

## Independent controls and residual boundary

- **Idle in-range:** with DefaultToGuardArea=no and the ally
  one cell away, the actual enemy hit tick17 causes HP100→40.
  The repairer passively acquires with holdGround=true and no
  movement child; actual MEND impacts tick18/27/35 heal
  40→65→90→100, after which target/task clear. The source
  stays at20,22. This verifies the other ordinary passive
  path without area guard.
- **Healthy allies:** both the far guard-area ally and the
  near idle ally remain full and receive no repair task,
  movement or impact.
- **Wounded hostile:** both far guard-area and near idle
  receivers of the same Ochre country as the AI are genuinely
  enemy-owned, take the actual 60 HP wound, and receive no
  repair acquisition or impact. Country alone grants no repair.
- **No primary, explicit CanPassiveAquire=no, idle out of
  weapon range:** all are ordinary authored independent
  controls. The genuine allied wound persists with no repair
  acquisition, movement or impact; the idle-out-of-range
  control is not interpreted as a strategic AI patrol.
- **Own receiver:** the actually AI-owned target is wounded
  by the hostile human's genuine attack. The ordinary friendly
  gate allows the same acquisition, approach, three repair
  pulses and return, without confusing same-owner repair
  with the independent allied-house case.
- **Stock controls:** unversioned engine profile with the
  same authored rules reproduces the genuine allied approach
  and full repair/return, and rejects a wounded hostile.
- **Observed residual, not a qualified requirement:** a real
  damaged allied support target with ThreatPosed=0, no special
  threat or harvester flag, remains40 HP. The existing
  general AttackTrait.canPassiveAcquire gate is based on
  target threat/eligibility as well as the negative-weapon
  gate. The pinned B87 wording does not establish that this
  entire ordinarily scan-excluded class should be
  independently auto-repaired. This outcome remains
  unqualified for native compatibility; the test records
  the current boundary and does not assert that native
  NPatch must refuse such a unit. No generic eligibility
  override is invented.

## Evidence and limits

Thirteen independent authored cases repeat the exact actual
gameplay from the same seed. All **2,860 paired authoritative
simulation ticks** match, including gameplay and PRNG hashes,
actual HP, positions, guard area/target/tasks and movement
child state, actual event history, ownership, roster presence
and credits. The unchanged exact B69 source passes the final
13/13 focused tests (290 assertions). Offline Chromium 147.0.7727.0 passes 13/13 with the
same actual game/AIs and assertions, with external requests,
WebSockets and page/console errors rejected.

Scope: an ordinary support-only AI repair vehicle with a
negative primary and ordinary passive targeting enabled, an
eligible armored ground vehicle in passive or guard scan,
actual initial alliance between different countries, and
normal repair impacts/return. This does not qualify a
strategic mobile-repair mission across the map, AI deployment
of a multi-role/passenger IFV, all warhead/target variants,
target-specific low-threat residual, native AI or original
assets, active checkpoint restoration or live multiplayer.
No original artwork, protected audio/music, native binaries or
live services accessed.

Commands from `redalert2`:

- `RA2_AI_ALLIED_REPAIR_TRACE=yes bun test --timeout 60000 src/test/game/NpatchAiAlliedRepair.test.ts`
- `RA2_CHROMIUM=/path/to/chromium bun scripts/qualify-npatch-ai-allied-repair.ts`
