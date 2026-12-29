# Installed stock multiplayer map catalog

For an unmodded RA2 or Yuri's Revenge installation imported into the local
engine, the map picker now supplements the configured catalog with the
installed game's mounted stock catalog. This restores installed official maps
that a bundled remote-oriented catalog would otherwise hide. An exact existing
configured entry keeps its filename identity, title, modes and slot metadata.

Availability is checked after the existing deferred local map archives have
mounted, using mounted-member lookup and the same identity-safe loose-file
index as the map loader. A missing local catalog member is no longer offered
as an official map in the installed stock picker. This check does not open
map bodies, fetch remote maps, or treat a different same-name nested file as
the requested map. It is an availability check, not a substitute for actual
map parse and raw-content digest verification at selection or launch.

Existing loose/user map discovery takes priority over newly restored stock
entries. Active mods (including generic mods), explicit profile catalogs,
and CDN mode keep their existing behavior. Network map-transfer code and
map byte/digest/content identity validation are unchanged.

Synthetic tests exercise two competing catalogs, actual hash-only MIX
member lookup, a deferred map archive, available and absent maps, exact
duplicate metadata, a loose user override, nested map identities, and
unchanged CDN/mod behavior. No original game assets are included.

```sh
cd redalert2
bun test src/test/engine/InstalledStockMapCatalog.test.ts src/test/engine/EngineMapList.test.ts src/test/engine/VirtualFileSystem.test.ts src/test/engine/MapList.test.ts
```
