# Ares catalog audit — working-tree snapshot

This inventory is mechanically extracted from the current TypeScript catalog. It is a planning index, **not** an independent verification of each claim. Snapshot: November 2026; the working tree contains uncommitted changes, so this is not tied to a reproducible commit. Regenerate the tables after catalog changes and record the commit/dirty state.

**Later implementation:** The two `restored/multiengineer*` entries marked missing below describe this November snapshot, not the current code. The [current compatibility matrix](AresCompatibilityMatrix.md) reports the source-only skirmish and the remaining release-specific gates.

## Two independent inventories: do not merge their counts

`ARES_FEATURE_CATALOG` is indexed by 133 documentation leaves. `ARES_IMPLEMENTATION_CAPABILITIES` is a separate list of 26 MO-required implementation slices. The lists have different identifiers and scopes; a missing leaf status can coexist with a partial implementation slice. For example, the PCX leaf has a default missing status even though the PCX implementation slice and HUD path exist. Neither list is an exhaustive source-code call-site audit. A missing status means **unclassified or missing according to that record**, not proof that no code exists. Complete means complete only as claimed within that record, not MO parity.

This snapshot records 17 document records marked complete, 20 partial, and 96 missing. All 26 implementation slices report synthetic verification, not target-content verification.

## MO-required implementation slices

Statuses are written as complete, partial, or missing; verification is shown separately. A blank/complete status does not imply AI applicability or network certification. Notes and test names come from the records; verify them against the current files.

