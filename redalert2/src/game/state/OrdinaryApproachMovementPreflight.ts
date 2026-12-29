/** Both canonical checkpoint envelopes can contain movement state. For the
 * specifically recognized player approaches, action replay has already
 * established the exact actor, concrete task, host and current path. Do not
 * allow the extension envelope to overwrite that proof after world restore.
 * This is a paired solo-resume frontier check, not an arbitrary move codec or
 * a restriction on independent/displaced direct extension restores. */
const recognizedApproaches = [
    ["capturePlayerGroundBoardingCheckpoint", "player-ground-enter-transport"],
    ["capturePlayerGroundGarrisonCheckpoint", "player-ground-enter-garrison"],
    ["capturePlayerNeutralGroundGarrisonCheckpoint", "player-neutral-ground-enter-garrison"],
    ["captureEasyNeutralGroundGarrisonCheckpoint", "ordinary-easy-neutral-ground-enter-garrison"],
    ["capturePlayerEngineerRepairCheckpoint", "player-engineer-repair"],
    ["capturePlayerNeutralCaptureCheckpoint", "player-neutral-capture"],
] as const;
const same = (a:unknown,b:unknown) => JSON.stringify(a)===JSON.stringify(b);

export function preflightOrdinaryApproachMovement(game:any,snapshot:unknown):void {
    const world=game?.world,subjects=new Map<number,any>();
    // Discover subjects from actual live concrete tasks, not saved task/row
    // contents: omission of the entire incoming descriptor is no bypass.
    for (const actor of world?.getAllObjects?.()??[]) {
        if (!actor.isInfantry?.()) continue;
        const task=actor.unitOrderTrait?.getCurrentTask?.();
        for (const [method,type] of recognizedApproaches) {
            const desc=task?.[method]?.();
            if (!desc) continue;
            if (desc.type!==type || desc.actor!==actor.id || !actor.moveTrait?.captureState ||
                !world.hasObjectId(actor.id) || world.getObjectById(actor.id)!==actor ||
                !Number.isSafeInteger(desc.host) || desc.host<0 || !world.hasObjectId(desc.host))
                throw Error("Invalid ordinary approach movement replay identity "+actor.id);
            const host=world.getObjectById(desc.host);
            if (!host || host===actor || !host.isSpawned)
                throw Error("Invalid ordinary approach movement host "+actor.id);
            subjects.set(actor.id,actor);
            // Only the recognized mobile transport has its own MoveTrait
            // authority. Ordinary building garrison/repair/capture hosts do not.
            if(type==="player-ground-enter-transport") {
                if(!host.moveTrait?.captureState) throw Error("Invalid ordinary approach movement host "+host.id);
                subjects.set(host.id,host);
            }
            break;
        }
    }
    if (!subjects.size) return;
    const rows=(snapshot as any)?.moveStates;
    if (!Array.isArray(rows)) throw Error("Invalid ordinary approach movement snapshot");
    for (const [id,subject] of subjects) {
        const matches=rows.filter((r:any)=>r?.objectId===id),move=subject.moveTrait;
        if (matches.length!==1 || !move?.captureState || !same(matches[0].state,move.captureState()))
            throw Error("Invalid ordinary approach movement snapshot "+id);
    }
}
