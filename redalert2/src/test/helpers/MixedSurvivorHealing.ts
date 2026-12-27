import {runB29CrashPassengers} from "./NpatchB29CrashPassengers";
export function mixedSurvivorHealing(selected:boolean,explicit:boolean,healing:boolean){
    const r=runB29CrashPassengers(selected?"extended-169":"none",explicit?"grounded-chance100":"grounded",healing);
    const rider=r.initial.riders[1],final=r.afterHealing!.riders[1];
    return {selected,explicit,healing,rider:rider.id,initialHp:rider.hp,boarded:r.boarded.tick,held:r.boarded.carrier.cargo.includes(rider.id),death:r.atDeath.tick,
        moved:r.moveChecks.some(x=>x.id===rider.id&&x.at.join()==="20,24"),hp:final.hp,id:final.id,alive:final.spawned&&final.registered&&final.owned&&!final.dead,
        score:r.finalScore,pulses:r.heals!,tick:r.afterHealing!.tick};
}
