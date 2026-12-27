# Native initial alliance projection (offline XNA 2.12.10 / installed YR patches)

This is a session-setup compatibility increment, not a public CnCNet connection,
native binary execution, or lockstep equivalence claim.

## Version-pinned behavior

- [XNA 2.12.10 AllianceHolder.cs, 01c8f48](https://github.com/CnCNet/xna-cncnet-client/blob/01c8f48e5842b98cc51dd5ab1d1cf3a11c2a598d/DXMainClient/Domain/Multiplayer/AllianceHolder.cs)
  groups resolved players by four explicit/assigned teams and emits
  `[MultiN_Alliances] HouseAllyOne=...` etc. Targets are zero-based native
  assigned house array indexes, **not** player color, launcher perspective,
  starting waypoint, or one-based MultiN labels. Every other member of a
  team receives a reciprocal link. A singleton team has no links; its original
  label cannot be reconstructed from the final launch manifest.
- [Installed yr-patches 326e828 predetermined_alliances.c](https://github.com/CnCNet/yr-patches/blob/326e828e645dc8b3fac0a6dcb4a64c7af6ec762f/src/spawner/predetermined_alliances.c)
  applies each entry to HouseClassArray source index N-1 and reads target
  indexes as native house IDs. Missing or -1 values are ignored.
- [Installed yr-patches 326e828 load_spawn.c](https://github.com/CnCNet/yr-patches/blob/326e828e645dc8b3fac0a6dcb4a64c7af6ec762f/src/spawner/load_spawn.c)
  loads predetermined alliances after Assign_Houses and before selectable
  starts. This initial operation is independent of the Settings AlliesAllowed
  dynamic permission (default false). The same file disables stock ally-team
  logic/stock alliance callbacks under the spawner.

The projection qualifies normal symmetric team cliques only. Unknown fields,
invalid or duplicate links, links to self or absent houses, non-clique/directed
custom INIs, unresolved house colours/sides, spectators and contradictory
human house overrides are rejected rather than silently guessed. It uses the
same pinned color-sorted human / appended AI roster as fixed-spawn projection.
Unlike fixed-spawn projection it does not need the final map or a resolved
starting waypoint, since the final alliance entries already determine links.
Native random-start/observer gameplay remains unqualified.

## Project runtime

`bindCnCNetInitialAlliances()` uses explicitly supplied engine game options,
exact human names and AI roster ordinals to bind native MultiN to canonical
engine PlayerList indices. It retains the actual bound engine roster so stale
reordered options, missing players, noncombatant endpoints and duplicate
pairs fail closed. This is not a general package country or palette mapping.
The caller must independently match those and other launch settings.

The explicit offline `GameOpts.cncNetInitialAlliances` plan is consumed by
GameFactory before map objects and shroud are initialized; `AlliesAllowed`
does not erase predetermined allies. The existing normal in-game alliance
toggle gate still respects dynamic permission and map restrictions. Ordinary
lobby teams and campaign setup remain on their original paths; a native
multiplayer plan cannot be applied to a campaign. Replay JSON retains the
explicit plan and roster, and the project reinitializes it on a replay rebuild.
No arbitrary native file paths are opened and no launch manifest automatically
overrides a normal play session.

For two locally selected final peer launch manifests:

```sh
bun scripts/qualify-cncnet-replay.ts initial-alliance-compare FIRST-spawn.ini SECOND-spawn.ini
```

Exit 0 means the projected normal-launch house roster, initial alliance groups,
and alliance-change permission match; 1 means a difference; 2 is inconclusive.
The output identifies categories only, never player names or endpoints.

Asset-free authored regression:

```sh
bun test src/test/network/CnCNetInitialAlliances.test.ts
RA2_CHROMIUM=/path/to/chromium bun scripts/qualify-cncnet-initial-alliances.ts
```

The authored map has two humans and one AI, whose color is lower than either
human. The project roster is deliberately in the reverse human order. Both
native launch perspectives load the same initial human alliance; Blue's initial
shroud reveals Amber's distant starting cell. The normal player alliance-break
action is ineffective if native `AlliesAllowed=false` and effective when true.
An independently authored ordinary engine lobby with explicit teams supplies
both control scenarios; a different launch proves the native AI house index
binds to the AI, not its color or the human list position. No installed assets,
stock executable, network services, or actual peer recordings are involved.
Full stock-client initial alliance observation, native directed custom links,
native spectators and mixed-client gameplay remain unqualified.
