# Phobos v0.4.0.2: per-provider FactoryPlant filters

This bounded economic contract applies only to the explicitly selected Phobos edition and real, ready buildings using FactoryPlant. A nonempty allow-list requires the requested techno type. A matching deny-list excludes it even if allowed. Empty lists remain ordinary providers; named lists resolve against the loaded techno registry. Unknown list entries do not designate an existing type.

Pinned references: [fixed/improved manual](https://github.com/Phobos-developers/Phobos/blob/ed7fe84ac4f6b4d9cef0edc6e32ec5eb45f3a01c/docs/Fixed-or-Improved-Logics.md#allowed--disallowed-types-for-factoryplant), [house price calculation](https://github.com/Phobos-developers/Phobos/blob/ed7fe84ac4f6b4d9cef0edc6e32ec5eb45f3a01c/src/Ext/House/Body.cpp), [price/refund hook](https://github.com/Phobos-developers/Phobos/blob/ed7fe84ac4f6b4d9cef0edc6e32ec5eb45f3a01c/src/Ext/TechnoType/Hooks.cpp).

The pinned implementation computes a restricted-provider category multiplier independently, adjusts its reduction using FactoryPlant.Multiplier, and multiplies that result into the existing price factor. Accordingly the engine keeps its existing unrestricted Ares price group and a separate selected restricted group. Both use the authored Ares modifier; e.g. ordinary .6 and eligible restricted .5 with modifier .5 produce .8 × .75 = .6 of list price ($120 of $200), while the same stock rules ignore the filter and apply .5 to the single combined .3 factor ($130 of $200). Two restricted .5 providers give .25 before the Ares modifier, producing $125. A denied product only receives the ordinary provider's price. NPatch #169's existing organic-vehicle exclusion continues to take precedence; conventional vehicles and infantry are not automatically excluded.

The pre-existing common price seam serves ordinary tooltip, actual queue purchase, and actual recorded purchased value. Restrictions change quotes and new tickets rather than repricing previously committed queues. An authored campaign buys two differently priced infantry, two delivered vehicles (including the combined-profile organic exception), and a building. Sale, capture, new purchase, preserved paid building ticket and actual human resale exercise real orders. Strict cold continuation reproduces tick hashes and price/wallet/ownership/queue changes.

Limits: not a claim of native float rounding, pathological mixed sign/extreme ranges, duplicates across type registries, AI/limbo/native DLL timing, exact native refund behavior, original save or installed-mod/crossplay/Apple release. The defense and aircraft quotes are checked, not actual paid delivery. Existing engine refund semantics are retained (the paid purchase value, not the current replacement quote).

From redalert2:
```sh
bun test src/test/compatibility/PhobosFactoryPlantFilter.test.ts
RA2_CHROMIUM=/path/to/chromium bun scripts/qualify-phobos-factory-plant-filter.ts
```
