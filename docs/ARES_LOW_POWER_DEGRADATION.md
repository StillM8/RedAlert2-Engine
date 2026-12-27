# Ares ordinary low-power building degradation

This bounded correction targets actual ordinary building health and destruction
on the engine's existing base-second pulse. Pinned reference:
[Ares manual](https://github.com/Ares-Developers/Ares-docs/blob/84147a4f224d106f3b1ab503a4a07bf8fed3d6ab/_sources/new/buildings/trivialstructuredamage.txt)
and [Antares 3.0p1 House hook](https://github.com/Phobos-developers/Antares/blob/419626d27878b051dbbd762e28b3e894c7c48dee/src/Ext/House/Hooks.cpp#L225-L260).
With `Degrade.Enabled=yes`, signed negative Power means a consumer and
positive/zero means a normal structure. The per-type amount and fraction
override the global defaults. Omitted global `Degrade.Percentage` uses
ConditionYellow; explicitly authored zero remains zero. The actual strength
fraction is compared strictly with the threshold before each pulse; a pulse
may cross the threshold, with no artificial HP clamp.

Natural degradation now uses the configured standard C4 warhead's existing
ordinary direct-target damage path, without a source object/house or radius
detonation. Valid lethal damage removes a real building from its owner/world/
map occupation and power ledger, publishes an unattributed ordinary destroy
event and loss, and subsequently allows the existing ordinary game-end test.
No degradation kill or bounty is credited to either player. Direct positive,
half/zero Verses and immune ordinary-body cases are exercised without
modifying the shared Warhead, PowerTrait, HealthTrait, or defeat paths.

Author-owned authored fixture tests: `redalert2/src/test/game/ObservedAresLowPowerDegrade.test.ts`.
Test worlds cover fractional/percentage/default thresholds, positive and zero
Power vs negative Power, per-type amount/threshold, zero amount, disabled/
absent controls, normal other house, a real $100 recovery plant paid/placed
then sold for $50, source-less zero-threshold lethal and nonlethal ordinary
controls, and genuine sole-asset defeat in normal and short-game modes.
The terminal fixture uses the supported WithConst country start and proves
the whole initial Blue owner roster is only its FRAIL building. A prior
diagnostic fixture accidentally retained the ordinary starting VAN; it is
not accepted as terminal-defeat evidence.

Out of scope: authored DamageDelay/per-house cadence, country/house Degrades
flags, malformed C4 rules, named shield/effect interactions and native/formats
or target-content parity. The existing independent partial-HP power-ledger
notification mismatch is not changed here: removal of a destroyed generator
is verified, not recalculation of healthy fractional generation. No active
checkpoint schema is added. The compatible deterministic simulation profile
requires a shared marker on integration because opt-in rules can now change
live state. An authored-data test is not original game/mod asset validation.
