# Docked aircraft reload

Scope: [Ares aircraft-specific ReloadRate](https://ares-developers.github.io/Ares-docs/new/aircraftreload.html), introduced in 0.B and documented in 3.0. Each eligible aircraft at a UnitReload building accrues its own elapsed simulation ticks. Its type overrides the global interval, in game minutes. At a full interval it gains a single round; ReloadAmount and EmptyReloadAmount do not apply to aircraft. Undocking (even a redock in the same tick), becoming airborne, or reaching full ammo resets the interval. The existing non-aircraft manual dock reload path is separate.

The regression uses the production dock, dockable, reload and ammunition traits with different arrival times, aircraft rates and reserve slots. A second independent test world restores through the world checkpoint walk, rebinds the actual units and continues with equal ammo and pad state hashes. Invalid references or duplicate timer IDs are rejected before state assignment.

Older snapshots did not store these traits: they cannot recover a missing mid-reload clock. New trait records are version 1, still within the existing outer world snapshot. This changes deterministic state hashes, not a promise of mixed-version or native-client lockstep. The exact native frame rounding and whole-mod gameplay have not been qualified.
