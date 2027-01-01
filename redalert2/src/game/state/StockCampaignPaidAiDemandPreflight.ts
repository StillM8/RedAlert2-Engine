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