| ID | Parse | Model | Runtime | AI | UI | Save | MP | Verify | Tests | Dependencies |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| ares.customizable-insignia | complete | complete | complete | missing | complete | partial | partial | synthetic | AresInsignia.test.ts | ares.effective-ini |
| ares.customizable-veterancy | complete | complete | partial | missing | missing | missing | partial | synthetic | AresCustomizableVeterancy.test.ts | ares.effective-ini |
| ares.bounty | complete | complete | partial | missing | partial | missing | partial | synthetic | AresBounty.test.ts | ares.effective-ini, ares.dynamic-sides-countries |
| ares.reverse-engineer | complete | complete | partial | missing | partial | partial | partial | synthetic | AresReverseEngineer.test.ts, AresReverseEngineerTriggers.test.ts, AresFactoryOwnerPersistence.test.ts, AresTriggerEvaSound.test.ts, EvaQueue.test.ts | ares.effective-ini, ares.generic-prerequisites |
| ares.custom-superweapons | partial | partial | partial | partial | partial | partial | partial | synthetic | AresMentalOmegaSuperWeaponHost.test.ts, AresSuperWeaponAIHost.test.ts, AresSuperWeaponLaunchTargeting.test.ts, AresSuperWeaponAutoFire.test.ts, AresNuke.test.ts, AresLightningStormScheduler.test.ts, AresPsychicDominatorForceShieldSettings.test.ts, SuperWeaponEffectState.test.ts, ExtensionStateSnapshot.test.ts | ares.effective-ini, ares.target-filters, ares.superweapon-ai-targeting |
| ares.superweapon-ai-targeting | complete | partial | partial | partial | missing | partial | partial | synthetic | AresSuperWeaponAITargeting.test.ts, AresSuperWeaponAIHost.test.ts, AresSuperWeaponLaunchTargeting.test.ts, AresSuperWeaponAutoFire.test.ts, AresSuperWeaponTargetingCell.test.ts | ares.effective-ini, ares.target-filters |
| ares.superweapon-post-dependent | complete | complete | partial | missing | partial | partial | partial | synthetic | AresSuperWeaponPostDependent.test.ts, AresChronoWarp.test.ts, SuperWeaponEffectState.test.ts | ares.effective-ini, ares.target-filters |
| ares.chronoshift | complete | complete | partial | missing | partial | partial | partial | synthetic | AresChronoshift.test.ts, MoveTraitStateCodec.test.ts, MoveTraitLockstepHash.test.ts, ExtensionStateSnapshot.test.ts, SuperWeaponEffectState.test.ts | ares.effective-ini |
| ares.pcx-cameos | complete | complete | partial | missing | partial | missing | partial | synthetic | AresPcxCameos.test.ts, AresSuperWeapons.test.ts, AresCompatibilityScanner.test.ts | ares.effective-ini |
| ares.damage-particle-systems | complete | complete | partial | missing | partial | missing | partial | synthetic | AresParticleSystems.test.ts, AresDamageParticles.test.ts, AresDamageParticlesTechnoIntegration.test.ts, AresDamageParticlesRenderIntegration.test.ts, AresCompatibilityScanner.test.ts | ares.effective-ini |
| ares.weapon-visuals | complete | complete | partial | missing | partial | missing | partial | synthetic | AresWeaponVisuals.test.ts | ares.effective-ini |
| ares.custom-ivan-bombs | complete | complete | partial | missing | partial | missing | partial | synthetic | AresIvanBombs.test.ts | ares.effective-ini |
| ares.superweapon-availability | complete | complete | complete | partial | partial | partial | partial | synthetic | AresSuperWeaponAvailability.test.ts, AresSuperWeapons.test.ts, AresSuperWeaponPresentationAdapter.test.ts, AresCompatibilityScanner.test.ts | ares.effective-ini, ares.target-filters |
| ares.emp | complete | complete | partial | partial | partial | partial | partial | synthetic | AresEMP.test.ts, AresEMPulse.test.ts, WarheadAresEffectIntegration.test.ts | ares.effective-ini, ares.warhead-effects |
| ares.attach-effects | complete | complete | partial | missing | partial | partial | partial | synthetic | AresAttachEffect.test.ts, AresAttachEffectCombat.test.ts, AresAttachEffectRuntime.test.ts, AresAttachEffectTraitBridge.test.ts, AresAttachEffectPresentation.test.ts, AresAttachEffectLifecycleSeams.test.ts, AresAttachEffectRestoreDeterminism.test.ts, WarheadAttachEffectIntegration.test.ts | ares.effective-ini, ares.warhead-effects |
| ares.urban-combat | complete | complete | partial | missing | missing | missing | partial | synthetic | AresUrbanCombat.test.ts, AresUrbanCombatProjectileHook.test.ts, AresUrbanCombatRuntimeAdapter.test.ts | ares.effective-ini |
| ares.secret-labs | complete | complete | partial | missing | partial | complete | partial | synthetic | AresSecretLabs.test.ts, WorldStateSnapshotQualification.test.ts | ares.effective-ini |
| ares.chrono-prisons | complete | complete | partial | missing | partial | missing | partial | synthetic | AresChronoPrisons.test.ts, AresChronoPrisonBridge.test.ts, AresChronoPrisonIntegration.test.ts, AresChronoPrisonRuntimeDecision.test.ts, AresEmpTriggers.test.ts | ares.effective-ini |
| ares.firestorm-wall | complete | complete | partial | missing | partial | partial | partial | synthetic | AresFirestorm.test.ts, AresFirestormWallPresentation.test.ts, AresFirestormWallFlicker.test.ts, AresFirestormTriggerActions.test.ts | ares.effective-ini, ares.superweapon-charge-drain |
| ares.killing-drivers | complete | complete | partial | partial | partial | partial | partial | synthetic | AresKillingDrivers.test.ts | ares.effective-ini, ares.operator |
| ares.vehicle-thief | complete | complete | partial | partial | partial | partial | partial | synthetic | AresVehicleThief.test.ts, MindControlVehicleThiefLifecycle.test.ts | ares.effective-ini, ares.killing-drivers, ares.operator |
| ares.operator | complete | complete | partial | partial | partial | complete | complete | synthetic | AresOperator.test.ts, AresOperatorCloak.test.ts | ares.effective-ini |
| ares.powered-by | complete | complete | partial | missing | partial | partial | partial | synthetic | AresPoweredByObjectFactory.test.ts, AresPoweredByTrait.test.ts, AresPoweredUnitRuntimeDecision.test.ts, AresPoweredByPresentation.test.ts, ExtensionStateSnapshot.test.ts | ares.effective-ini |
| ares.superweapon-providers | complete | complete | partial | partial | partial | partial | partial | synthetic | AresSuperWeaponProviders.test.ts, AresSuperWeaponAvailability.test.ts | ares.effective-ini |
| ares.superweapon-presentation | complete | complete | partial | missing | partial | missing | partial | synthetic | AresSuperWeaponPresentationAdapter.test.ts, AresSuperWeaponPresentationRuntime.test.ts | ares.effective-ini |
| ares.ifv-modes | complete | complete | partial | missing | partial | missing | partial | synthetic | AresTechnoExtensions.test.ts, AresIfvRuntimeIntegration.test.ts, AresVoiceIfvRepair.test.ts | ares.effective-ini |

