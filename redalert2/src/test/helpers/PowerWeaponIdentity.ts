import { blockedExitIdentityAfter } from "./BlockedInfantryExitIdentity";

// Authored empty stock-YR fixture, compatibility version 0.1, same profile,
// mod and runtime. Independently derived CRCs for the exact marker stream.
// The historical B72 boundary remains unchanged in its own fixture.
export const powerWeaponIdentityBefore = blockedExitIdentityAfter;
export const powerWeaponIdentityAfter = "70dc864a.yr.mod:authored-profile.none";
export const powerWeaponMarkerOmissions = [
    ["|ordinary-positive-generator-health-output-v1", "455135ab.yr.mod:authored-profile.none"],
    ["|yr-bio-reactor-extra-power-v1", "2153a9f9.yr.mod:authored-profile.none"],
    ["|ordinary-energy-occupant-death-power-v1", "9155e942.yr.mod:authored-profile.none"],
    ["|ares-uc-concrete-fired-weapon-v1", "7a8c7cc5.yr.mod:authored-profile.none"],
] as const;
export const powerWeaponMarkers: readonly string[] = powerWeaponMarkerOmissions.map(([marker]) => marker);
export const powerWeaponIncompatibleIdentities = [powerWeaponIdentityBefore, ...powerWeaponMarkerOmissions.map(([, identity]) => identity)];
