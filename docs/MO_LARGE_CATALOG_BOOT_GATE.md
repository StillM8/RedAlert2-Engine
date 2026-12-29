# Large mod catalog startup resource bounds

Large building/animation catalogs can make speculative eager texture warming
too expensive. The engine now uses its existing demand-driven rendering
path on desktop when the combined building and animation count exceeds
1,024; mobile continues its existing lazy loading behavior and smaller
desktop catalogs retain the eager path. This count is a conservative
work bound, not a byte-level memory guarantee. No original rules, art
or animations are discarded.

When no decoder worker pool is available, the initial sound preparation
also avoids enumerating raw sound references for a worker that cannot
process them. The existing worker-enabled path is preserved.

The authored regression checks cover the count threshold and boundary,
mobile and small desktop behavior, workerless sound lookup, and distinct
raw-file predecode with a technical decoder stub.

```sh
cd redalert2
bun test src/test/engine/GameLoaderCacheLifecycle.test.ts
bun run typecheck:entry
bun run build
```

This document and the checked-in tests contain no installed artwork,
archives, sound, logs, owner-specific configuration, private-run measurements
or native binaries. An authored resource-policy test is not evidence of
complete named-mod gameplay, art coverage, recorded native replay or
Apple Silicon gameplay. Qualification on an actual licensed installation
is separate.
