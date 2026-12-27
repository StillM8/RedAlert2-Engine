# Fixed-start co-op house bindings (offline, XNA 2.12.10 / installed YR patches)

This is a bounded compatibility increment for pre-placed ownership and scripted
house references. It does not start, emulate or contact the native CnCNet client.

## Pinned source contract

- [XNA 2.12.10 GameLobbyBase.cs, 01c8f48, WriteSpawnIni](https://github.com/CnCNet/xna-cncnet-client/blob/01c8f48e5842b98cc51dd5ab1d1cf3a11c2a598d/DXMainClient/DXGUI/Multiplayer/GameLobby/GameLobbyBase.cs#L1506-L1569):
  human MultiN ordering follows the resolved in-game colour, not Settings/OtherN
  order; AI slots follow humans in AI-roster order. SpawnLocations values are
  zero-based waypoint indices.
- [XNA ManipulateStartingLocations](https://github.com/CnCNet/xna-cncnet-client/blob/01c8f48e5842b98cc51dd5ab1d1cf3a11c2a598d/DXMainClient/DXGUI/Multiplayer/GameLobby/GameLobbyBase.cs#L1796-L1896):
  stacked starts are given distinct waypoint IDs pointing to identical cells,
  with changes made to both generated map and launch settings. Read the final
  pair rather than attempting to reproduce native randomness or inventing
  an original-map-to-generated-map mapping.
- [Installed yr-patches 326e828 selectable_spawns.c](https://github.com/CnCNet/yr-patches/blob/326e828e645dc8b3fac0a6dcb4a64c7af6ec762f/src/spawner/selectable_spawns.c)
  loads each MultiN value into the assigned house after Assign_Houses; absent
  starts default to -2. Unknown native start selection cannot be projected.
- [YRpp HouseClass.h, d846d15](https://github.com/Phobos-developers/YRpp/blob/d846d157bf6c37c8b53486fa1a4cdb0674d5e89f/HouseClass.h#L165-L167)
  defines the eight Player-at-start special IDs 4475 through 4482.
  [ScenarioClass.h, d846d15](https://github.com/Phobos-developers/YRpp/blob/d846d157bf6c37c8b53486fa1a4cdb0674d5e89f/ScenarioClass.h#L152-L154)
  identifies HouseIndices as the starting-position to assigned-house mapping.
  The project accepts the corresponding Spawn1..8 identifiers noted by the XNA
  source and Player-at-start names/numbers. This is source-based behavior; a
  real installed YR stock match must still independently observe the ownership.

## Project runtime and diagnostics

The lobby shows dense preview slots. A sparse map with waypoints 0, 2 and 5
therefore has UI slots 0, 1 and 2, but the runtime players must record actual
waypoint IDs 0, 2 and 5. Their initial cell, pre-placed ownership, trigger
actions and future start-based references then agree. Multiplayer starting-house
aliases resolve only a single non-neutral non-observer player at that waypoint;
missing/ambiguous slots do not fall back to their nickname or country.
Ordinary campaign named houses retain existing behavior. This does **not**
implement native scenario-global house ordinal lookup for any other numeric ID
or reinterpret arbitrary MultiN strings as waypoint IDs.

For user-supplied locally accessible FINAL generated launch/map pairs:

```sh
bun scripts/qualify-cncnet-replay.ts fixed-spawn-compare peer1-spawn.ini peer1-spawnmap.ini peer2-spawn.ini peer2-spawnmap.ini
```

Exit 0 means the explicit bindings match; exit 1 means the comparison identified
the first differing MultiN; exit 2 means inconclusive input. The report does not
include names or endpoints. It checks only the launch-roster association, native
colour/side indices, waypoint ID, dense preview slot and exact cell. It doesn't
certify the generated files' full bytes (use generated-map comparison) or
settings (use existing launcher comparison). It rejects unresolved/random
starts, spectators, duplicate colours or waypoint IDs, missing waypoint cells,
human overrides not written by the pinned normal launcher, and ambiguous
waypoint syntax. Distinct IDs at the same cell are reported as stacked, not
treated as qualified starting-unit placement.

For the independent authored co-op fixture:

```sh
bun test src/test/network/CnCNetFixedSpawnPlan.test.ts
bun scripts/qualify-cncnet-fixed-spawns.ts
```

Three players (two humans plus a lower-colour AI) use sparse waypoints and
four map-authored pre-placed technos. The local browser reads synthetic
spawn.ini and spawnmap.ini files from both perspectives; actual MapFile and
GameFactory play the scenario, so the 4475 trigger transfers an originally
neutral depot to the player at waypoint 0 and a player-owned scout moves
through real engine turns. An independent hand-authored match uses literal
owner names and ordinary explicit lobby positions. No installed proprietary
assets, stock executable, remote lobby, service connection or live game data
are required. The explicit side/color-index correspondence in this fixture
is not a general mod country/colour binding: that requires independently
identified package-specific mappings. Native stacked initial unit placement,
random start assignment, spectators, native alliance ordering, other native
house effects and mixed-client lockstep remain unqualified.
