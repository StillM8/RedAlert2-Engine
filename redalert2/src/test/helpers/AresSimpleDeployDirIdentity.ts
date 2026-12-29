import { temporalWarpPowerIdentityAfter } from "./TemporalWarpPowerIdentity";

// Independent CRCs of eight empty authored stock-YR INIs and unchanged
// engine compatibility version 0.1. Only the new unconditional marker differs.
export const aresSimpleDeployDirMarker = "|ares-simple-ground-unanimated-deploy-dir-v1";
export const aresSimpleDeployDirIdentityBefore = temporalWarpPowerIdentityAfter;
export const aresSimpleDeployDirIdentityAfter = "8c2c9eab.yr.mod:authored-profile.none";
export const aresSimpleDeployDirMarkerOmissions = [
    ["|ordinary-blocked-infantry-exit-retry-v1", "3906d026.yr.mod:authored-profile.none"],
    ["|ordinary-positive-generator-health-output-v1", "3f1284de.yr.mod:authored-profile.none"],
    ["|yr-bio-reactor-extra-power-v1", "e4fdc242.yr.mod:authored-profile.none"],
    ["|ordinary-energy-occupant-death-power-v1", "e8750c33.yr.mod:authored-profile.none"],
    ["|ares-uc-concrete-fired-weapon-v1", "738e3ce0.yr.mod:authored-profile.none"],
    ["|ordinary-positive-generator-temporal-warp-output-v1", "8ca42896.yr.mod:authored-profile.none"],
    [aresSimpleDeployDirMarker, aresSimpleDeployDirIdentityBefore],
] as const;
export const aresSimpleDeployDirIncompatibleIdentities = aresSimpleDeployDirMarkerOmissions.map(([,identity])=>identity);
