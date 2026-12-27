# NPatch Extended #169: concealed offensive AI target (B09)

[LH_Mouse’s #169 manual, bug 9](https://ppmforums.com/topic-29537/npatch-extended-finally-released/) (manual dated 2010-12-30) directs AI controlling the Lightning Storm and MultiMissile/Nuclear Missile actions to ignore concealed enemy units. This check concerns target choice, not immunity to an area impact aimed elsewhere.

Existing shared host behavior already passes. This patch adds evidence and tests only: no production code, policy change, or fingerprint change.

## Real built-in AI matches

Exact unchanged runtime parent `003eae40463df757c80525ceac63b394b0bb3b97`, tree `158352a47eac34a2416fb777306ff7c8aa32ebb0` (frozen Batch 19). Scoped gameplay and neighboring F13/Ares/profile tests passed (36 tests / 375 assertions); both production and E2E TypeScript configurations. All sixteen compiled offline Chromium matches passed. No page errors, sockets or external requests.

The actual AI receives its authored provider and charges it. A high-value civilian vehicle and an ordinary lower-value structure sit in different candidate clusters, both in terrain that is visibly explored by the AI. The high-value unit is genuinely cloaked by its unit trait, and its object ID is present in the normal visibility API prior to the officer’s own cloak check. The human moves this same vehicle to [29,23].

- With no active sensor, the high-value vehicle remains cloaked. The built-in AI’s real queued activation targets the low-value [21,19] instead, with its hit points changing from 100 to 69.
- With an active sensor, the vehicle actually decloaks at tick 128. The same officer chooses [29,23] at tick 243 and its actual impact reduces only the high-value vehicle’s HP from 100 to 69. The non-cloakable vehicle control also wins targeting. These controls distinguish concealed state from inherent unit type or cost.
- If every visible enemy candidate is cloaked, both offensive weapons stay fully Ready and do not submit a launch during the subsequent 2,000 ticks.
- The authored matches run with both profiles. Their aim, launch, impact, damage and cloak traces are identical in the shared route.

Fixture: `redalert2/src/test/game/NpatchAiCloakTarget.test.ts`. Standalone offline runner: `redalert2/scripts/qualify-npatch-ai-cloak-target.ts`. The MultiMissile control uses an authored impact effect through the engine’s normal launch route without original silo animation or assets. This does not establish native targeting order, Ares-specific AI target policy interactions, replay/crossplay, or whole-mod parity.
