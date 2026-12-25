# Behavioral gates for extension compatibility

The player supplies original game/mod content. These tests exercise generic rules, not package names. Loading a map, finding an INI key, or identifying a DLL does not establish that its gameplay works. No native extension DLL is executed by these tests.

| Extension | Reproducible engine evidence | Limits |
| --- | --- | --- |
| Ares | Regular ground transport boarding ignores fields specific to an aircraft lifting cargo. [Docked aircraft](ARES_DOCK_RELOAD.md) reload independently, one round per interval, with authored rates and state restored across fresh engine checkpoints. | Doesn't implement carryall lifting or certify native timing/replay parity. Older saves missing docking state cannot promise the same mid-reload tick. |
| [Phobos v0.4.0.2](PHOBOS_RUNTIME_CHECKPOINT.md) | Locomotor aliases resolve to existing movement types; mixed sidebar cameo priority and two per-carrier passenger firing properties follow authored rules. | Tests specify exactly which types moved and which properties fired. Not a full Phobos runtime, complete mod playthrough or proof of native movement equivalence. |
| [NPatch Extended #169](NPatchExtended169PassengerXP.md) | A validated edition declaration can enable the documented per-vehicle passenger kill-XP option. | Classic editions, unidentified packages, and other #169 features are not inferred. Existing limitations include exact native timing and in-flight shooter restoration. |
| Phobos + NPatch together | The *same* two authored matches check a selected passenger's firing range, damage, destruction and XP. Both use the Phobos range/damage overrides; only the exact NPatch mode moves the kill XP from the vehicle to that passenger. | Same-engine authored comparison, not an original client or a claim that arbitrary mixed mods work. |

Run the cross-feature test from `redalert2/`: `bun test ./src/test/compatibility/ExtendedTransportCoexistence.test.ts`. For the full asset-independent test suite, run `scripts/check-integrated-engine.sh` from the repository root after installing the locked dependencies.
