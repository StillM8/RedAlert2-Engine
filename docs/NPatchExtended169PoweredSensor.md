# NPatch Extended #169: powered sensor arrays (B12)

[LH_Mouse’s #169 manual, bug 12](https://ppmforums.com/topic-29537/npatch-extended-finally-released/) (dated 2010-12-30) ties detection by a building with both SensorArray and Powered enabled to sufficient power. This is not an independent choice to turn every sensor into a powered building.

The existing detector and real power ledger already handled ordinary arrays with nonzero drain. A concrete missed case was a `Powered=yes`, `SensorArray=yes`, `Power=0` building. Because the engine intentionally attaches its generic PoweredTrait only to ordinary powered buildings with nonzero Power, the sensor bypassed its detector-specific power gate. The explicit #169 profile now falls back to its owning house’s actual power status for the array without that trait and includes that array in the stationary contact scan on restored power. Other buildings, ordinary powered detectors, explicit Powered=no, SensorArray=no and the unselected edition retain existing power behavior. The simulation fingerprint is revised for #169 only.

## Authored gameplay and rebind evidence

Source parent `003eae40463df757c80525ceac63b394b0bb3b97`, tree `158352a47eac34a2416fb777306ff7c8aa32ebb0` (frozen Batch 19). The unchanged source passed 9 of 11 final gameplay groups; both failures were the zero-drain gated-array expectation. Isolated candidate passed 15 tests / 215 assertions with neighboring Ares sensor-warning and edition/fingerprint controls; both TypeScript configurations passed. Eleven compiled offline Chromium scenarios passed, including 140 post-rebind hash/state matches. No page errors, sockets or external requests.

Real two-house map and actions, no test-mutated ownership or artificial cloak state:

- Enemy van cloaks outside the sensor radius and receives a normal move order into the radius. It is detected at tick 105 and loses its cloak. The friendly cloaked van remains unaffected.
- The player sells the only generator through ordinary sale; credits rise by 50 and the house becomes low-powered. A powered sensor no longer reveals a stationary or re-entering enemy. Explicitly unpowered arrays remain active; a building without SensorArray does not detect. The source unit’s ID, health, and ordinary movement remain unchanged.
- The player pays 100 credits for an ordinary generator construction order, then places it. Actual power restoration detects the stationary enemy at tick 494 in both powered drain modes, without an artificial movement event. Exiting the radius permits recloaking.
- The low-power checkpoint is round-tripped through the strict extension state codec into an independently reconstructed, same-order live map. After actual production and placement, 70 ticks of state/hash agreement are checked for each of the two drain configurations. This is a scoped extension rebind, not a complete fresh-process save/load certification.

`redalert2/src/test/game/NpatchPoweredSensor.test.ts`; standalone offline runner `redalert2/scripts/qualify-npatch-powered-sensor.ts`. Original datasets, native artwork/audio, native observation, EMP/overcharge interactions on the zero-drain edge, mixed mod parity and external networking remain unqualified.
