# Ordinary solo campaign transport script: wait until fully loaded

The official FinalAlert2 editor's published
[team mission enumeration](https://github.com/electronicarts/CNC_TS_and_RA2_Mission_Editor/blob/6abf0f557469baea73079c6bf6550709e2e3584e/MissionEditor/ScriptTypes.cpp#L46-L93)
and [mission help](https://github.com/electronicarts/CNC_TS_and_RA2_Mission_Editor/blob/6abf0f557469baea73079c6bf6550709e2e3584e/MissionEditor/ScriptTypes.cpp#L207-L218)
identify ScriptType **43** as waiting until team transports are full.
The pinned community matched retail YR 1.001 CD source
([c2166a4](https://github.com/gibbo101/ra2-decomp/tree/c2166a428ebb1393ed1ec78b404eecdb1d9e803d),
target MD5 `937b14db32f07ee47e92a8114ebdbdde`), marks
`TeamClass::TMission_FULLY_LOADED` 0x006EE1F0 as MATCH in
[its progress report](https://github.com/gibbo101/ra2-decomp/blob/c2166a428ebb1393ed1ec78b404eecdb1d9e803d/data/progress.csv).
The corresponding [native routine](https://github.com/gibbo101/ra2-decomp/blob/c2166a428ebb1393ed1ec78b404eecdb1d9e803d/src/team.cpp#L2230-L2240)
waits if any member's maximum passenger count exceeds its actual
cargo count. It advances only when every member satisfies that check.

The previous implementation refused the whole unsupported ScriptType
program. In the authored RED, a natural elapsed-time trigger created a
carrier and rider, but both remained idle, healthy and unboarded through
tick 430 with no objective or victory.

The narrow admitted program is one initial ordinary explicit boarding
instruction (14,0), one wait (43,0), one real Ground waypoint move,
ordinary unload, then supported ownership/flag instructions. It
requires the already-proven conventional one carrier/one ground infantry
pair, a one- or two-seat host, one size-one rider with no separate
capacity, and no unusual passenger/payload authoring. The ordinary
transport task still owns genuine approach, queue, load, limbo and
unload. The wait reads the live exact held member and passenger count;
it does not enqueue another task, invent extra cargo, or grant an
objective when the hold is partial. Unknown, stale, exceptional and
misplaced program forms still fail closed. This is not general
arbitrary formation/full-transports parity.

In the author's real campaign fixture both controls genuinely load
the same rider at tick 45. The one-seat host then completes the wait,
travels to the authored destination, unloads and transfers its rider;
the actual campaign script wins at tick 213. The two-seat host with
only one rider remains at its original cell, at ScriptType 43, with
the exact live cargo and no objective or result through tick 430.
Recorded replay reproduces all rows in both bounded cases. Strict
settled-wait checkpoint resume works in both; the actual in-flight
boarding checkpoint remains refused. The existing stock team marker
still gates script execution, and a new global content marker
`stock-team-wait-fully-loaded-v1` gives old and new prepared games
distinct fingerprints, including otherwise unchanged profile streams.

All maps/rules/inputs are independently authored. No installed native
game, general campaign completion, physical-device LAN or CnCNet
crossplay is established by this correction.
