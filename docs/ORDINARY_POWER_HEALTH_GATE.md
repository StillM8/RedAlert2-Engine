# Ordinary paid generator health and repair power qualification

**Source-only authored simulation evidence; not an installed-content or native
power-system qualification.** This follows the independent
[battery casualty and concrete weapon correction](BIO_REACTOR_CASUALTY_POWER_GATE.md).
The separate installed MO 3.3.6 [healthy Bio Reactor boarding/evacuation gate](MO_UNIT_QUALIFICATION.md#actual-epsilon-archer--bio-reactor-correction-29-december-2026)
did not damage or temporally warp that reactor.

The separate subsequently qualified
[ordinary temporal-warp power correction](ORDINARY_POWER_WARP_GATE.md)
addresses the unresolved warp lifecycle recorded at this historical
health-only checkpoint. The original seven-case health receipt below
retains its exact source and scope.

## Reproduced ordinary failure and correction

On the prior exact combined source tree
`27300b3e58bc32e6488203ad38745d6972d6a6bf`, an authored two-human match buys
and places a normal positive-output plant for $200. An enemy's ordinary Attack
lands a real attributed 60 HP hit. The local player then enables the ordinary
paid repair wrench: three $10 repair pulses restore the same plant to full
health. No test changes the host's HP, household ledger or event state.

The old runtime kept the plant's nominal output at 150 and the house at 1150
through each actual health change. There were no power-change notifications
for these health changes. The world and object health notification interfaces
used different symbols, but the health trait was dispatching the object
symbol to both subscribers. The correction distinguishes those existing
notifications, leaving object-local notifications unchanged. The world
power trait refreshes the nominal output of a registered, live, spawned,
nonlethally damaged positive generator. Negative demand, lethal removal,
warped and uncaptured neutral hosts retain their ordinary lifecycle;
health-only updates do not reapply Ares drain rules. The player power trait
uses the same health-scaled base calculation, full battery occupant bonus,
per-plant modifiers and effective EMP output as ordinary generation. It
updates the nominal cache even while EMP suppresses output, but publishes a
power event only when the effective contribution changes.

On exact corrected local runtime `333582adcc882bd174e2b5bede2e3e911eceb07f`,
tree `08a4a9e00359fce3f278f89d0464cb923ba2fe22`, the observed positive
plant cycle is:

| Actual event | HP | Plant nominal output | House generation | Credits |
| --- | ---: | ---: | ---: | ---: |
| Paid plant ready | 200 | 150 | 1150 | 800 |
| Enemy attributed hit, tick 60 | 140 | 105 | 1105 | 800 |
| Paid repair, tick 62 | 160 | 120 | 1120 | 790 |
| Paid repair, tick 72 | 180 | 135 | 1135 | 780 |
| Paid repair, tick 82 | 200 | 150 | 1150 | 770 |

Each changed output is published exactly once before the corresponding
health-change event. The separately authored occupied reactor control now
correctly scales only its damaged base output: HP 750 → 690, total host
350 → 338, with both existing +100 occupants retained and a single power
change notification.

## Adjacent boundaries and controls

- The negative-power paid plant keeps drain 60 and house generation 1000
  during the same ordinary damage and $30 wrench repair. Its prior event
  sequence is unchanged. An actual lethal hit removes the positive plant
  contribution once through the ordinary unspawn ledger path, without a
  second health-removal notification.
- A real one-HP hit and paid repair that leave the rounded output unchanged
  emit no duplicate power-change notification. A real enemy engineer captures
  a damaged paid plant at HP 80: old generation returns to 1000 and the new
  owner receives exactly the current 60 contribution, reaching 1060.
- A real authored 12-frame EMP hit damages the plant to HP 140. It now
  retains nominal 105 while disabled, and restores generation 1105 at expiry
  before ordinary paid repair to 1150. The existing one-turn EMP output
  suppression boundary is intentionally unchanged: generation is still 1150
  in the initial hit's completed-turn snapshot, then 1000 while the EMP
  counter continues. This does not qualify all simultaneous EMP interactions.
- Separately, an ordinary temporal Attack genuinely warps that damaged
  paid plant at tick 63 and releases it at tick 64. The existing warp
  notification route retains nominal 105/house 1105 throughout instead of
  removing the contribution. This is an unresolved, independently reproduced
  world/object warp notification mismatch, not fixed or treated as correct
  power suppression by this health correction. The separate red warp test
  is not part of this source increment.

The original four-case authored health baseline had two genuine failures and
two controls green. The corrected seven-case authored health fixture passed
309 assertions; its fresh repeated game traces agree. The focused combined
health, paid casualty/weapon and `ExtraPower` tests passed 17 tests (1,117
assertions) before the three added rounding/capture/warp checks; 88 adjacent
power, EMP, repair, operator, damage and unwarp tests passed 799 assertions.
These are scoped source results, not a complete new integrated regression or
an older occupied-save/native parity guarantee. No original assets or user
game recordings were used or included.

## Asset-free browser and TypeScript qualification

Both application-entry and Playwright TypeScript checks passed on the corrected
runtime. The original authored fixture body and Bun assertions were preserved
verbatim when extracting the shared browser-compatible helper, and all seven
Bun tests still passed (309 assertions). The new local Chromium
`qualify-ordinary-paid-power-health` gate exercises that same real paid plant,
normal enemy Attack, paid wrench, EMP, capture, lethal and rounding paths;
it does not inject health or ledger state. In Chromium 147.0.7727.0 all seven
cases passed, with 583 matched repeated per-tick hashes and identical complete
event projections, no page errors, external resources or WebSockets. The
warp case explicitly observes the unchanged unresolved notification behavior.

Six existing authored browser gates also passed on the same production
runtime: Phobos power-plant placement/capture/destruction and cold continuation
(15 worlds, 295 strict ticks); Ares EMP/temporal (13 cases, 942 attached/detached
simulation samples); paid Ares repair (11 cases); #169 garrison experience
(nine cases, 133 settled-continuation hashes); real local two-browser mixed-force
production/combat/repair and complete outcome (1,587 matched ticks); and real
local two-browser terminal synchronization with delayed final consumption and
identical outcome/replay. These browser fixtures use original authored test
content rather than the owner's installed archives. The corrected source
qualification is independent of a new full exact-source serial suite or an
actual named installed generator damage/repair, stock-client, physical-device
LAN, or native qualification.
