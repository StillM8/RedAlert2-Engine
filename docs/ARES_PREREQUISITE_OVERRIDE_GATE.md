# Ares prerequisite override: real production compatibility

The previously scanned, player-owned Mental Omega installation in
[MentalOmegaRequirementReport.md](MentalOmegaRequirementReport.md) recorded
11 uses of `PrerequisiteOverride`, including vehicle, infantry, and aircraft
definitions. That is historical installation evidence; the installed mod was
not mounted for this run. The new tests deliberately use authored, unrelated
types and maps rather than redistributing Mental Omega content.

## Defect and scope

The documented Ares [negative-prerequisite and theater
rules](https://ares-developers.github.io/Ares-docs/new/prerequisites.html)
remain effective even when an override is present. The
[original Ares house requirement implementation](https://github.com/Ares-Developers/Ares/blob/master/src/Ext/House/Body.cpp)
and the pinned [Antares reimplementation](https://github.com/Phobos-developers/Antares/blob/419626d27878b051dbbd762e28b3e894c7c48dee/src/Ext/House/Body.cpp)
both check for prohibited buildings, theater availability, and numbered
stolen technologies before checking whether the owning house holds **any**
listed override building. The override precedes ordinary house restrictions,
technology level, and legacy spy-technology checks.

On beta `a8ad68b0bed7acfcb82728ce25d8742b5a46dec6`, the engine treated the
override as an all-items list and inadvertently removed the negative and
theater constraints. It also checked ordinary house and technology-level
availability too early. A type with an empty override could be treated as
always meeting positive prerequisites.

The corrected production path preserves the negative, required-theater and
numbered stolen-tech gates, and uses any listed override as an alternate
route. When the override succeeds, it skips the ordinary house/TechLevel
and legacy spy-tech conditions. It still requires the engine's compatible
factory, keeps naval/explicit-only/owner policies, build limits, disabled
superweapons and explicit scenario TechLevel=-1 intact. The ordinary and
reverse-engineered routes remain separate.

We do not claim complete stock factory-owner, upgrade, secret-lab or build
queue semantics. In particular the existing factory-owner policies are
retained rather than establishing every edge of Ares' post-override owner
checks in this patch.

## Actual game qualification

Nine independent authored matches run through the normal `GameFactory`,
`TechnoRules`, `Production`, `ActionsApi`, and solo turn-manager paths,
not a substitute prerequisite evaluator. At tick 151:

| Case | Visible to production | Actual authored Scout spawned |
|---|---:|---:|
| Own only first permit | Yes | 1 |
| Own only second permit | Yes | 1 |
| Own permit plus prohibited building | No | 0 |
| Own permit in disallowed map theater | No | 0 |
| Own permit, numbered stolen tech absent | No | 0 |
| Own permit, numbered stolen tech granted | Yes | 1 |
| No permit or normal lab | No | 0 |
| Own permit but no factory | No | 0 |
| Ordinary lab and ordinary eligibility | Yes | 1 |

Real Chromium 158.0.8127.0 executed each build request through a small
browser control strip and the original action handling. It had no uncaught
page errors or external network requests. The forbidden cases explicitly
attempt an unavailable build so markup alone cannot hide a production bug.
The test does not render stock scenery or run a full Mental Omega match.

## Reproduction

From `redalert2/`, install the locked dependencies and run:

```sh
bun test src/test/compatibility/AresBuildingProduction.test.ts src/test/game/PrerequisiteOverrideScenario.test.ts
bun test
bun run typecheck:entry
bun run build
```

Use a local Vite server with forwarding disabled (automated HMR interception
is not a runtime error) and run:

```sh
RA2_PLAYTEST_URL=http://127.0.0.1:4000 bun scripts/qualify-mod-prerequisite.ts
```

The test uses `RA2_CHROMIUM` if supplied, otherwise Playwright Chromium.
Owned Mental Omega and Reborn remain separate acceptance gates.
