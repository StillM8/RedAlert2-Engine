import {YR_ORDINARY_HOSPITAL_TREATMENT_POLICY} from "@/game/rules/YrOrdinaryHospitalTreatmentPolicy";

/** This deliberately unsupported active phase has no snapshot holder/clock
 * codec. The actual replay-reconstructed selected service is its authority,
 * not an untrusted incoming limbo row or a guessed generic container. */
export class ActiveOrdinaryHospitalSnapshotError extends Error {
    constructor(){super("Cannot safely checkpoint active ordinary hospital treatment. Wait for the infantry to leave; if its hospital was removed and the infantry is still held, use an earlier settled save.");}
}
export function assertNoActiveOrdinaryHospitalSnapshot(game:any):void{
    if(game?.rules?.yrOrdinaryHospitalTreatmentPolicy!==YR_ORDINARY_HOSPITAL_TREATMENT_POLICY)return;
    if(game.ordinaryHospitalTreatments?.hasPersistenceHold?.()===true)
        throw new ActiveOrdinaryHospitalSnapshotError();
}
/** An actual replay-only history remains a replay from zero, not an attempted
 * reconstruction of a missing holder from either snapshot envelope. */
export function preflightOrdinaryHospitalSnapshotResume(game:any,worldState:unknown,extensionState:unknown):void{
    if(worldState!==undefined||extensionState!==undefined)assertNoActiveOrdinaryHospitalSnapshot(game);
}
