# Stock campaign team Enter Battle Bunker (ScriptType 63)

The bounded admission is the canonical single terminal script `0=63,0` in
an explicitly marked, mounted stock Yuri's Revenge offline solo campaign.
One existing conventional ground-foot Occupier in the human house and exactly
one actual own ordinary empty, full-health, ready 1x1 building on the native
occupiable roster are required. The existing actor may have no outside weapon
or exactly one resolved conventional primary matching its declared rules, with
ordinary passive acquisition and retaliation left unchanged. Alternate/elite
weapon ambiguity, secondary, finite ammunition, special infantry and host
rules, extra own roster entries, allied/neutral/enemy hosts, occupied/unhealthy
or ambiguous target cells, unsupported groups and program tails remain held.
This does not admit automatic paid AI demand, free arrivals, or native
multi-unit, retry, target-selection, or AI entry behavior.

## Source basis and actual lifecycle

The pinned community-matched YR source
[gibbo101/ra2-decomp c2166a4](https://github.com/gibbo101/ra2-decomp/tree/c2166a428ebb1393ed1ec78b404eecdb1d9e803d)
is a reference, not official EA source or proof of native execution:

- `ra2enums.h:71` maps Enter Battle Bunker to 63; `team.cpp:1658–1667`
  calls the member's existing EnterBattleBunker and removes it after a
  successful assignment, without waiting for a fabricated mission flag.
- `foot.cpp:4296–4320` searches only the owning house's Occupiables, uses
  CanBeOccupiedBy, queues the actual capture/entry mission and sets the
  entering-structure flag. `building.cpp:1968–1969,4004–4005,4094–4095`
  defines that roster using CanBeOccupied and Level > -1; `techtype.cpp:836`
  maps Level to TechLevel. `building.cpp:8862–8881` checks actual entry
  eligibility; `infantry.cpp:648–661,3792–3813` performs tagged entry, limbo,
  and adds the actual occupant. The native human infantry clears its entering
  flag on real occupancy; general native AI retry is not qualified.
- `team.cpp:672` and `foot.cpp:4374–4376` exclude an infantry in the process
  of entering a structure from new recruitment.

The engine reuses valid ordinary Occupy admission and the actual autonomous
`GarrisonBuildingTask`, **without** claiming the explicit player-order
checkpoint codec. It checks exact task, actor, owner, original host, ordinary
empty permanent-owner state (omitted initial true owner or exact equal owner),
whole cell, and the precise same real ground path reservation before entry.
No additional occupant or alternate roster candidate is selected. The
existing entry task finishes through its original limbo-settlement behavior,
retains the true infantry in the owning house and host, and creates the
ordinary dynamic occupant weapon. No code directly inserts membership, moves
a unit, modifies HP/credits/ownership, or grants an objective flag. The active
binding is engine bookkeeping for the real pending assignment, not a claim
about native team membership or timing.

If the exact task is invalidated, it cancels normally. Detached identity and
recruitment reservation persist only while that actual old task is attached;
there is no fabricated active team membership, and later legitimate recruitment
works after settlement. Active or forged/detached snapshots are rejected by
strict preconstruction admission. Settled ordinary garrison state uses its
existing independent replay-proven codec, with no new player or occupancy
snapshot support. Selected stock YR content identity appends
`yr-stock-campaign-battle-bunker-v1`.

## Authored qualification

Original fictional content only: exact old 77bf0995 leaves the preplaced conventional
SENTRY idle at [19,19] through t320, no host occupant or objective. The same
existing real typed manual Occupy order enters at t147 and yields actual
tagged EnteredBy victory148, for both unarmed outside and ordinary primary-only
armed infantry. New Script63 creates the exact real task at t17, enters and
occupies at t134, same id5 HP100, owned and limbo, actual dynamically armed
host UrbanProbe and capacity3→2, HP400 unchanged, no payment, true t135 victory.
A separately purchased ordinary armed SENTRY ($100 genuine paid birth at
t74, genuine settled exit before Action4) uses the same physical entry path,
same id6, t117 entry→t118 terminal, $300→$200, no synthetic payment.

Actual destroy/transfer events, a newly captured additional roster host,
team cancellation and manual Stop prevent original entry. A different real
manual occupant at the original host can legitimately trigger that building's
objective; the autonomous actor does not enter or steal occupancy. An actual
manual retarget can still enter another legal out-of-roster host without
awarding the original objective. Genuine same-trigger cancellation plus
competing Action4 previously overlapped the real detached task at t61–63;
the exact reservation removes that overlap. An independently authored later
Action4 at t120 is allowed after settlement and performs real movement and
its own genuine flag. No other team path is changed.

The source fixtures cover normal full recorded replay and strict active,
detached and forged admission, actual settled cold checkpoint with the
existing occupant/weapon persistence, and original manual/held controls.
The asset-free browser qualifier uses the actual mounted stock profile,
GameLoader, GameScreen, OPFS, ReplayScreen, LoadGameScreen and ScoreTable.
These demonstrations do not qualify stock retail missions, native
execution or timing, general native target selection or CnCNet interoperability.
