import { powerWeaponIdentityAfter } from "./PowerWeaponIdentity";

// Independent CRCs of the same empty stock-YR fixture and compatibility version 0.1.
export const temporalWarpPowerMarker = "|ordinary-positive-generator-temporal-warp-output-v1";
export const temporalWarpPowerIdentityBefore = powerWeaponIdentityAfter;
export const temporalWarpPowerIdentityAfter = "fa0cba56.yr.mod:authored-profile.none";
export const temporalWarpPowerMarkerOmissions = [
    ["|ordinary-positive-generator-health-output-v1", "f631a3e6.yr.mod:authored-profile.none"],
    ["|yr-bio-reactor-extra-power-v1", "3b4f3ad.yr.mod:authored-profile.none"],
    ["|ordinary-energy-occupant-death-power-v1", "22b14ae6.yr.mod:authored-profile.none"],
    ["|ares-uc-concrete-fired-weapon-v1", "d0a378e4.yr.mod:authored-profile.none"],
    ["|ordinary-positive-generator-temporal-warp-output-v1", "70dc864a.yr.mod:authored-profile.none"],
] as const;
export const temporalWarpPowerIncompatibleIdentities = temporalWarpPowerMarkerOmissions.map(([, identity]) => identity);
