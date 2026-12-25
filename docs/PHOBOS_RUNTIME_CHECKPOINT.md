# Phobos rule behavior checkpoint

Reference: Phobos v0.4.0.2, revision `ed7fe84ac4f6b4d9cef0edc6e32ec5eb45f3a01c`. These are bounded features, not support for the complete extension or its Windows DLL.

| Contract | Runtime evidence | Boundary |
|---|---|---|
| [Semantic locomotor aliases](https://github.com/Phobos-developers/Phobos/blob/ed7fe84ac4f6b4d9cef0edc6e32ec5eb45f3a01c/docs/Miscellanous.md#semantic-locomotor-aliases) | All 11 documented names resolve through the normal techno rules selector with unchanged default speed. Two independent authored games issue movement orders to an infantry unit and a vehicle. Positions and simulation hashes match the CLSID reference across every sampled tick. | This verifies alias resolution, not native movement parity for each underlying locomotor. Unknown explicit inputs remain diagnosed rather than silently becoming teleporters. |
| [Cameo sorting](https://github.com/Phobos-developers/Phobos/blob/ed7fe84ac4f6b4d9cef0edc6e32ec5eb45f3a01c/docs/User-Interface.md#cameo-sorting) | Techno and superweapon definitions parse a signed priority. Higher values appear first on normal sidebar rebuild and live special refresh. Tests remove specials above and below a defense cameo, preserving the existing production item and its progress. Equal priorities retain the engine's prior order. | Sidebar model and rules tested; not a comparison with rendered retail or native mod gameplay. |

From `redalert2/` run `bun test src/test/compatibility/PhobosLocomotorAlias.test.ts src/test/compatibility/PhobosCameoPriority.test.ts`. Inputs are authored by the tests; no game content is included.

## Open-topped range and damage

The transport type can override the global passenger `OpenTopped.RangeBonus` and `OpenTopped.DamageMultiplier` settings documented in [v0.4.0.2](https://github.com/Phobos-developers/Phobos/blob/ed7fe84ac4f6b4d9cef0edc6e32ec5eb45f3a01c/docs/New-or-Enhanced-Logics.md#customizable-opentopped-properties). The overriding values are read from the carrier, never the passenger. The carrier's own gun and independent infantry firing do not inherit a passenger bonus.

The authored `PhobosTransportOverrides.test.ts` scenario boards a vehicle via a player order, fires at a target, observes the HP change, unloads and fires again. On the unchanged engine a multiplier-only case removed 6 percentage points (60 HP) instead of 10 (100 HP) from the 1,000-HP target; range-only observations stayed 6 instead of 8/5. With the fix, those cases, global-only/invalid-input controls and the existing nine open-transport scenarios pass. This verifies two properties; the existing strongest-passenger approximation is unchanged. No claim of all independent passenger firing, warp, rangefinding, target-sharing, deactivation or native multiplayer fidelity.
