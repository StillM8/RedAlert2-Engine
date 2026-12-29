# Ares initial cargo is not an entry order

Source references: [pinned Ares initial payload](https://github.com/Ares-Developers/Ares-Docs/blob/84147a4f224d106f3b1ab503a4a07bf8fed3d6ab/_sources/new/initialpayload.txt), [specific passengers](https://github.com/Ares-Developers/Ares-Docs/blob/84147a4f224d106f3b1ab503a4a07bf8fed3d6ab/_sources/new/passengers.txt), and [Antares 3.0p1 creation path](https://github.com/Phobos-developers/Antares/blob/419626d27878b051dbbd762e28b3e894c7c48dee/src/Ext/Techno/Body.cpp#L816-L920).

A mod can author a carrier with an initial complement that it may not reload after deployment. The pinned source creates that complement directly inside the carrier. Ordinary boarding is a separate operation with authored Allowed and Disallowed type gates.

**Observed before the correction:** on B37 commit `57b936932b59234fafa12fed3afb825a5a2375b2` (tree `d6eb773c3f56f1337c9935e50b8ab3420831d23c`), a placed carrier and a paid factory carrier both lost their two valid-size authored riders when an allow-list excluded the riders, or an explicit deny-list named them. An unrestricted carrier correctly received them. Actual outside riders were refused and eligible workers could board.

**Bounded correction:** the initial-load path now uses the existing physical hold-capacity check without the entry type lists; actual admission still applies both lists with the deny-list winning. SizeLimit and size/seat capacity remain enforced, including on invalid authored overfill. Existing initial-payload type/recursive/host checks and owner, limbo, unloading and one-shot lifecycle paths are unchanged.

The offline authored qualification (`redalert2/src/test/game/AresInitialPayloadEntryLimits.test.ts`) compares placed and paid carriers (one $100 production ticket each), exact initial and paid cargo lists, owned objects and limbo status, hostile/ordinary admission and actual physical unloading/re-entry. Fourteen cases include whitelist, blacklist, overcapacity, oversize, size vs seat accounting, mixed infantry/vehicle cargo, invalid/recursive definitions, NoManualEnter and absent InitialPayload. Run from `redalert2` with Bun. The browser runner is `scripts/qualify-ares-initial-payload-entry-limits.ts`.

This is a restricted authored-world gameplay correction, not a native cargo geometry, invalid-definition parity, aircraft, active checkpoint or network certification. No new recursive-payload behavior.
