# NPatch Extended #169 F03: legacy pulse duration and class susceptibility

Reference: [LH_Mouse, NPatch Extended #169 maintainer manual, feature 3](https://ppmforums.com/topic-29537/npatch-extended-finally-released/), version label #169, revision December 30, 2010. No authenticated native execution or immutable manual has been pinned. This is a bounded candidate for the legacy pulse, not certification of the entire feature entry.

The explicitly selected YR #169 profile now handles a warhead with EMEffect=yes through its own duration path rather than treating its weapon Damage as ordinary hit-point damage. Positive duration is scaled by the authored armor Verses and linear CellSpread/PercentAtMax falloff, truncated to integral engine ticks. Each object's nearest affected cell is used once. The profile's documented type-susceptibility test checks EMPHardened, infantry's authored Organic/Cyborg/JumpJet/BalloonHover tags, organic vehicles/aircraft and the building's Powered switch (not whether its Power is negative). Ordinary existing protection/warhead relation gates are retained. An accepted pulse uses the existing EmpTrait countdown and paralysis/recovery, including its airborne AircraftType crash route.

A separate Ares EMP.Duration warhead (without EMEffect=yes) or the same legacy warhead outside this selected NPatch edition keeps the preexisting behavior. In #169 selected content, the legacy pulse is deliberately a status-only path rather than body/shield damage or a carrier for unrelated Ares/Phobos damage-effect hooks. Co-authored incompatible native extension behavior has not been established. The existing veteran EMP immunity is retained; the existing maximum-of-current-and-new duration reapplication behavior is reused (original repeated-pulse stacking is unqualified). No save, task or movement codec changes.

## Real authored skirmish actions

Two human-player action queues execute an ordinary attack, then, for the susceptible vehicle, reply and movement attempts during disable and subsequent successful actions after countdown. Targets are ordinary registered map objects, not objects whose HP, disabled flags, position, counter or relationship have been overwritten by the fixture.

| Test | Observed result |
|---|---|
| #169 susceptible vehicle, pulse Damage=60 | Before fix: ordinary damage, 200→140 HP, no disable. After fix: 200 HP remains, initial 60 ticks of disable at tick 4, move/attack actually blocked; restored at tick 64, reply reduces opponent 200→193 HP and ordinary move succeeds (26,22→26,25). |
| EMPHardened=yes or Organic=yes vehicle | No HP damage and no disable; ordinary reply works. |
| Infantry normal vs Organic=no, Cyborg=yes, JumpJet=yes, BalloonHover=yes, and hardened cyborg | Normal and hardened remain unaffected; documented susceptibility tags accepted on a ground fixture. |
| Powered=no/Power=-10, Powered=yes/Power=10 buildings | First disabled for 60 ticks, second unaffected. |
| Ground AircraftType vs hardened | Ordinary disabled; hardened unaffected. |
| Real takeoff before pulse, airborne aircraft vs hardened | Susceptible airframe enters existing falling/crash lifecycle at tick 19/elevation 400 with unmodified HP at hit, then destroys at tick 32/elevation 0; hardened survives without crash event. |
| 50% Verses, radius 2, PercentAtMax=.5, two vehicles one cell apart | Both retain 200 HP; initial durations 30 at target and 22 at witness. |
| Outside #169 with same legacy warhead/hardening tag | Existing conventional impact, 200→140 HP, no disable. |
| #169, EMEffect=no, separate Ares EMP.Duration=25 | Existing conventional impact plus 25 tick Ares EMP. |

Focused tests: `redalert2/src/test/game/NpatchExtended169LegacyEmp.test.ts`, including nonpositive duration math controls; before source change four authored groups failed and one existing-path group passed. After adding the airborne and math gates, seven focused NPatch tests plus 19 Ares EMP regressions passed (26 total, zero failures). Browser gate: `RA2_CHROMIUM=/tmp/chromium bun scripts/qualify-npatch-legacy-emp.ts`. Chromium 158.0.8127.0 passed 12 authored legacy-pulse scenarios with zero page errors or external requests. Both frontend TypeScript build/e2e configurations passed on the exact combined base.

Not qualified: jumpjet/hover vehicle falling or water landing, actual airborne infantry with class flags, custom activation/deactivation audio, darkening/visual presentation, particle/animation entry points, native repeated pulses/duration rounding, powered factory or special-state behavior under #169, original stock #169 reference/multiplayer/save parity. The shared engine paths for these broader features must not be taken as native compatibility evidence.

Exact implementation base: 6cc17a41412bde2b8a569ad1b90dfea02966659c (sixth combined candidate). This independently qualified patch reserves opted-in content identity npatch-v11 after the separately qualified F06 v10 candidate; integrate by preserving the later identity if combining both.
