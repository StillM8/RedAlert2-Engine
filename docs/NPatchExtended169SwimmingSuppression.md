# Extended #169: swimming infantry suppression

LH_Mouse's [NPatch Extended #169 manual, section 3 item 69](https://ppmforums.com/topic-29537/npatch-extended-finally-released/) describes keeping swimming infantry out of the prone response when attacked in water.

This narrowly scoped change skips starting or refreshing the ordinary ground suppression branch after a hit to infantry in the water zone under Extended #169. Ground suppression, existing suppression timers, hit damage, attack notification, the fraidy-cat scatter path, and other profiles remain unchanged. The public beta's earlier XP compatibility marker is retained, and a separate swimming marker excludes older peers only for this opted-in edition; the stock content hash is unchanged.

The authored regression uses actual terrain and game simulation, a real ordered gun hit, and both an initially spawned swimmer and one that enters the water from the shore. It checks ordinary and stock suppression, existing opt-outs, and the normal movement immediately following damage against the unsuppressed control. It observes the production infantry sequence selection functions without loading retail art or audio. It does not qualify prior land-origin suppression crossing into water, native animation timing, exceptional transport states or active task checkpoint restore.

## Qualification commands

Run from `redalert2`:

- `bun test src/test/game/NpatchSwimmingSuppression.test.ts src/test/compatibility/NpatchExtended169Selection.test.ts`
- `RA2_CHROMIUM=/path/to/chromium bun scripts/qualify-npatch-swimming-suppression.ts`
- `bun run typecheck:entry && bun run typecheck:e2e`

For a negative baseline, use a separate clean checkout of the candidate's direct parent and apply only the new test fixture, test cases and the hash-marker test edit. Run the same focused tests there before applying the runtime candidate. The provisional standalone beta port must pass these checks before publication.
