// Independently reverse the terminal 0.1 CRC bytes from the exact prior
// stock transport graph, append the new marker, then reapply the version.
export const stockTeamInfantryDeployIdentityBefore = "6fdd76a9.yr.mod:authored-profile.none";
export const stockTeamInfantryDeployIdentityAfter = "8290bd48.yr.mod:authored-profile.none";
export const stockTeamInfantryDeployIdentityCases = [
    {current:stockTeamInfantryDeployIdentityAfter,incompatible:[stockTeamInfantryDeployIdentityBefore]},
    {current:stockTeamInfantryDeployIdentityBefore,incompatible:[stockTeamInfantryDeployIdentityAfter]},
];
