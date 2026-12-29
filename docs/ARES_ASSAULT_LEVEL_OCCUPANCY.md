# Ares Assaulter.Level: negative does not forbid ordinary garrisoning

The pinned [Ares 3.0 manual](https://github.com/Ares-Developers/Ares-Docs/blob/84147a4f224d106f3b1ab503a4a07bf8fed3d6ab/_sources/new/buildings/assaulter.txt) (blob 3b26a0d7f3e6f66dc5aa6ad156666c67246b7ca3) defines negative building level as unassaultable, and compares attacker/defender levels for assault. Pinned [Antares ordinary occupiers and specific assaulters](https://github.com/Phobos-developers/Antares/blob/9ae89e3296ac726b48863c634ea331e19eccf405/src/Ext/Building/Hooks.Trenches.cpp#L16-L81) (blob 652c136335cb7d62810bfb7ec8989fbad2f7d756) separates ordinary occupancy from the hostile, occupied building assault case. Its negative-level protection is tested only after the nonallied, already-occupied condition.

Previously the engine's existing garrison guard returned false for negative target level before checking live owner/alliance or occupants. Actual player Occupy orders consequently could not enter even an empty friendly or neutral building with that protection. The correction checks current world owner and alliance through the normal areFriendly predicate, then only tests the negative value for the nonallied already-occupied case. It does not change the normal occupation acceptance rules, type whitelist, ownership, capacity, temporary capture, exit, assault-level comparison, or stock route. No new hostile assault or damage behavior is implemented.

Thirteen authored GameFactory worlds with genuine ordinary Occupy and DeploySelected commands, real limbo/owned membership and stable checkpoint capture cover:
- omitted, zero, positive level ordinary own-building occupancy; negative level restores the same two-entrant behavior and evacuation;
- initially neutral negative/omitted buildings temporarily claimed by Blue, second same-owner entrant, actual reversion to initial neutral owner on evacuation, then Amber can ordinarily enter;
- explicitly allied negative/omitted buildings preserve the engine's existing ordinary allied occupancy behavior, with original allied owner unchanged;
- hostile empty nonraidable building denied; empty Bunker.Raidable negative/omitted accepts Blue and restores Amber when emptied;
- negative does not bypass an authored occupant whitelist or capacity 1; the allowed first unit enters, while a second is refused when full;
- a high-level enemy infantry authored with Assaulter=yes and Assaulter.Level=15 cannot join/assault the occupied negative-level building in the current engine; normal occupant identity/health and ownership remain intact.

The last check proves preservation of existing hostile rejection, not implementation of Assaulter=yes. This negative-level patch alone did not establish positive/equal-level hostile assault. The separate [bounded nonoccupier assault slice](ARES_HOSTILE_ASSAULT_RUNTIME.md) addresses the ordinary explicitly authored route without changing this guard; dual flags, exact native damage/presentation/iteration and native allied occupancy remain unqualified. Native visual/audio, installed-game/mod and online multiplayer parity remain unqualified.

Run `bun test src/test/game/AresAssaultLevelSkirmish.test.ts` and the source-only offline browser gate `bun scripts/qualify-ares-assault-level.ts` inside redalert2.
