/** Active or detached pending AI team demand is deterministically generated
 * by replay from authored triggers, but its exact binding, paid ticket and
 * subsequent actor/formation lifecycle have no independent snapshot codec.
 * Keep this unsupported phase out of snapshot-backed saves/restores. */
export class ActiveStockCampaignPaidAiDemandSnapshotError extends Error {
    constructor(){super("Cannot safely checkpoint active stock campaign paid AI team demand. Wait for the paid delivery and team mission to settle or load an earlier completed save.");}
}
export function hasOfferedStockCampaignPaidAiDemandSnapshot(offeredWorld:unknown):boolean{
    const team=(offeredWorld as any)?.teamState;
    return !!team&&typeof team==="object"&&Object.prototype.hasOwnProperty.call(team,"pendingPaidAiDemand");
}
export function assertNoActiveStockCampaignPaidAiDemandSnapshot(game:any,offeredWorld?:unknown):void {
    if(hasOfferedStockCampaignPaidAiDemandSnapshot(offeredWorld))
        throw new ActiveStockCampaignPaidAiDemandSnapshotError();
    if(game?.teamRuntime?.hasActivePaidAiDemand?.()===true)
        throw new ActiveStockCampaignPaidAiDemandSnapshotError();
}
export function preflightStockCampaignPaidAiDemandReplay(game:any,worldState:unknown,extensionState:unknown):void{
    // A genuine viewer tape without either snapshot never constructs the
    // pending identity from untrusted data; it runs authored triggers again.
    if(worldState!==undefined||extensionState!==undefined)
        assertNoActiveStockCampaignPaidAiDemandSnapshot(game,worldState);
}

/** The exact live autonomous waypoint attack task/target and its completion
 * receipt cannot be reconstructed from a caller-supplied checkpoint either. */
export class ActiveStockCampaignAttackWaypointSnapshotError extends Error {
    constructor(){super("Cannot safely checkpoint active stock team waypoint attack. Wait for the team attack to settle or load an earlier completed save.");}
}
export function hasOfferedStockCampaignAttackWaypointSnapshot(offeredWorld:unknown):boolean {
    const scripts=(offeredWorld as any)?.teamState?.scripts;
    return Array.isArray(scripts)&&scripts.some(run=>run&&typeof run==="object"&&(
        Object.prototype.hasOwnProperty.call(run,"attackWaypoint")||Object.prototype.hasOwnProperty.call(run,"attackWaypointSkip")||
        Array.isArray(run.steps)&&run.steps.some((step:any)=>(step?.action===1||step?.action===59))));
}
export class ActiveStockCampaignSpyWaypointSnapshotError extends Error {
    constructor(){super("Cannot safely checkpoint active stock team spy waypoint. Wait for the actual spy task to settle or load an earlier completed save.");}
}
export function hasOfferedStockCampaignSpyWaypointSnapshot(offeredWorld:unknown):boolean {
    const team=(offeredWorld as any)?.teamState;
    return !!team&&typeof team==="object"&&(Object.prototype.hasOwnProperty.call(team,"detachedSpyWaypoint")||
        Array.isArray(team.scripts)&&team.scripts.some((run:any)=>run&&typeof run==="object"&&(
            Object.prototype.hasOwnProperty.call(run,"spyWaypoint")||Array.isArray(run.steps)&&run.steps.some((step:any)=>step?.action===15))));
}
export class ActiveStockCampaignBattleBunkerSnapshotError extends Error {
    constructor(){super("Cannot safely checkpoint active stock team battle bunker. Wait for the actual entry task to settle or load an earlier completed save.");}
}
export function hasOfferedStockCampaignBattleBunkerSnapshot(offeredWorld:unknown):boolean {
    const team=(offeredWorld as any)?.teamState;
    return !!team&&typeof team==="object"&&(Object.prototype.hasOwnProperty.call(team,"detachedBattleBunker")||
        Array.isArray(team.scripts)&&team.scripts.some((run:any)=>run&&typeof run==="object"&&(
            Object.prototype.hasOwnProperty.call(run,"battleBunker")||Array.isArray(run.steps)&&run.steps.some((step:any)=>step?.action===63))));
}
export function hasOfferedUnsupportedStockCampaignTeamSnapshot(world:unknown):boolean {
    return hasOfferedStockCampaignPaidAiDemandSnapshot(world)||hasOfferedStockCampaignAttackWaypointSnapshot(world)||hasOfferedStockCampaignSpyWaypointSnapshot(world)||hasOfferedStockCampaignBattleBunkerSnapshot(world);
}
export function assertNoActiveStockCampaignTeamSnapshot(game:any,offeredWorld?:unknown):void {
    assertNoActiveStockCampaignPaidAiDemandSnapshot(game,offeredWorld);
    if(hasOfferedStockCampaignBattleBunkerSnapshot(offeredWorld)||game?.teamRuntime?.hasActiveBattleBunker?.()===true)
        throw new ActiveStockCampaignBattleBunkerSnapshotError();
    if(hasOfferedStockCampaignSpyWaypointSnapshot(offeredWorld)||game?.teamRuntime?.hasActiveSpyWaypoint?.()===true)
        throw new ActiveStockCampaignSpyWaypointSnapshotError();
    if(hasOfferedStockCampaignAttackWaypointSnapshot(offeredWorld)||game?.teamRuntime?.hasActiveAttackWaypoint?.()===true)
        throw new ActiveStockCampaignAttackWaypointSnapshotError();
}
export function preflightStockCampaignTeamReplay(game:any,worldState:unknown,extensionState:unknown):void {
    if(worldState!==undefined||extensionState!==undefined)
        assertNoActiveStockCampaignTeamSnapshot(game,worldState);
}
