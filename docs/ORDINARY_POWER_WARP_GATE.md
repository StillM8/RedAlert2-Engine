# Ordinary positive-generator temporal warp power qualification

**Authored, source-only simulation and browser qualification.** The separate
[ordinary paid health correction](ORDINARY_POWER_HEALTH_GATE.md) deliberately
left temporal warp unresolved. The [actual installed stock RA2 paid generator
damage/repair gate](RETAIL_CORE_ECONOMY.md#completed-owned-ra2-rerun-health-scaled-paid-generation) does not establish
temporal-warp behavior; neither does the separate installed MO reactor
boarding/evacuation result.

On the published health-only source tree
`4bfbd6c138a9a2c6545fc0166fcf6a49d14f3c0a`, a real enemy temporal Attack
against an ordinary paid $200 plant, earlier damaged from HP 200 to 140,
left the 105 nominal contribution in the player's ledger while warped.
A sustained real temporal attack then erased that same paid building:
despite HP 0, destruction and unspawn at completed tick 83, its household
still received the ghost +105. The world warp power handler had a distinct
notification symbol from the object-local handler; the former was never
delivered.

The correction delivers only the existing world power subscriber's route
for positive generators. It removes a registered entry while warped and
adds it exactly once on release at then-current health and roster. Live
positive-source, current-owner and uncaptured-neutral guards prevent
misapplied entries. The existing EMP gate avoids unchanged effective-power
notifications, and ordinary health, ownership and unspawn paths retain
their previous semantics. Object-local and unrelated world radar and
superweapon notification routing is not widened.

| Ordinary authored action | Baseline | Corrected |
| --- | --- | --- |
| Real damage (HP 140) | Plant 105, house 1105 | Same |
| Warp active, completed tick 63 | Plant 105, house 1105 | No registered plant entry, house 1000 |
| Stop/release, completed tick 64 | Plant 105, house 1105 | Plant 105, house 1105, one restore event |
| Actual paid wrench repairs | House 1120 → 1135 → 1150 | Same; $30 paid |
| Sustained temporal erasure, completed tick 83 | Destroyed/unspawned plant still contributes 105 | No entry, house 1000; no second removal |
| Actual engineer capture after release at HP 80 | House 1060 before warp, new owner receives 60 | Old house 1060 → 1000 → 1060 → 1000, new owner gets 60 once |

The actual authored 12-frame EMP overlap removes the registered nominal
during the warp, resumes only the nominal 105 on release while EMP is
still active, and restores effective generation 1105 at EMP expiry tick 72.
There is no redundant zero-delta effective-power event. This is the tested
overlap, not arbitrary simultaneous-hit parity.

Two genuine ordinary paid infantry in a genuine paid Bio Reactor are also
covered: stock/default +100 each yields host 350/house 1350, authored +50
each yields host 250/house 1250. The house falls to 1000 while warped, the
usual rejected evacuation order preserves the same limbo occupants, and
actual release restores the corresponding full contribution. Subsequent
ordinary evacuation removes both bonuses (host 150/house 1150). No
garrison mutation or direct health/power assignment was used. A genuine
map-authored neutral engineer-only generator remains unregistered across
warp/release, then real engineer capture registers its +150 once. An
ordinary negative-power consumer retains its previously established drain
60 throughout warp/release.

The expanded baseline, running these identical 23 tests, had 17 passes and
six failures (1,387 assertions). Eight unchanged control projections
(ordinary damage, negative drain, lethal hit, EMP, rounding, capture,
negative warp and neutral warp/capture) are byte-identical across baseline
and corrected runtime when comparing the complete events and 642 per-tick
hash samples. Separate same-build repetitions compare the full action,
event and hash traces of each changed case.

## Evidence and remaining boundaries

The directly affected initial runtime suite passed 137 tests in 13 files
(2,666 assertions). After a type-safe call-only refinement and rebase on
exact published trace/actual-stock tree
`4ac3d8e760b3797263ca3029701d7161e4c53cab`, the corrected combined
source plus independent packaging README change was validated at local
exact tree `612d05f64a575b23daab0db83f5e7b395ffb72ad`. Both entry and
e2e TypeScript checks passed; 27 core/ExtraPower tests in three files
passed (1,673 assertions, zero failures). The new 12-scenario ordinary
Chromium gate completed in 147.0.7727.0 with 1,017 matched repeated
per-tick hashes and identical event traces, no external requests,
WebSockets or page errors.

Four independent adjacent Chromium gates on the same exact combined
source also passed: Ares EMP/temporal presentation (13 cases, 942
attached/detached simulation samples), Phobos power plants (15 worlds,
295 strict continuation ticks), real local two-browser terminal
synchronization (delayed final consumption, terminal tick 16/hash
658491211 on both peers and matching normal Score route), and real
local two-browser mixed-force play through its actual final outcome
(1,587 matching authoritative ticks, final hash 3492891749). All five
gates exited zero without unexpected external requests or page errors.
The 60-test Python package/workflow suite also passed on the combined
source with the independent MO operator README update. These qualify
affected source paths, not a fresh full suite or an already delivered ZIP.

This change does not qualify
native Chronosphere building relocation, scripted roster changes while
warped, active temporal checkpoint restoration, original-content temporal
combat, unrelated world notification paths, physical-device or stock-client
crossplay, or whole-game parity. An exploratory authored Chronosphere
building activation did not reach the real warp/relocation route, so no
speculative spawn/limbo fix or qualification was included.
