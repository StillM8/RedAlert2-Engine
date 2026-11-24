# Deterministic identity

Deterministic state must refer to players and game objects by identities that
are stable across equivalent game construction and restore. Display labels and
JavaScript object references are not suitable serialized foreign keys.

## Player identity

- `Player.name` is a display/session string. Names are not required to be
  unique; empty and duplicate names are valid in the simulation.
- `PlayerList.addPlayer()` assigns `playerListIndex` from insertion order.
  This slot is the canonical player key for hashes, snapshots, and replay
  records. It is local to a game, not a globally persistent player ID.
- `PlayerList.getPlayerNumber(player)` resolves an object's current slot and
  rejects players that are not members of that list.
- `PlayerList.getPlayerByName(name)` is a boundary lookup. It throws when the
  name is absent or ambiguous. Any name-addressed lobby or session operation
  must handle that failure rather than selecting the first match.

Equivalent peers and reconstructed worlds must build their `PlayerList` in the
same canonical order. When recording replay action/event IDs, use the numeric
slot; the existing replay field remains one byte (0–255). Name-based APIs such
as chat/taunt recording still need an unambiguous name before they can resolve
that slot.

Alliances and gameplay relationships may hold live `Player` references while
the world is running. At a serialization boundary, encode the canonical slot
and resolve it against the destination world's `PlayerList`.

## Object and authored-definition identity

Use canonical game-object IDs for cross-object references in hashes and
snapshots. Do not serialize JavaScript object identity. Rebind authored rules
through their stable authored identifiers and validate that the resolved
definition is the expected one; do not substitute a player display name for a
simulation identity.

## Review and verification

When adding a deterministic reference:

1. Identify whether it is a display/session lookup or a simulation foreign key.
2. Use the `PlayerList` slot or canonical object ID for the latter.
3. Add a test for duplicate or empty display names where the boundary accepts
   names, and a cross-world restore/replay test where the state stores an ID.
4. Keep the replay wire format unchanged unless a separately reviewed format
   migration is intended.

The implementation is in `redalert2/src/game/PlayerList.ts`,
`redalert2/src/game/Player.ts`, and
`redalert2/src/network/gamestate/ReplayRecorder.ts`. Focused coverage is in
`redalert2/src/test/game/PlayerIdentity.test.ts`; run it from `redalert2/`:

```sh
bun test src/test/game/PlayerIdentity.test.ts
```
