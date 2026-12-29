# NPatch Extended #169 B89: special target selection and preview cleanup

LH_Mouse's [#169 manual, section 3 item 89](https://ppmforums.com/topic-29537/npatch-extended-finally-released/) describes abandoning a superweapon's target display when the user selects repair, sell, or recalls units by number key.

The independently authored fixture uses the shipping Combatant UI sidebar/HUD listeners, real keyboard binding and number-key dispatch, WorldInteraction, UnitSelectionHandler, RepairMode/SellMode, SpecialActionMode and SuperWeaponFxHandler. Only external input, audio and asset/rendering boundaries are adapted. At the Chronosphere source click, the actual FX creation path adds an independently authored Three ring to the production renderable container. The fixture observes actual scene membership, pointer identifiers, modes, selection and geometry/material disposal events.

**Original B89 was already working in this engine slice.** On B59 both profiles removed the live preview, reset the pointer, entered RepairMode/SellMode or restored the actual populated control group, and did not launch the abandoned superweapon. New repair/sell target clicks dispatch the correct structure; the recalled group issues an actual move. Repair/sell preserve the game hash, and group recall's intentional selection change matches ordinary recall without targeting.

**Adjacent real cleanup defect.** For all six cancellation cases, a subsequent genuine host teardown disposed the already detached preview geometry and material a second time. Two additional runs, invoking a legitimate later Chronosphere activation through the normal action queue with no fresh preview, also double-disposed the old preview on the real activation event before teardown. All eight original red cases fail only at the duplicate-disposal assertion; ordinary recall controls pass.

The candidate clears the retained preview reference before its existing remove/dispose operation. It does not change the UI mode transitions or simulation, so applies to both #169 and stock. The exact same initial cleanup and ordinary controls remain valid, and a later legitimate Chronosphere activation actually moves the source-unit to the destination without redelivering the old preview's disposal. An empty control group does not select any units and retains targeting until explicit cancellation. No action, map/game rules, checkpoint, hash-marker or input admission changes.

From `redalert2`:

- `bun test src/test/game/NpatchSpecialTargetCleanup.test.ts src/test/game/NpatchChronoHold.test.ts src/test/compatibility/AresSuperWeaponPostDependent.test.ts`
- `RA2_CHROMIUM=/path/to/chromium bun scripts/qualify-npatch-special-target-cleanup.ts`

The offline browser gate uses genuine authored geometry and the shipping lifecycle, excluding audio and retail assets. Other reference-circle visuals, native pointer playback and arbitrary superweapon modes are not classified by this proof.
