// Independently reverse the exact previous graph's final 0.1 CRC bytes,
// append the timed guard marker and reappend the original engine-version bytes.
export const stockTeamTimedGuardIdentityBefore="354a0e95.yr.mod:authored-profile.none";
export const stockTeamTimedGuardIdentityAfter="5acfe20e.yr.mod:authored-profile.none";
export const stockTeamTimedGuardIdentityCases=[
    {current:stockTeamTimedGuardIdentityAfter,incompatible:[stockTeamTimedGuardIdentityBefore]},
    {current:stockTeamTimedGuardIdentityBefore,incompatible:[stockTeamTimedGuardIdentityAfter]},
];
