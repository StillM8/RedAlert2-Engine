# Ares 3.0: evidence index, not a support score

This is a source-only map of the [pinned upstream manual](https://github.com/Ares-Developers/Ares-Docs/tree/84147a4f224d106f3b1ab503a4a07bf8fed3d6ab/_sources), compared with this engine's recorded baseline `c0e100c`. The index includes paths, source lines, hashes, technical identifiers and local test references; it contains no original game data or upstream manual bodies.

The [page ledger](mod-qualification/ares-3.0/pages.tsv) covers 404 text pages: 237 feature pages, 143 bugfix pages, and 24 indexes/reference pages. The [declaration ledger](mod-qualification/ares-3.0/scoped_keys.tsv) has 944 scoped occurrences, including 26 references/examples; duplicate spellings in different contexts are intentional. [Evidence](mod-qualification/ares-3.0/evidence.json) identifies exactly what the engine checked and what remains unverified. A dash in the evidence column means no test reference. An unclassified entry is not a failure and finding a spelling is not a gameplay pass. Examples of bounded evidence are ordinary boarding, [aircraft dock reload](ARES_DOCK_RELOAD.md), [ground self-reload](ARES_GROUND_AMMO.md), [ground weapon cost/fallback](ARES_WEAPON_AMMO.md), and [the authored ground/naval carryall hold](ARES_CARRYALL_GROUND.md). The reconciled candidate is exact local source `eda56f791bf97a397897ac1550576628e5c89877`; the page ledger now has 29 verified-partial pages, 351 unclassified pages and 24 references/index pages. This corrects the stale carryall classification and adds specific later country-start, docking sale, victory, guard, production, cash and infiltration contracts, including the later bounded [building upgrade slots](ARES_BUILDING_UPGRADES_RUNTIME.md) and [permanent plans](ARES_UPGRADE_FACTORY_PLANS_RUNTIME.md). Neither a page status nor the absence of a confirmed-unsupported page label establishes completion of every feature on that page, native DLL/timing parity or completion of any mod. The older Ares matrix covers additional partial runtime paths not yet linked to each pinned page.

To regenerate from local Git checkouts containing the two exact pinned commits:

```sh
out=$(mktemp -d)
python3 scripts/inventory-ares-manual.py --docs ../Ares-Docs --engine . --out "$out"
for name in pages.tsv scoped_keys.tsv stale_catalog_paths.txt summary.json; do
  cmp "docs/mod-qualification/ares-3.0/$name" "$out/$name" || exit 1
done
```

The generator reads the upstream Git objects at the pinned commit, not a changing website. The baseline labels and path-match counts describe that baseline only. New capabilities should get concrete red/green runtime tests and separate edition-specific evidence.
