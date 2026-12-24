# Open-topped transports: selected passenger weapon and authored damage

## Verified need

Phobos' official [weapon-fallback documentation](https://phobos.readthedocs.io/en/latest/New-or-Enhanced-Logics.html#disabling-fallback-to-elite-secondary-weapon)
describes explicit index 1 as selecting the secondary weapon for passengers
of an open-topped transport. Its [customizable open-topped properties](https://phobos.readthedocs.io/en/latest/New-or-Enhanced-Logics.html#customizable-opentopped-properties)
identify the global combat-damage multiplier consumed by transported
infantry shots.

On beta `f17536cb35dd962839655f4938b5b1321fd38e65`, the simulation
always armed the carrier from the passenger's primary weapon and never
applied the authored global damage multiplier. The fix honors index 1
using the already rank-aware secondary weapon; 0 and omission retain
the primary behavior. It multiplies actual passenger-proxy shot damage
using the authored global value, with a neutral 1.0 fallback when the
value is absent or invalid. The multiplier does not modify a transport's
own shot. Explicit secondary selection with no weapon, or one the
existing proxy cannot safely use (mind-control, limbo launch or spawner),
does not silently arm the passenger's primary instead.

The existing deterministic strongest-armed-passenger proxy remains.
The signature of its selected passengers includes their object IDs,
so replacing someone with a different passenger using the same weapon
doesn't leave the former rider attributed as still firing.

This does **not** implement fully independent mixed-passenger weapons
or all targeting, rangefinding, cooldown, native per-type Phobos
`OpenTopped.*` / `OpenTransport.*` overrides, other transport selection
indices, or named mod gameplay parity.

## Live authored combat evidence

Each independent test boards a rider through the shipping match action
queue, then executes an actual attack and unload. The target starts
with 1,000 health; the engine reports normalized health percentage.

| Case | Actual selected weapon | Applied damage | Target health |
|---|---|---:|---:|
| No selection or multiplier | RiderPrimary | 20 | 98% |
| Explicit primary, factor 1.5 | RiderPrimary | 30 | 97% |
| Explicit secondary, factor 1.5 | RiderSecondary | 60 | 94% |
| Elite secondary, factor 1.5 | RiderEliteSecondary | 90 | 91% |
| Secondary, no global factor | RiderSecondary | 40 | 96% |
| Authored factor 1.1, synthetic 100 damage | RiderSecondary | 110 | 89% |
| Missing requested secondary | OwnShot | 10 | 99% |
| Closed transport | OwnShot | 10 | 99% |
| Unsupported mind-control secondary | OwnShot | 10 | 99% |

All nine cases verify evacuation and restoration of the carrier's
own weapon. For each of the six actual passenger-proxy cases, a
subsequent shot from the emptied carrier inflicts its own original
10 damage, including after applying the synthetic 1.1 and 1.5
multipliers to passenger fire.

The unmodified beta failed seven of the final nine calibrated
regressions, including the authored 1.1 multiplier case. The new browser gate ran all nine authored scenarios
through the real solo-match simulation, with no page errors or
third-party network requests (Chromium 158.0.8127.0, cloud Linux).
The test's browser control strip does not render original game art
or execute any native game extension.

## Reproduce

From `redalert2/`, install the locked dependencies and run:

```sh
bun test src/test/game/OpenTransportScenario.test.ts
bun test
bun run typecheck:entry
bun run build
```

Start a loopback-only Vite server with its optional dev-console
forwarding switched off for network-isolated automated QA, then run:

```sh
RA2_PLAYTEST_URL=http://127.0.0.1:4000 bun scripts/qualify-open-transport.ts
```

Set `RA2_CHROMIUM` to an installed Chromium binary, or install the
Playwright Chromium runtime. Named Mental Omega / Reborn builds and
stock-client multiplayer remain separate gates.
