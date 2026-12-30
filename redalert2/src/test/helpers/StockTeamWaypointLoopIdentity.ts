// Independently reverse the final 0.1 CRC bytes of the exact previous
// infantry deployment graph, append the waypoint-loop marker, then restore it.
export const stockTeamWaypointLoopIdentityBefore="8290bd48.yr.mod:authored-profile.none";
export const stockTeamWaypointLoopIdentityAfter="354a0e95.yr.mod:authored-profile.none";
export const stockTeamWaypointLoopIdentityCases=[
    {current:stockTeamWaypointLoopIdentityAfter,incompatible:[stockTeamWaypointLoopIdentityBefore]},
    {current:stockTeamWaypointLoopIdentityBefore,incompatible:[stockTeamWaypointLoopIdentityAfter]},
];
