# NPatch Extended #169: transported mind-control link rendering (B62/B63)

[The author's release manual, 30 December 2010, section 3 items 62–63](https://ppmforums.com/topic-29537/npatch-extended-finally-released/) describes the misplaced endpoint when a transport containing a controller boards a landing craft, and the need to select a carrier to view its rider's links. The two fixes are coupled in this renderer: the actual boarding action removes the infantry's spawned renderable. This candidate draws the existing active relation from the selected **spawned carrier**, not the nonspawned controller's last tile. It does not change any attack, passenger admission, survival, ownership, movement, hash or checkpoint rules.

The ordinary controller plugin retains its existing weapon and selection behavior. Under the explicit #169 profile, the factory also installs the link plugin on vehicle transport renderables. Its separate held-link effects read live cargo membership, not a stored or guessed back-reference. The scoped graph is a same-owner living infantry directly held in a living ground or water vehicle, or one same-owner ground vehicle holding that infantry inside an amphibious hover landing craft. Limbo, spawn, roster uniqueness, lifecycle, active actual controller and reciprocal spawned target identity are required. Unselected or invisible-to-viewer hosts dispose held effects; the existing shared-intel checks apply to both the host and controller. Parasite-weapon sources do not provide these links. Unloading and destruction dispose obsolete endpoint effects. Existing authorized own/allied cloak visibility remains; the hostile viewer receives no held effect for a genuinely cloaked controlled subject. B64's separate mind-control ring is not modified or qualified.

## Actual deterministic render evidence

Exact frozen B44 source `540ab841de25e48e08741478faa036f88d4ff8f8`, tree `301ea949c28d4c49bba8e53994a49bf34feeac12`. The authored fixture creates the actual game via the selected extension profile, controls the subject with a real fired weapon and uses serialized ActionsApi orders and turns to board, nest, move, unload and kill. A selected-unit model drives the production MindControlLinkPlugin and real Three.js MindControlLinkFx buffer geometry; no fake geometry or injected control/hold state. On the identical final fixture, the unchanged runtime passed two groups and failed three (no carrier effect), while the candidate passed the complete final fixture. This is deterministic renderer geometry, not a pixel/browser or original native executable comparison.

| Phase | Tick | Actual host endpoint (world position + line height) |
|---|---:|---|
| on foot, controller 3 controls subject 4 | 11 | (5696, 64, 5952) |
| inside VAN 5 | 56 | (5760, 64, 5504) |
| VAN 5 inside hover CRAFT 7 | 179 | (4992, 127.10315, 6272) |
| after actual craft move | 259 | (5150.09033, 123.23972, 6686.09033) |
| after craft unloads VAN | 306 | (4960.88721, 64, 6496.88721) |
| after VAN unloads infantry | 349 | (5078, 64, 6208) |
| after controller death, original owner restored | 365 | no link |

At each active phase the line ends at (6464,64,5696), the actual subject position. The moving carrier updates the same effect without a new allocation. Wrong-host selection, deselection, enemy vision, stock active-boarding refusal, unlinked nested cargo under both editions, actual nested carrier death, and controlled subject death while rider remains nested are controls. On-foot stock links and adjacent Ares parasite exclusions are unaffected.

```sh
cd redalert2
bun test src/test/game/NpatchNestedControllerLinks.test.ts src/test/game/NpatchControllerBoarding.test.ts src/test/compatibility/AresDocumentedBugfixes.test.ts
bun run typecheck:entry
bun run typecheck:e2e
```

This is a scoped candidate on the authored land-side hover landing craft path. Cross-house holds, other carrier classes, arbitrary nesting, alternate locomotor configurations, ocean traversal, bridge/air routes, hidden markers, native animation/pixels and nested strict restore are unqualified. B61's direct held-controller checkpoint rules are unchanged; no broad resolver was introduced.
