# NPatch Extended #169 B10: opposing harvester Guard command

LH_Mouse's [Extended #169 manual, section 3 item 10](https://ppmforums.com/topic-29537/npatch-extended-finally-released/) documents prevention of the opposing harvester Guard exploit. B68 qualifies the existing engine's ordinary owner-validated command path; it does not change a runtime rule or infer a native multiplayer protocol.

The synthetic authored `GameFactory` skirmish begins with two human combatants, independent wallets of 1,000 credits, an Amber refinery and normal ground COLLECTOR belonging to Amber, and a map-authored ore overlay with nine bails worth 25 credits each. The real spawned harvester's automatic `GatherOreTask` collects ore at (31,25), carries two bails and performs the actual `ReturnOreTask`, docking and unloading to its owner's bank. No ore, cargo, task, credit or ownership value is fabricated after initialization.

In separate fresh games we approach the real active phases:

- Tick 35: cargo 1, `HarvesterStatus.Harvesting`, `GatherOreTask`.
- Tick 58: cargo 2, `HarvesterStatus.MovingToRefinery`, `ReturnOreTask`.

At each phase, Blue (opposing-house case) or Amber (owner-positive case) points at the real visible COLLECTOR, receives Select cursor and clicks through the shipping `DefaultActionHandler` and `WorldInteraction.handleDefaultClickAction`. Its actual UI selection contains the collector ID, with no simulation order from the click itself. The genuine registered `CombatantUi` Guard handler receives G through `KeyboardHandler`; Chromium dispatches real DOM keyboard events. Renderer/input adapters are inert, with no game art or audio. The independently repeated wire route uses `ActionsApi` to queue selection and ordinary targetless Guard, round-trips each through the real action factory, and enters the shipping `SoloPlayTurnManager` queue. Three attempts are recorded at ticks 35/38/41 or 58/61/64, including correct issuing house and ordinary `Guard` wire bytes. This is the targetless Guard command on the selected foreign collector, not Ctrl+Alt's distinct targeted GuardArea order.

The existing `SelectUnitsAction` resolves command selections only against the issuing player's owned objects. Its actual shared canonical order selection stays empty for Blue, independently of the visible inspected object in the UI. `OrderUnitsAction` also rechecks current ownership. Amber's own identical G input is retained in canonical order selection. It enters the actual unit-order harvester Guard callback/gather route; the test confirms this through task/explicit-gather state and actual altered payout cadence, not only a recorded action.

| Actual order / phase | Canonical order selection | Owner deposits (tick, credits) in the 700-turn sample |
|---|---|---|
| Foreign G key or serialized Guard, gather or return | Empty | (232, 1,050), (552, 1,100) |
| Same foreign visible inspection, no command | Empty | (232, 1,050), (552, 1,100) |
| Own G key or serialized Guard, gather | Actual collector ID | (211, 1,050), (531, 1,100) |
| Own G key or serialized Guard, return | Actual collector ID | (487, 1,050) |
| Own visible inspection, no command | Empty | (232, 1,050), (552, 1,100) |

The foreign attempts are recorded but cannot change the opposing harvester's actual work: every one of the 700 post-command engine hashes and detailed sampled simulation projections (harvester trait, task descriptors, ore, owner credits, location, dock and reservation) exactly matches the fresh no-command inspection control. The owner-positive key and wire traces also match every turn, but differ from idle, and real owner deposit remains possible. Both stock and #169 profiles pass; the simulation is unchanged. The foreign account stays at 1,000 throughout; each true payment zeroes cargo, releases the dock and reserve, and reflects two fewer actual ore bails.

Eight focused groups cover both profiles, both real phases and both ownership roles. Offline Chromium runs 24 independent authored scenarios, comparing 8,400 complete per-tick projections and engine hashes, without off-origin requests, sockets, console errors or page errors. This is evidence of the existing ordinary control path only. Strict checkpoint policy is unchanged; no save, broad task restoration, inactive or transferred-owner special cases, native multiplayer behavior, protected content, or other mod-specific harvester types are qualified.

From `redalert2`:

- `bun test src/test/game/NpatchForeignHarvesterGuard.test.ts`
- `RA2_CHROMIUM=/path/to/chromium bun scripts/qualify-npatch-foreign-harvester-guard.ts`
