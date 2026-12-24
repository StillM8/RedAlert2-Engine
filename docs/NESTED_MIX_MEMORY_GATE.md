# Bounded shared storage for nested MIX archives

Opening a member of a nested archive previously passed the parent stream's
public buffer getter, which could materialize a separate copy of the
logical archive. The corrected internal path uses a bounded view of the
existing backing storage and maintains independent stream positions.
Copying array reads copy only the requested bytes. Name/hash-based member
opens, and malformed entry extents, remain constrained to the member's
logical bounds.

Public byte exports retain materialization behavior so an explicitly
exported copy can be modified independently of the parent archive. This
optimization does not change the parser into a general immutable-data API;
the engine's archive member reads remain read-only.

The authored fixtures check parent backing identity, alias resolution,
cursor independence, endian conversion, scalar/array/mapped read bounds,
malformed offsets, and isolation of explicitly exported bytes. Run:

```sh
cd redalert2
bun test src/test/data/MixSharedBacking.test.ts src/test/engine/VirtualFileSystem.test.ts
bun test
bun run typecheck:entry
bun run build
```

This source correction reduces redundant allocation. It is not by itself
evidence that a particular mod is playable, nor proof of the cause of an
unrelated renderer crash. Private installation-specific allocation
measurements and traces remain separate from the reproducible authored
regression and are not part of these public source files.
