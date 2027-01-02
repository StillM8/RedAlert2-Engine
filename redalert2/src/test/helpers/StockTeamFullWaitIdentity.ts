import {Crc32} from "@/data/Crc32";

// Preserve the existing exact historical identities after a new global
// campaign script marker. Independently reconstruct the observed new raw
// stream by inserting exactly one marker after the previous script marker.
export function priorStockTeamWaitIdentity(actual:number,writes:Uint8Array[],append:typeof Crc32.prototype.append){
    const decoder=new TextDecoder(),predecessor="|yr-ordinary-medic-infantry-target-v1",exactMarker="|yr-stock-trigger-house-type-outcome-v1";
    const newMarker="|yr-ordinary-naval-funded-full-step-v1";
    const techMarker="|yr-ordinary-captured-tech-ground-heal-v1";
    const veteranMarker="|yr-ordinary-direct-exact-first-veteran-v1";
    const airReturnMarker="|yr-ordinary-uncached-near-primary-air-return-v1";
    const lowPowerMarker="|yr-ordinary-single-factory-low-power-rate-v1";
    const aiCreditsMarker="|yr-stock-campaign-ai-credits-hundreds-v1";
    const paidDemandMarker="|yr-stock-campaign-single-paid-ai-demand-v5";
    const attackWaypointMarker="|yr-stock-campaign-attack-waypoint-v1";
    const attackBuildingWaypointMarker="|yr-stock-campaign-attack-building-waypoint-v1";
    const battleBunkerMarker="|yr-stock-campaign-battle-bunker-v1";
    const adjacentTailMarker="|yr-stock-campaign-paid-infantry-adjacent-tail-v1";
    const buildingsClearedMarker="|yr-stock-campaign-buildings-cleared-v1";
    const navyClearedMarker="|yr-stock-campaign-navy-cleared-v1";
    const buildInfantryMarker="|yr-stock-campaign-build-infantry-latch-v1";
    const spyWaypointMarker="|yr-stock-campaign-spy-waypoint-v1";
    const landClearedMarker="|yr-stock-campaign-land-cleared-v1";
    const groundDepotMarker="|yr-ordinary-ground-depot-whole-pulse-v1";
    const nonCrawlingMarker="|yr-ordinary-explicit-noncrawling-infantry-v1";
    const derivedStanceMarker="|yr-ordinary-derived-infantry-stance-checkpoint-v1";
    const aircraftRepairMarker="|yr-ordinary-paid-aircraft-whole-repair-v1";
    const navalCargoMarker="|yr-ordinary-naval-own-cell-cargo-death-v1";
    const purifierMarker="|yr-ordinary-low-power-ore-purifier-v1";
    if(writes.some(bytes=>decoder.decode(bytes)===navalCargoMarker)){
        const projected=projectMarker(actual,writes,append,purifierMarker,navalCargoMarker);
        actual=projected.priorHash;writes=projected.priorWrites;
    }else if(writes.some(bytes=>decoder.decode(bytes)===purifierMarker))throw Error("Unexpected selected ordinary ore purifier marker");
    if(writes.some(bytes=>decoder.decode(bytes)===aircraftRepairMarker)){
        const projected=projectMarker(actual,writes,append,navalCargoMarker,aircraftRepairMarker);
        actual=projected.priorHash;writes=projected.priorWrites;
    }else if(writes.some(bytes=>decoder.decode(bytes)===navalCargoMarker))throw Error("Unexpected selected ordinary naval cargo marker");
    if(writes.some(bytes=>decoder.decode(bytes)===derivedStanceMarker)){
        const projected=projectMarker(actual,writes,append,aircraftRepairMarker,derivedStanceMarker);
        actual=projected.priorHash;writes=projected.priorWrites;
    }else if(writes.some(bytes=>decoder.decode(bytes)===aircraftRepairMarker))throw Error("Unexpected selected ordinary paid aircraft repair marker");
    if(writes.some(bytes=>decoder.decode(bytes)===nonCrawlingMarker)){
        const projected=projectMarker(actual,writes,append,derivedStanceMarker,nonCrawlingMarker);
        actual=projected.priorHash;writes=projected.priorWrites;
    }else if(writes.some(bytes=>decoder.decode(bytes)===derivedStanceMarker))throw Error("Unexpected selected stock derived infantry stance marker");
    if(writes.some(bytes=>decoder.decode(bytes)===groundDepotMarker)){
        const projected=projectMarker(actual,writes,append,nonCrawlingMarker,groundDepotMarker);
        actual=projected.priorHash;writes=projected.priorWrites;
    }else if(writes.some(bytes=>decoder.decode(bytes)===nonCrawlingMarker))throw Error("Unexpected selected stock noncrawling infantry marker");
    if(writes.some(bytes=>decoder.decode(bytes)===landClearedMarker)){
        const projected=projectMarker(actual,writes,append,groundDepotMarker,landClearedMarker);
        actual=projected.priorHash;writes=projected.priorWrites;
    }else if(writes.some(bytes=>decoder.decode(bytes)===groundDepotMarker))throw Error("Unexpected selected ordinary stock ground depot marker");
    if(writes.some(bytes=>decoder.decode(bytes)===navyClearedMarker)){
        const projected=projectMarker(actual,writes,append,landClearedMarker,navyClearedMarker);
        actual=projected.priorHash;writes=projected.priorWrites;
    }else if(writes.some(bytes=>decoder.decode(bytes)===landClearedMarker))throw Error("Unexpected selected stock campaign land cleared marker");
    if(writes.some(bytes=>decoder.decode(bytes)===buildingsClearedMarker)){
        const projected=projectMarker(actual,writes,append,navyClearedMarker,buildingsClearedMarker);
        actual=projected.priorHash;writes=projected.priorWrites;
    }else if(writes.some(bytes=>decoder.decode(bytes)===navyClearedMarker))throw Error("Unexpected selected stock campaign navy cleared marker");
    if(writes.some(bytes=>decoder.decode(bytes)===adjacentTailMarker)){
        const projected=projectMarker(actual,writes,append,buildingsClearedMarker,adjacentTailMarker);
        actual=projected.priorHash;writes=projected.priorWrites;
    }else if(writes.some(bytes=>decoder.decode(bytes)===buildingsClearedMarker))throw Error("Unexpected selected stock campaign buildings cleared marker");
    if(writes.some(bytes=>decoder.decode(bytes)===buildInfantryMarker)){
        const projected=projectMarker(actual,writes,append,adjacentTailMarker,buildInfantryMarker);
        actual=projected.priorHash;writes=projected.priorWrites;
    }else if(writes.some(bytes=>decoder.decode(bytes)===adjacentTailMarker))throw Error("Unexpected selected stock campaign adjacent paid infantry tail marker");
    if(writes.some(bytes=>decoder.decode(bytes)===battleBunkerMarker)){
        const projected=projectMarker(actual,writes,append,buildInfantryMarker,battleBunkerMarker);
        actual=projected.priorHash;writes=projected.priorWrites;
    }else if(writes.some(bytes=>decoder.decode(bytes)===buildInfantryMarker))throw Error("Unexpected selected stock campaign Build Infantry marker");
    if(writes.some(bytes=>decoder.decode(bytes)===spyWaypointMarker)){
        const projected=projectMarker(actual,writes,append,battleBunkerMarker,spyWaypointMarker);
        actual=projected.priorHash;writes=projected.priorWrites;
    }else if(writes.some(bytes=>decoder.decode(bytes)===battleBunkerMarker))throw Error("Unexpected selected stock campaign battle bunker marker");
    if(writes.some(bytes=>decoder.decode(bytes)===attackBuildingWaypointMarker)){
        const projected=projectMarker(actual,writes,append,spyWaypointMarker,attackBuildingWaypointMarker);
        actual=projected.priorHash;writes=projected.priorWrites;
    }else if(writes.some(bytes=>decoder.decode(bytes)===spyWaypointMarker))throw Error("Unexpected selected stock campaign spy waypoint marker");
    if(writes.some(bytes=>decoder.decode(bytes)===attackWaypointMarker)){
        const projected=projectMarker(actual,writes,append,attackBuildingWaypointMarker,attackWaypointMarker);
        actual=projected.priorHash;writes=projected.priorWrites;
    }else if(writes.some(bytes=>decoder.decode(bytes)===attackBuildingWaypointMarker))throw Error("Unexpected selected stock campaign building waypoint attack marker");
    if(writes.some(bytes=>decoder.decode(bytes)===paidDemandMarker)){
        const projected=projectMarker(actual,writes,append,attackWaypointMarker,paidDemandMarker);
        actual=projected.priorHash;writes=projected.priorWrites;
    }else if(writes.some(bytes=>decoder.decode(bytes)===attackWaypointMarker))throw Error("Unexpected selected stock campaign waypoint attack marker");
    if(writes.some(bytes=>decoder.decode(bytes)===aiCreditsMarker)){
        const projected=projectMarker(actual,writes,append,paidDemandMarker,aiCreditsMarker);
        actual=projected.priorHash;writes=projected.priorWrites;
    }else if(writes.some(bytes=>decoder.decode(bytes)===paidDemandMarker))throw Error("Unexpected selected stock campaign paid AI demand marker");
    if(writes.some(bytes=>decoder.decode(bytes)===lowPowerMarker)){
        const projected=projectMarker(actual,writes,append,aiCreditsMarker,lowPowerMarker);
        actual=projected.priorHash;writes=projected.priorWrites;
    }else if(writes.some(bytes=>decoder.decode(bytes)===aiCreditsMarker))throw Error("Unexpected selected stock campaign AI credit marker");
    if(writes.some(bytes=>decoder.decode(bytes)===airReturnMarker)){
        const projected=projectMarker(actual,writes,append,lowPowerMarker,airReturnMarker);
        actual=projected.priorHash;writes=projected.priorWrites;
    }else if(writes.some(bytes=>decoder.decode(bytes)===lowPowerMarker))throw Error("Unexpected selected stock low power marker");
    if(writes.some(bytes=>decoder.decode(bytes)===veteranMarker)){
        const projected=projectMarker(actual,writes,append,airReturnMarker,veteranMarker);
        actual=projected.priorHash;writes=projected.priorWrites;
    }else if(writes.some(bytes=>decoder.decode(bytes)===airReturnMarker))throw Error("Unexpected selected stock air return marker");
    if(writes.some(bytes=>decoder.decode(bytes)===techMarker)){
        const projected=projectMarker(actual,writes,append,veteranMarker,techMarker);
        actual=projected.priorHash;writes=projected.priorWrites;
    }else if(writes.some(bytes=>decoder.decode(bytes)===veteranMarker))throw Error("Unexpected selected stock exact veteran marker");
    if(writes.some(bytes=>decoder.decode(bytes)===newMarker)){
        const projected=projectMarker(actual,writes,append,techMarker,newMarker);
        actual=projected.priorHash;writes=projected.priorWrites;
    }else if(writes.some(bytes=>decoder.decode(bytes)===techMarker))throw Error("Unexpected selected stock tech ground heal marker");
    if(writes.some(bytes=>decoder.decode(bytes)===exactMarker)){
        const projected=projectMarker(actual,writes,append,newMarker,exactMarker);
        actual=projected.priorHash;writes=projected.priorWrites;
    }else if(writes.some(bytes=>decoder.decode(bytes)===newMarker))throw Error("Unexpected selected stock naval repair step marker");
    if(writes.some(bytes=>decoder.decode(bytes)===predecessor)){
        const projected=projectMarker(actual,writes,append,exactMarker,predecessor);
        actual=projected.priorHash;writes=projected.priorWrites;
    }else if(writes.some(bytes=>decoder.decode(bytes)===exactMarker))throw Error("Unexpected selected stock outcome marker");
    const beforeDelete=priorStockTeamDeleteIdentity(actual,writes,append);
    actual=beforeDelete.priorHash;writes=beforeDelete.priorWrites;
    return projectMarker(actual,writes,append,"|stock-team-wait-fully-loaded-v1","|stock-team-timed-guard-script-v1");
}
export function priorStockTeamDeleteIdentity(actual:number,writes:Uint8Array[],append:typeof Crc32.prototype.append){
    return projectMarker(actual,writes,append,"|stock-team-delete-members-v1","|stock-team-wait-fully-loaded-v1");
}
function projectMarker(actual:number,writes:Uint8Array[],append:typeof Crc32.prototype.append,marker:string,predecessor:string){
    const decoder=new TextDecoder();
    const ids=writes.flatMap((bytes,i)=>decoder.decode(bytes)===marker?[i]:[]);
    if(ids.length!==1||ids[0]<1||decoder.decode(writes[ids[0]-1])!==predecessor)throw Error("Missing/reordered stock wait team identity marker");
    const priorWrites=writes.filter(bytes=>decoder.decode(bytes)!==marker);
    const old=new Crc32(),projected=new Crc32();
    for(const bytes of priorWrites){
        append.call(old,bytes);append.call(projected,bytes);
        if(decoder.decode(bytes)===predecessor)append.call(projected,new TextEncoder().encode(marker));
    }
    if(projected.get()!==actual||old.get()===actual)throw Error("Independent stock wait CRC projection mismatch");
    return {priorHash:old.get(),priorWrites};
}
