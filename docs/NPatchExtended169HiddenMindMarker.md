# NPatch Extended #169: hidden temporary mind-control marker (B64)

[The author's #169 manual, 30 December 2010, section 3 item 64](https://ppmforums.com/topic-29537/npatch-extended-finally-released/) describes the original temporary mind-control head ring exposing a cloaked target, and says the cloaked target should have no ring. The independent [Phobos project documentation](https://github.com/Phobos-developers/Phobos/blob/develop/docs/New-or-Enhanced-Logics.md) identifies the retail ordinary marker setting `[CombatDamage] ControlledAnimationType` as separate from its own custom warhead marker. The [Ares Dominator documentation](https://ares-developers.github.io/Ares-docs/new/superweapons/types/psychicdominator.html) distinguishes the permanent-control animation. No Phobos per-warhead behavior or permanent-control marker is changed.

The frozen B45 runtime had no temporary ring renderer at all; its existing Dominator child-animation path only rendered permanent capture. This bounded #169 candidate consumes an explicitly authored nonempty ordinary marker name, using that existing child-animation path when an ordinary live spawned subject is actually linked to a living controller whose live roster contains that subject and whose owner agrees. A genuine cloak suppresses the marker itself for **all** viewers. The ordinary entity cloak plugin still decides visibility of the unit, so its current owner, ally and unbound viewer retain their authorized view and the hostile viewer sees neither body nor ring. Existing selected controller and nested transport link rendering is unchanged. The marker is recreated on actual decloak if the relation remains, and removed on recloak or release. Missing/empty/None/Null marker names do not infer an animation. Non-#169 profile and permanent-control branch retain existing behavior. This is presentation only.

## Exact authored lifecycle

Frozen B45 parent `85eeb1f01359ed895496877a07fe0a9c2aac2fc5`, tree `0d72318b36b70b51a3f5e1d67c0e5ed274d02d84`. Actual GameFactory match, real controller projectile and subject's real weapon order with DecloakToFire, timed ordinary cloak and real hostile lethal attack. Initial allied diplomacy is authored (Blue and Azure allied, Amber hostile); no control, cloak, HP or weapon state is inserted by the test. The subject is acquired while exposed, genuinely cloaks while held, actually decloaks by firing, recloaks, and is released by the death of its controller. This qualifies the ongoing live relation, not a new targeting rule for acquiring an already-undetected cloaked object.

| Phase | Tick | Relationship | Render state |
|---|---:|---|---|
| Initial | 5 | Amber original owner, no relation | no marker |
| Acquisition | 6 | controller 4, subject belongs to Blue | authored temporary animation present |
| Auto cloak | 53 | same active reciprocal relation | no child marker in any view; owner and genuine ally still see unit, enemy does not |
| Actual gun shot | 60 | same relation | decloaked, marker restored |
| Auto recloak | 112 | same relation | marker disposed |
| Controller killed | 122 | subject returned to Amber | no marker; visibility follows returned ownership |

The unchanged baseline passed two control groups and failed the two exposed-marker assertions (ordinary temporary marker missing). A separate mutation retaining the authored marker prerequisite but removing **only** the cloak veto passes three control groups and fails the genuinely hidden-marker assertion, proving that the B64 suppression is independently exercised. Final related gate 18 tests / 156 assertions passed, including nested-link visibility and existing Ares Dominator rules/permanent behavior. An uncloaked controlled subject preserves the same animation until controller death; genuine permanent capture doesn't receive the ordinary ring or release on controller death.

Headless deterministic geometry tests drive real render plugin updates and Three.js scene membership using a synthetic marker mesh at the final image boundary. Six compiled offline Chromium 147.0.7727.0 cases additionally construct actual production `Anim` and `ShpRenderable` meshes from a locally generated two-frame 4x4 indexed SHP and palette. The cloak/decloak case creates and disposes exactly two animations; 10 visible-mesh samples; the noncloaking case one creation/disposal and 20 mesh samples; zero marker meshes for hidden phases, stock, empty/none and permanent controls. No page errors, sockets or external requests. This is actual browser scene geometry/visibility, not a native screenshot or GPU pixel comparison.

```sh
cd redalert2
bun test --timeout 60000 src/test/game/NpatchHiddenMindMarker.test.ts src/test/game/NpatchNestedControllerLinks.test.ts src/test/compatibility/AresPsychicDominatorForceShieldSettings.test.ts src/test/compatibility/AresDocumentedBugfixes.test.ts
bun run typecheck:entry
bun run typecheck:e2e
bun scripts/qualify-npatch-hidden-mind-marker.ts
```

The exact native asset default, image, offset, timing, building or aircraft-specific behavior, original native pixels, custom warhead animation, stock marker restoration, invisible-target acquisition and permanent-animation cloak behavior are unqualified. This scoped authored-marker rendering uses no commercial game files.
