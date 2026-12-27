import {ActionsApi} from "@/game/api/ActionsApi";
import {SoloPlayTurnManager} from "@/network/gamestate/SoloPlayTurnManager";
import {startOrganicRepair} from "./NpatchOrganicRepair";
import {OrderType} from "@/game/order/OrderType";
import {DockableTrait} from "@/game/gameobject/trait/DockableTrait";
import {ZoneType} from "@/game/gameobject/unit/ZoneType";
import {AttackOrder} from "@/game/order/AttackOrder";
import {PointerType} from "@/engine/type/PointerType";
import type {NpatchEdition} from "@/extensions/npatch/Edition";

export function startDockedFighterRepair(edition:NpatchEdition="extended-169",ordinary=false,airportOwner:"Blue"|"Azure"|"Amber"="Blue",repairEngineer=true){
    const w=startOrganicRepair({airport:true,edition,ordinary,airportOwner,repairEngineer});
    try{
        const {game,host,actions}=w,owner=game.getPlayerByName(airportOwner);
        const named=(name:string)=>owner.getOwnedObjects().find(o=>o.name===name)!;
        const flyer=named("FIGHTER"),pad=named("PAD"),alt=named("ALT");
        const remote=owner!==host.owner?new SoloPlayTurnManager(game,owner,w.queue,undefined,{recordActions(){}}):undefined;
        remote?.init();
        const flyerActions=remote?new ActionsApi(game as any,w.factory,w.queue,owner):actions;
        const flyerStep=()=>remote?remote.doGameTurn(game.currentTick*remote.getTurnMillis()):w.step();
        const flyerWait=(p:()=>boolean,label:string)=>{for(let i=0;i<300&&!p();i++)flyerStep();if(!p())throw Error(label);};
        const dock=flyer.traits.get(DockableTrait);
        const read=()=>({tick:game.currentTick,hash:game.getHash(),hp:flyer.healthTrait.getHitPoints(),
            zone:flyer.zone,altitude:flyer.position.worldPosition.y,tile:[flyer.tile.rx,flyer.tile.ry],
            dock:dock.dock?.id??null,reserved:dock.reservedDock?.id??null,
            assigned:!!dock.dock?.dockTrait.occupiesDockTile(flyer),
            padHP:pad.healthTrait.getHitPoints(),altHP:alt.healthTrait.getHitPoints(),
            hostHP:host.healthTrait.getHitPoints(),credits:host.owner.credits});
        const ready=(force=false)=>{
            const ref=game.createTarget(flyer,flyer.tile),order=new AttackOrder(game,{forceAttack:force,noIvanBomb:true}).set(host,ref);
            return {valid:order.isValid()&&order.isAllowed(),repairCursor:order.getPointerType(false,[host])===PointerType.RepairMove,
                weapon:host.attackTrait.selectWeaponVersus(host,ref,game,force)?.name??null};
        };
        const land=(p=pad)=>{
            flyerActions.orderUnits([flyer.id],OrderType.Dock,p.id);
            flyerWait(()=>flyer.zone===ZoneType.Ground&&dock.dock===p,"Actual dock landing");
        };
        const approach=()=>{
            flyerActions.orderUnits([flyer.id],OrderType.Dock,alt.id);
            flyerWait(()=>flyer.zone===ZoneType.Air&&dock.reservedDock===alt&&dock.dock===undefined,"Actual airborne reservation");
        };
        const repair=(force=false,n=90)=>{
            const before=read(),legal=ready(force),start=w.shots.length,impact=w.impacts.length;
            actions.orderUnits([host.id],force?OrderType.ForceAttack:OrderType.Attack,flyer.id);
            const changes:number[][]=[],hashes:number[]=[];let previous=before.hp;
            for(let i=0;i<n;i++){w.step();const state=read();hashes.push(state.hash);
                if(state.hp!==previous){changes.push([state.tick,state.hp]);previous=state.hp;}}
            actions.orderUnits([host.id],OrderType.Stop);w.step(2);
            return {before,legal,changes,hashes,after:read(),shots:w.shots.slice(start),impacts:w.impacts.slice(impact)};
        };
        return {...w,flyer,pad,alt,dock,read,ready,land,approach,repair,dispose(){remote?.dispose();w.dispose();}};
    }catch(e){w.dispose();throw e;}
}
export function runDockedFighterRepair(edition:NpatchEdition="extended-169",ordinary=false,force=false,airportOwner:"Blue"|"Azure"|"Amber"="Blue",repairEngineer=true){
    const a=startDockedFighterRepair(edition,ordinary,airportOwner,repairEngineer);
    try{
        const free=a.repair(force,4);a.land();
        const home=a.read(),friendly=a.game.areFriendly(a.flyer,a.host);a.approach();
        const airborne=a.repair(force,4);a.wait(()=>a.flyer.zone===ZoneType.Ground&&a.dock.dock===a.alt,"Actual alternate landing");
        const healed=a.repair(force),full=a.repair(force,4);
        return {booked:a.booked,produced:a.produced,friendly,free,home,airborne,healed,full,alt:a.alt.id,pad:a.pad.id};
    }finally{a.dispose();}
}
