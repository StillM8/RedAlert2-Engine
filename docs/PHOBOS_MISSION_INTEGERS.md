# Phobos v0.4.0.2 campaign integers

To opt a YR data package into this particular interpretation, declare `Extensions=phobos-0.4.0.2` in its existing package-manifest `[General]` section. Merely calling a mod “Phobos”, shipping a DLL, using an event number, or declaring another revision does **not** select a variable dialect. The ordinary package selector, map import validation and game loader carry the declaration into a match. Its fingerprint distinguishes this edition; removing it restores the old content identity. This is a data-only contract, not a Windows DLL implementation.

## Which value is read?

The [pinned map hooks](https://github.com/Phobos-developers/Phobos/blob/ed7fe84ac4f6b4d9cef0edc6e32ec5eb45f3a01c/src/Ext/Scenario/Hooks.Variables.cpp) initialize globals from **rules**, whereas local declarations are read from the **scenario**. A shared numeric slot does not alias the two stores. The [pinned scenario reader](https://github.com/Phobos-developers/Phobos/blob/ed7fe84ac4f6b4d9cef0edc6e32ec5eb45f3a01c/src/Ext/Scenario/Body.cpp) takes the second comma-separated field of each `[VariableNames]` entry as its signed initial value; an omitted value means zero. The runtime deliberately reads the two sources separately before any rules/map merge. Plain families or undeclared editions retain the existing stock boolean/scope interpretation; unknown actions do not allow a partial trigger execution.

The [signed event checks](https://github.com/Phobos-developers/Phobos/blob/ed7fe84ac4f6b4d9cef0edc6e32ec5eb45f3a01c/src/Ext/TEvent/Body.cpp) drive 500–535: local/global destination, literal/local/global operand, and `>`, `<`, `=`, `>=`, `<=` or nonzero bitwise AND. These are standing conditions. The [signed actions](https://github.com/Phobos-developers/Phobos/blob/ed7fe84ac4f6b4d9cef0edc6e32ec5eb45f3a01c/src/Ext/TAction/Body.cpp) implement 501 and 504. They do not create a missing slot. Operation 8 complements the destination in 501 but **copies** the source in 504 at this pinned revision. Retail flag reads in this edition see the low byte, whereas extension operations see the whole signed value. Out-of-range integer results, divide by zero and bad shift counts are not claimed as valid native behavior; the engine ignores invalid operations rather than poisoning game state.

The user-supplied package and map remain read-only. The signed state and scope are hashed and serialized. A strict restore rejects different editions or key sets, duplicate IDs, invalid widths and missing state before mutating live variables.

## Qualification

In the authored campaign the rules and mission each declare slot 7. At launch they hold 70000 and -3 respectively. Selecting the first courier executes a local multiply and global-minus-local action, yielding 70015 and -15; an actual comparison trigger sets a mission flag. After a strict save and fresh-page cold restore, the other courier copies global slot 11's 256 into slot 7; a second comparison sets another flag. A missing declaration never matches zero. The same map under an unversioned package never executes even the otherwise valid stock tail action of the unsupported trigger.

From `redalert2/`:

```sh
bun test src/test/compatibility/PhobosIntegerMission.test.ts src/test/campaign/BranchingCampaignCheckpoint.test.ts src/test/game/TriggerManagerStateCodec.test.ts
RA2_CHROMIUM=/path/to/chromium bun scripts/check-phobos-integer-mission.ts
```

The browser fixture uses ordinary click-to-select UI handling, game turns and Replay save serialization, not installed retail art or native DLL execution. This does **not** qualify native save files, automatic inter-mission global transfer, alternate-route special names, arbitrary overflowing arithmetic, the optional end-of-mission variable file, or AI team variable actions. The package version opts into this tested integer subset, not unimplemented Phobos features.

## Random and printed integers (actions 502 and 503)

The [pinned action bodies](https://github.com/Phobos-developers/Phobos/blob/ed7fe84ac4f6b4d9cef0edc6e32ec5eb45f3a01c/src/Ext/TAction/Body.cpp#L171-L199) first look up the declared destination. For action 502 the engine draws only for a valid declared slot and an ordered inclusive signed interval. The draw comes from the match's existing saved RNG. For action 503 the full signed decimal is sent to the normal HUD message list without a CSF lookup: a stringtable key named `-15` cannot replace the displayed value. Missing slots do nothing, even when the selected slot exists in the other scope. Malformed/reversed intervals are ignored. This test does not establish the native Westwood/Phobos RNG sequence or mixed-client network sync.

The authored mission rolls into a global in the range -19..-11, displays both it and a separate negative local, and attempts to roll/print a missing variable. Before the patch both actions were unknown and the global stayed 70015. In current code the missing destination consumes no random draw. The same first post-save draw and both visible message texts are checked after creating a fresh browser page and restoring the pre-roll game. The focused test also compares the resulting full game PRNG state and verifies literal zero, inclusive endpoint and malformed-range controls. Add `src/test/compatibility/PhobosRandomMission.test.ts` to the preceding test command; the same browser script checks both workflows.