## Document-leaf inventory

These are individual catalog records. Rows marked missing require triage: first check the implementation slices and existing code for overlapping work, then determine target usage and the actual gap. Do not implement 97 features blindly based on this table.

| Documentation path | Capability ID | Runtime | Verification | Target usage |
| --- | --- | --- | --- | --- |
| new/additionalarmortypesandverses.rst | ares.additional-armor-types | complete | synthetic | unknown |
| new/alternatetheaterart.rst | ares.alternate-theater-art | complete | synthetic | optional |
| new/attacheffect.rst | ares.status-effects | partial | synthetic | required |
| new/avoidableinternalerrors.rst | ares.docs.new-avoidableinternalerrors | missing | unverified | unknown |
| new/chronoprisons.rst | ares.chrono-prisons | partial | synthetic | required |
| new/chronoshift.rst | ares.chronoshift | partial | synthetic | required |
| new/customanimationandprojectilepalettes.rst | ares.custom-animation-palettes | complete | synthetic | required |
| new/custombuildingfoundations.rst | ares.custom-foundations | complete | synthetic | required |
| new/customcameopalettes.rst | ares.custom-cameo-palettes | complete | synthetic | optional |
| new/customizableinsignia.rst | ares.customizable-insignia | complete | synthetic | required |
| new/customizableparachuteanimations.rst | ares.customizable-parachute-animations | complete | synthetic | optional |
| new/customizableveterancy.rst | ares.docs.new-customizableveterancy | missing | unverified | unknown |
| new/damageparticlesystems.rst | ares.docs.new-damageparticlesystems | missing | unverified | unknown |
| new/destroyunitsbyemp.rst | ares.emp-threshold | partial | synthetic | unknown |
| new/gunner.rst | ares.ifv-modes | partial | synthetic | required |
| new/hardcodedunitproperties.rst | ares.hardcoded-unit-properties | complete | synthetic | optional |
| new/include.rst | ares.effective-ini | complete | synthetic | required |
| new/infantryelectrocuted.rst | ares.docs.new-infantryelectrocuted | missing | unverified | unknown |
| new/killingdrivers.rst | ares.killing-drivers | partial | synthetic | unknown |
| new/lightningrods.rst | ares.docs.new-lightningrods | missing | unverified | unknown |
| new/listlengths.rst | ares.docs.new-listlengths | missing | unverified | unknown |
| new/looseaudiofiles.rst | ares.docs.new-looseaudiofiles | missing | unverified | unknown |
| new/makeinfantryowner.rst | ares.make-infantry-owner | complete | synthetic | required |
| new/miscellaneousmoddingenhancements.rst | ares.docs.new-miscellaneousmoddingenhancements | missing | unverified | unknown |
| new/mixloadingorder.rst | ares.docs.new-mixloadingorder | missing | unverified | unknown |
| new/mousesha.rst | ares.docs.new-mousesha | missing | unverified | unknown |
| new/newpoweredunitlogic.rst | ares.powered-by | partial | synthetic | required |
| new/operator.rst | ares.operator | partial | synthetic | unknown |
| new/pcxcameos.rst | ares.docs.new-pcxcameos | missing | unverified | unknown |
| new/projectiles/attachedsystem.rst | ares.projectile-extensions | partial | synthetic | required |
| new/projectiles/ballisticscatter.rst | ares.projectile-extensions | complete | synthetic | required |
| new/prerequisites.rst | ares.generic-prerequisites | complete | synthetic | required |
| new/prismforwarding.rst | ares.docs.new-prismforwarding | missing | unverified | unknown |
| new/promotion.rst | ares.promotion-presentation | partial | synthetic | required |
| new/radarjammers.rst | ares.radar-jammers | complete | synthetic | required |
| new/reverseengineerlogic.rst | ares.docs.new-reverseengineerlogic | missing | unverified | unknown |
| new/secretlabs.rst | ares.secret-labs | partial | synthetic | required |
| new/sidescountries.rst | ares.dynamic-sides-countries | partial | synthetic | required |
| new/solidbuildings.rst | ares.solid-buildings | complete | synthetic | unknown |
| new/spybehavior.rst | ares.spy-behavior | complete | synthetic | required |
| new/stringtableenhancements.rst | ares.docs.new-stringtableenhancements | missing | unverified | unknown |
| new/superweapons.rst | ares.superweapons | partial | synthetic | required |
| new/survivors.rst | ares.docs.new-survivors | missing | unverified | unknown |
| new/urbancombattrenches.rst | ares.urban-combat | partial | synthetic | required |
| new/warheads.rst | ares.warhead-effects | partial | synthetic | required |
| new/weapons.rst | ares.weapon-visuals | partial | synthetic | required |
| restored/actionsellunit.rst | ares.docs.restored-actionsellunit | missing | unverified | unknown |
| restored/actiontogglepower.rst | ares.docs.restored-actiontogglepower | missing | unverified | unknown |
| restored/amphibiousimagechanges.rst | ares.docs.restored-amphibiousimagechanges | missing | unverified | unknown |
| restored/emp.rst | ares.emp | partial | synthetic | unknown |
| restored/firestormwall.rst | ares.firestorm-wall | partial | synthetic | unknown |
| restored/laserfences.rst | ares.laser-fences | partial | synthetic | required |
| restored/multiengineer.rst | ares.docs.restored-multiengineer | missing | unverified | unknown |
| restored/multiengineercheckbox.rst | ares.docs.restored-multiengineercheckbox | missing | unverified | unknown |
| restored/spotlights.rst | ares.docs.restored-spotlights | missing | unverified | unknown |
| restored/vehicle-thief.rst | ares.vehicle-thief | partial | synthetic | required |
| ui-features/bitmapscreenshots.rst | ares.docs.ui-features-bitmapscreenshots | missing | unverified | unknown |
| ui-features/campaignlist.rst | ares.docs.ui-features-campaignlist | missing | unverified | unknown |
| ui-features/campaignloadscreentextcolor.rst | ares.docs.ui-features-campaignloadscreentextcolor | missing | unverified | unknown |
| ui-features/commandlinearguments.rst | ares.docs.ui-features-commandlinearguments | missing | unverified | unknown |
| ui-features/customizablecampaignbuttons.rst | ares.docs.ui-features-customizablecampaignbuttons | missing | unverified | unknown |
| ui-features/customizabledropdowncolors.rst | ares.docs.ui-features-customizabledropdowncolors | missing | unverified | unknown |
| ui-features/graphicssurfacedrawing.rst | ares.docs.ui-features-graphicssurfacedrawing | missing | unverified | unknown |
| ui-features/internalerrorsdebugging.rst | ares.docs.ui-features-internalerrorsdebugging | missing | unverified | unknown |
| ui-features/keyboardcommandshotkeys.rst | ares.docs.ui-features-keyboardcommandshotkeys | missing | unverified | unknown |
| ui-features/loadingscreen.rst | ares.docs.ui-features-loadingscreen | missing | unverified | unknown |
| ui-features/loneplayerskirmish.rst | ares.docs.ui-features-loneplayerskirmish | missing | unverified | unknown |
| ui-features/menubuttoncustomization.rst | ares.docs.ui-features-menubuttoncustomization | missing | unverified | unknown |
| ui-features/newgameresolutions.rst | ares.docs.ui-features-newgameresolutions | missing | unverified | unknown |
| ui-features/randommapgenerator.rst | ares.docs.ui-features-randommapgenerator | missing | unverified | unknown |
| ui-features/userinterfacecolors.rst | ares.docs.ui-features-userinterfacecolors | missing | unverified | unknown |
| bugfixes/type1/aitargetingcloakedobjectswithmajorsuperweapons.rst | ares.docs.bugfixes-type1-aitargetingcloakedobjectswithmajorsuperweapons | missing | unverified | unknown |
| bugfixes/type1/animatedsuperweaponcursor.rst | ares.docs.bugfixes-type1-animatedsuperweaponcursor | missing | unverified | unknown |
| bugfixes/type1/chronoshiftwillsinkjumpjetunits.rst | ares.docs.bugfixes-type1-chronoshiftwillsinkjumpjetunits | missing | unverified | unknown |
| bugfixes/type1/enemyharvesterguardmodeexploit.rst | ares.docs.bugfixes-type1-enemyharvesterguardmodeexploit | missing | unverified | unknown |
| bugfixes/type1/firingvoicesandveterancy.rst | ares.docs.bugfixes-type1-firingvoicesandveterancy | missing | unverified | unknown |
| bugfixes/type1/frozenmutationmakeinfantryanimations.rst | ares.frozen-mutation | complete | synthetic | required |
| bugfixes/type1/loadscreencolors.rst | ares.docs.bugfixes-type1-loadscreencolors | missing | unverified | unknown |
| bugfixes/type1/misleadingveterannavalcameos.rst | ares.docs.bugfixes-type1-misleadingveterannavalcameos | missing | unverified | unknown |
| bugfixes/type1/parasitesinairborneunits.rst | ares.docs.bugfixes-type1-parasitesinairborneunits | missing | unverified | unknown |
| bugfixes/type1/prismsupportbugs.rst | ares.docs.bugfixes-type1-prismsupportbugs | missing | unverified | unknown |
| bugfixes/type1/secretlabboonweighting.rst | ares.docs.bugfixes-type1-secretlabboonweighting | missing | unverified | unknown |
| bugfixes/type1/temporalwarheadsandpotentialoccupationtargets.rst | ares.docs.bugfixes-type1-temporalwarheadsandpotentialoccupationtargets | missing | unverified | unknown |
| bugfixes/type1/temporalwarheadsearnexperiencebykillingfriendlyunits.rst | ares.docs.bugfixes-type1-temporalwarheadsearnexperiencebykillingfriendlyunits | missing | unverified | unknown |
| bugfixes/type1/toomanysecretlabs.rst | ares.docs.bugfixes-type1-toomanysecretlabs | missing | unverified | unknown |
| bugfixes/type1/unitsoundsplayedatinappropriatetimes.rst | ares.docs.bugfixes-type1-unitsoundsplayedatinappropriatetimes | missing | unverified | unknown |
| bugfixes/type1/warheadversesspecialvalues.rst | ares.docs.bugfixes-type1-warheadversesspecialvalues | missing | unverified | unknown |
| bugfixes/type2/aircrafttypesandrailguns.rst | ares.docs.bugfixes-type2-aircrafttypesandrailguns | missing | unverified | unknown |
| bugfixes/type2/airtoaircombat.rst | ares.docs.bugfixes-type2-airtoaircombat | missing | unverified | unknown |
| bugfixes/type2/alternatetheaterartforbuildingtypes.rst | ares.docs.bugfixes-type2-alternatetheaterartforbuildingtypes | missing | unverified | unknown |
| bugfixes/type2/amphibiousobjectssinkwhenchronoshiftedontowater.rst | ares.docs.bugfixes-type2-amphibiousobjectssinkwhenchronoshiftedontowater | missing | unverified | unknown |
| bugfixes/type2/animationdamagewarheads.rst | ares.docs.bugfixes-type2-animationdamagewarheads | missing | unverified | unknown |
| bugfixes/type2/baseunit.rst | ares.docs.bugfixes-type2-baseunit | missing | unverified | unknown |
| bugfixes/type2/buildableconstructionyards.rst | ares.docs.bugfixes-type2-buildableconstructionyards | missing | unverified | unknown |
| bugfixes/type2/buildablesecretlabs.rst | ares.docs.bugfixes-type2-buildablesecretlabs | missing | unverified | unknown |
| bugfixes/type2/buildconst.rst | ares.docs.bugfixes-type2-buildconst | missing | unverified | unknown |
| bugfixes/type2/buildingtypesandinfantrytypesdonotreloadammoproperly.rst | ares.docs.bugfixes-type2-buildingtypesandinfantrytypesdonotreloadammoproperly | missing | unverified | unknown |
| bugfixes/type2/buildingtypeupgradesarenotviableprerequisites.rst | ares.docs.bugfixes-type2-buildingtypeupgradesarenotviableprerequisites | missing | unverified | unknown |
| bugfixes/type2/cloakableaircrafttypesandbuildingtypes.rst | ares.docs.bugfixes-type2-cloakableaircrafttypesandbuildingtypes | missing | unverified | unknown |
| bugfixes/type2/custompalettes.rst | ares.docs.bugfixes-type2-custompalettes | missing | unverified | unknown |
| bugfixes/type2/destroyanimscausereconnectionerrors.rst | ares.docs.bugfixes-type2-destroyanimscausereconnectionerrors | missing | unverified | unknown |
| bugfixes/type2/destroyanimsdontremap.rst | ares.docs.bugfixes-type2-destroyanimsdontremap | missing | unverified | unknown |
| bugfixes/type2/digsound.rst | ares.docs.bugfixes-type2-digsound | missing | unverified | unknown |
| bugfixes/type2/factoryloadsharing.rst | ares.docs.bugfixes-type2-factoryloadsharing | missing | unverified | unknown |
| bugfixes/type2/hardcodedwallgateinteractions.rst | ares.docs.bugfixes-type2-hardcodedwallgateinteractions | missing | unverified | unknown |
| bugfixes/type2/hijackersarereimbursedwhenaunitisgrinded.rst | ares.docs.bugfixes-type2-hijackersarereimbursedwhenaunitisgrinded | missing | unverified | unknown |
| bugfixes/type2/infantrylostinspecialfunctionbuildings.rst | ares.docs.bugfixes-type2-infantrylostinspecialfunctionbuildings | missing | unverified | unknown |
| bugfixes/type2/initialveterancameos.rst | ares.docs.bugfixes-type2-initialveterancameos | missing | unverified | unknown |
| bugfixes/type2/ivanbombscanonlybefiredbyinfantrytypes.rst | ares.docs.bugfixes-type2-ivanbombscanonlybefiredbyinfantrytypes | missing | unverified | unknown |
| bugfixes/type2/jumpjetshadows.rst | ares.docs.bugfixes-type2-jumpjetshadows | missing | unverified | unknown |
| bugfixes/type2/mindcontrollerparasites.rst | ares.docs.bugfixes-type2-mindcontrollerparasites | missing | unverified | unknown |
| bugfixes/type2/miragelogicwithturretsbarrels.rst | ares.docs.bugfixes-type2-miragelogicwithturretsbarrels | missing | unverified | unknown |
| bugfixes/type2/movingalphalights.rst | ares.docs.bugfixes-type2-movingalphalights | missing | unverified | unknown |
| bugfixes/type2/multipleaifactoriescloneunits.rst | ares.docs.bugfixes-type2-multipleaifactoriescloneunits | missing | unverified | unknown |
| bugfixes/type2/negativelydamagingweaponswithanimlist.rst | ares.docs.bugfixes-type2-negativelydamagingweaponswithanimlist | missing | unverified | unknown |
| bugfixes/type2/newconstructionoptions.rst | ares.docs.bugfixes-type2-newconstructionoptions | missing | unverified | unknown |
| bugfixes/type2/opentoppedtransportsdonotdecloaktofire.rst | ares.docs.bugfixes-type2-opentoppedtransportsdonotdecloaktofire | missing | unverified | unknown |
| bugfixes/type2/overridingmissionsmdpkt.rst | ares.docs.bugfixes-type2-overridingmissionsmdpkt | missing | unverified | unknown |
| bugfixes/type2/pktduplication.rst | ares.docs.bugfixes-type2-pktduplication | missing | unverified | unknown |
| bugfixes/type2/radbeamsandwavesusingthewrongflh.rst | ares.docs.bugfixes-type2-radbeamsandwavesusingthewrongflh | missing | unverified | unknown |
| bugfixes/type2/reinforcementsandmultiplayermaptriggers.rst | ares.docs.bugfixes-type2-reinforcementsandmultiplayermaptriggers | missing | unverified | unknown |
| bugfixes/type2/remappablewalls.rst | ares.docs.bugfixes-type2-remappablewalls | missing | unverified | unknown |
| bugfixes/type2/sonicwaveambientdamage.rst | ares.docs.bugfixes-type2-sonicwaveambientdamage | missing | unverified | unknown |
| bugfixes/type2/specialweaponsnowfunctioninsecondaryslots.rst | ares.docs.bugfixes-type2-specialweaponsnowfunctioninsecondaryslots | missing | unverified | unknown |
| bugfixes/type2/spyplanecountdecoupledfromallyparadropnum.rst | ares.docs.bugfixes-type2-spyplanecountdecoupledfromallyparadropnum | missing | unverified | unknown |
| bugfixes/type2/summonedairstrikesnolongerdependentonsovparadropinf.rst | ares.docs.bugfixes-type2-summonedairstrikesnolongerdependentonsovparadropinf | missing | unverified | unknown |
| bugfixes/type2/temporalwarheadsstillaffectobjectsthatarenotwarpable.rst | ares.docs.bugfixes-type2-temporalwarheadsstillaffectobjectsthatarenotwarpable | missing | unverified | unknown |
| bugfixes/type2/the100unitbug.rst | ares.docs.bugfixes-type2-the100unitbug | missing | unverified | unknown |
| bugfixes/type2/unitinstancesnotcountingtowardsbuildlimit.rst | ares.docs.bugfixes-type2-unitinstancesnotcountingtowardsbuildlimit | missing | unverified | unknown |
| bugfixes/type2/unitsoundsplayedatinappropriatetimes.rst | ares.docs.bugfixes-type2-unitsoundsplayedatinappropriatetimes | missing | unverified | unknown |
| bugfixes/type2/unitsoverpoweringbuildings.rst | ares.docs.bugfixes-type2-unitsoverpoweringbuildings | missing | unverified | unknown |
| bugfixes/type2/vehicleparadropoffset.rst | ares.docs.bugfixes-type2-vehicleparadropoffset | missing | unverified | unknown |
| bugfixes/type3.rst | ares.docs.bugfixes-type3 | missing | unverified | unknown |

## Maintenance checklist

1. Re-extract from both arrays at the intended commit and compare the status and mapping for overlapping capabilities.
2. For every MO-used leaf, trace effective INI keys to runtime consumers and identify the authoritative implementation record. Add mapping/notes instead of creating duplicate behavior.
3. Inventory tests by path, inspect their assertions, and add host/lifecycle and target scenarios where missing.
4. Record unknown or non-applicable status explicitly; a field currently marked missing may mean not assessed, rather than a proven defect.
5. Never promote synthetic verification to target-content or multiplayer solely because a parser test passes.

