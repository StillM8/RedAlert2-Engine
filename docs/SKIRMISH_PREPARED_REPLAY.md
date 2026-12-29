# Offline skirmish saves and replays: prepared content identity

A lightweight shell can have different rules from the game actually played after its deferred local map/gameplay archives load. New admitted offline single-human skirmishes now record the complete prepared graph's content identity and explicitly mark that recording policy as `offlineSkirmishContentIdentity: "prepared-v1"`. The same record carries the actual selected raw map digest.

Manual Load Game, automatic background recovery, replay selection, the independent replay viewer, and direct marked game resume verify that exact prepared identity. The viewer and game screen recheck the identity after game construction. An unavailable or changed content graph, malformed marker, or mismatched raw map does not qualify. Replay selection also invalidates a pending read when the selected row or screen changes.

Older unmarked recordings retain their existing viewer/raw-shell policy, including network recordings that happen to list one human; they are not silently reclassified or retroactively given a stronger identity. Legacy manual load validation is unchanged. Existing campaign identity checks retain their own scope.

## Reproduction

From `redalert2/`:

```sh
bun test src/test/gui/ReplaySelectionIdentity.test.ts src/test/gui/LoadGameScreen.test.ts src/test/network/SkirmishReplayContentScope.test.ts
RA2_CHROMIUM=/path/to/chromium bun scripts/qualify-skirmish-prepared-replay.ts
```

The browser fixture mounts a synthetic deferred map archive that also supplies effective rules. The shell identity differs from the graph that really ran the game. An ordinary player Move order reaches the fixture's destination, then the actual GameScreen manual and automatic checkpoint paths save at tick 54. Fresh independent pages reopen each checkpoint and reproduce every one of the remaining 272 ticks through the authored match outcome at tick 326. A separate fresh replay viewer also reproduces the recorded ending. Changing the effective authored rule is rejected before constructing a game; independently changing raw scenario bytes is rejected by the viewer and the actual game resume path. The unmarked legacy selector stays on its earlier policy.

All files are authored synthetic test data and browser-local storage. This test drives the actual admission, recording, replay and simulation paths with inert UI/audio dependencies and a flat synthetic terrain descriptor; it does not qualify the retail game's archives, original music, native client or public multiplayer.
