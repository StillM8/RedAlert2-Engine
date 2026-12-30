// Independent CRC literals for authored empty INIs + existing B102 stream.
// Strip/reapply final version bytes (0.1) to append the new scoped marker.
export const ordinaryAiConyardPackIdentityBefore = "41324abd.yr.mod:authored-profile.none";
export const ordinaryAiConyardPackIdentityAfter = "b9795d3.yr.mod:authored-profile.none";
export const ordinaryAiConyardPackIdentityCases = [
    { current: ordinaryAiConyardPackIdentityAfter, incompatible: [ordinaryAiConyardPackIdentityBefore] },
    { current: ordinaryAiConyardPackIdentityBefore, incompatible: [ordinaryAiConyardPackIdentityAfter] },
];
