// Independent CRC literals for authored empty INIs + existing B102 stream.
// Strip/reapply final version bytes (0.1) to append the new scoped marker.
export const ordinaryAiConyardPackIdentityBefore = "41324abd.yr.mod:authored-profile.none";
export const ordinaryAiConyardPackIdentityAfter = "b9795d3.yr.mod:authored-profile.none";
// The B106 Wheel cloak marker remains in place; replace only pack v1→v2.
export const ordinaryAiConyardPackV2IdentityBefore = "272e4b58.yr.mod:authored-profile.none";
export const ordinaryAiConyardPackV2IdentityAfter = "7d4f7438.yr.mod:authored-profile.none";
// Composed with the incoming B108 unconditional aircraft-refund marker.
// Neither parent may admit the other runtime as the exact combined identity.
export const ordinaryAiConyardPackAircraftParentIdentity = "dca71ed6.yr.mod:authored-profile.none";
export const ordinaryAiConyardPackAircraftUnionIdentity = "2e063b7a.yr.mod:authored-profile.none";
export const ordinaryAiConyardPackIdentityCases = [
    { current: ordinaryAiConyardPackIdentityAfter, incompatible: [ordinaryAiConyardPackIdentityBefore] },
    { current: ordinaryAiConyardPackIdentityBefore, incompatible: [ordinaryAiConyardPackIdentityAfter] },
    { current: ordinaryAiConyardPackV2IdentityAfter, incompatible: [ordinaryAiConyardPackV2IdentityBefore] },
    { current: ordinaryAiConyardPackV2IdentityBefore, incompatible: [ordinaryAiConyardPackV2IdentityAfter] },
    { current: ordinaryAiConyardPackAircraftUnionIdentity, incompatible: [ordinaryAiConyardPackAircraftParentIdentity, ordinaryAiConyardPackV2IdentityAfter, ordinaryAiConyardPackV2IdentityBefore] },
    { current: ordinaryAiConyardPackAircraftParentIdentity, incompatible: [ordinaryAiConyardPackAircraftUnionIdentity] },
    { current: ordinaryAiConyardPackV2IdentityAfter, incompatible: [ordinaryAiConyardPackAircraftUnionIdentity] },
];
