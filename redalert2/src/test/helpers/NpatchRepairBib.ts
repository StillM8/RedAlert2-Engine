import {OrderType} from "@/game/order/OrderType";
import {AttackOrder} from "@/game/order/AttackOrder";
import {PointerType} from "@/engine/type/PointerType";
import {captureExtensionState,restoreExtensionState} from "@/game/state/ExtensionStateSnapshot";
import {startOrganicRepair} from "./NpatchOrganicRepair";
import type {NpatchEdition} from "@/extensions/npatch/Edition";

export interface RepairBibOptions {edition?:NpatchEdition;ordinary?:boolean;parkOnBib?:boolean;force?:boolean;area?:boolean;}
function prepare({edition="extended-169",ordinary=false,parkOnBib=true,force=false,area=false}:RepairBibOptions){
    const w=startOrganicRepair({edition,ordinary,damagedGarage:true,repairSpread:area?0.5:0});
    try{
        const {game,actions,garage,host,plate}=w;
        const foundation=garage.getFoundation();
        const x=garage.tile.rx+foundation.width-(parkOnBib?1:0),y=garage.tile.ry+foundation.height-1;
        const occupants=()=>game.map.getObjectsOnTile(plate.tile);
        const state=()=>({tick:game.currentTick,x:plate.tile.rx,y:plate.tile.ry,
            targetHP:plate.healthTrait.getHitPoints(),buildingHP:garage.healthTrait.getHitPoints(),
            onFactory:occupants().includes(garage),onTarget:occupants().includes(plate),credits:host.owner.credits});
        // Drive a real, initially wounded vehicle to the outer passable
        // column of the producing factory or one cell outside that column.
        actions.orderUnits([plate.id],OrderType.Move,x,y);
        w.wait(()=>plate.tile.rx===x&&plate.tile.ry===y,"Vehicle did not reach the ramp control cell");
        w.step(30);
        const before=state(),ref=game.createTarget(plate,plate.tile);
        const order=new AttackOrder(game,{forceAttack:force,noIvanBomb:true}).set(host,ref);
        const legal=order.isValid()&&order.isAllowed(),repairCursor=order.getPointerType(false,[host])===PointerType.RepairMove;
        const issue=()=>actions.orderUnits([host.id],force?OrderType.ForceAttack:OrderType.Attack,plate.id);
        const run=()=>{
            issue(); const changes:ReturnType<typeof state>[]=[],hashes:number[]=[],s0=w.shots.length,i0=w.impacts.length;
            let last=before;
            for(let i=0;i<90;i++){
                w.step();const now=state();
                if(now.targetHP!==last.targetHP||now.buildingHP!==last.buildingHP) changes.push(now);
                hashes.push(game.getHash());last=now;
            }
            actions.orderUnits([host.id],OrderType.Stop);w.step(8);
            return {before,changes,after:state(),hashes,shots:w.shots.slice(s0),impacts:w.impacts.slice(i0),legal,repairCursor,
                weapon:w.booked.weapon,contained:w.booked.contained,produced:w.produced.map(p=>[p.name,p.value]),spent:w.initial.credits-w.booked.credits,
                ids:{host:host.id,building:garage.id,target:plate.id},factory:garage.rules.weaponsFactory};
        };
        return {game,run,dispose:w.dispose};
    }catch(e){w.dispose();throw e;}
}
export function runRepairBib(options:RepairBibOptions={}){
    const world=prepare(options);try{return world.run();}finally{world.dispose();}
}
export function rebindRepairBib(){
    const a=prepare({}),b=prepare({});
    try{
        restoreExtensionState(b.game,JSON.parse(JSON.stringify(captureExtensionState(a.game))),{strict:true,superWeaponWorld:b.game});
        const initial=a.game.getHash()===b.game.getHash();
        const first=a.run(),second=b.run();
        return {equal:initial&&JSON.stringify(first)===JSON.stringify(second),first};
    }finally{a.dispose();b.dispose();}
}
