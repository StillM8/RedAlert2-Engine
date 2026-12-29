import {startUnfinishedFactory} from "./NpatchUnfinishedFactory";
import {BuildStatus} from "@/game/gameobject/Building";
import {EventType} from "@/game/event/EventType";

export function runMixedPaidOrganic(npatch:boolean,phobos:boolean) {
    const w=startUnfinishedFactory({kind:"sole-unfinished",edition:npatch?"extended-169":"none",mixedProtection:phobos?"0.4.0.2":"none"});
    try {
        const r=w.finish(),birth=r.delivered.paidBirths[0],u=w.local.getOwnedObjects().find(o=>o.id===birth.id)!;
        if (!u||u.name!=="COURIER"||!u.rules.organic||u.owner!==w.local) throw Error("Missing actual paid organic vehicle");
        const activations:number[]=[],deaths:{tick:number,house:string}[]=[];
        w.game.events.subscribe(EventType.SuperWeaponActivate,e=>{if(e.owner===w.local)activations.push(w.game.currentTick);});
        w.game.events.subscribe(EventType.ObjectDestroy,e=>{if(e.target===u)deaths.push({tick:w.game.currentTick,house:e.attackerInfo?.player?.name});});
        const observe=()=>({present:w.game.world.hasObjectId(u.id),destroyed:u.isDestroyed,active:u.invulnerableTrait.isActive(),hp:u.healthTrait.getHitPoints(),source:u.invulnerableTrait.captureState().source??null});
        const before=observe();
        w.actions.activateSuperWeapon("Cover",{rx:u.tile.rx,ry:u.tile.ry});w.step(2);const effect=observe();
        w.step(80);
        return {births:r.settled.paidBirths.length,birth:birth.tick,facilityStatus:birth.facility.status,
            held:r.heldPaidTicks,paid:birth.spent,credits:w.local.credits,id:birth.id,
            ready:r.settled.statuses.find(x=>x.id===birth.facility.id&&x.status===BuildStatus.Ready)?.tick??null,
            before,effect,after:observe(),activations,deaths};
    } finally {w.dispose();}
}
