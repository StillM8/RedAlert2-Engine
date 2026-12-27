import assert from "node:assert/strict";
import {ActionType} from "@/game/action/ActionType";
import {OrderType} from "@/game/order/OrderType";
import {PointerType} from "@/engine/type/PointerType";
import {TerrainType} from "@/engine/type/TerrainType";
import {LandType} from "@/game/type/LandType";
import {LocomotorType} from "@/game/type/LocomotorType";
import {ZoneType} from "@/game/gameobject/unit/ZoneType";
import type {runLandTreeTargeting,TreeTargetKind,TreeActorKind,TreeTargetRoute} from "./NpatchLandTreeTargeting";
export type TreeCase={stock:boolean;actorKind:TreeActorKind;landMode:0|1;kind:TreeTargetKind;force:boolean;allowed:boolean};
export type TreeResult=ReturnType<typeof runLandTreeTargeting>;
export const treeCases:TreeCase[]=[];
for(const stock of [false,true])for(const actorKind of ["submerged","organic"] as const){
    for(const kind of ["land-tree","shore-tree"] as const)for(const force of [false,true])
        treeCases.push({stock,actorKind,landMode:1,kind,force,allowed:false});
    for(const kind of ["land-cell","shore-cell"] as const)
        treeCases.push({stock,actorKind,landMode:1,kind,force:true,allowed:false});
    for(const [kind,force] of [["land-tree",false],["shore-tree",true],["land-cell",true],["shore-cell",true]] as const)
        treeCases.push({stock,actorKind,landMode:0,kind,force,allowed:true});
    for(const [kind,force] of [["water-unit",false],["water-unit",true],["water-cell",true]] as const)
        treeCases.push({stock,actorKind,landMode:1,kind,force,allowed:true});
}
export function routesFor(c:TreeCase):TreeTargetRoute[]{
    return c.allowed?["ui","wire"]:["ui","wire","move-wire","idle"];
}
export function checkTreeCase(c:TreeCase,results:TreeResult[]):number{
    const [ui,wire,move,idle]=results;
    const kind=c.kind,water=kind.startsWith("water"),shore=kind.startsWith("shore"),cell=kind.endsWith("cell");
    const order=c.force?OrderType.ForceAttack:OrderType.Attack;
    for(const r of results){
        assert.equal(r.stock,c.stock);assert.equal(r.actorKind,c.actorKind);assert.equal(r.actorMode,c.landMode);
        assert.equal(r.authored.vehicle,true);assert.equal(r.authored.naval,true);
        assert.equal(r.authored.locomotor,LocomotorType.Ship);
        assert.equal(r.authored.underwater,c.actorKind==="submerged");
        assert.equal(r.authored.organic,c.actorKind==="organic");
        assert.equal(r.before.actorSubmerged,c.actorKind==="submerged");
        assert.equal(r.before.actorOrganic,c.actorKind==="organic");
        assert.deepEqual([r.actorZone,r.shipZone],[ZoneType.Water,ZoneType.Water]);
        assert.deepEqual(r.authored.treeTypes,[true,true]);assert.deepEqual(r.authored.treeSpawned,[true,true]);
        assert.deepEqual(r.authored.treeLegal,[true,true]);
        assert.deepEqual(r.actualCell.at,water?(cell?[24,26]:[24,27]):shore?[26,23]:[24,22]);
        assert.equal(r.actualCell.terrain,water?TerrainType.Water:shore?TerrainType.Shore:TerrainType.Clear);
        assert.equal(r.actualCell.landType,water?LandType.Water:shore?LandType.Beach:LandType.Clear);
        assert.equal(r.actualCell.shrouded,false);
        const occupant=water?(cell?null:r.ids.ship):shore?r.ids.shore:r.ids.land;
        assert.deepEqual(r.actualCell.occupants,occupant===null?[]:[occupant]);
        assert.equal(r.ids.target,cell?null:occupant);
        assert.deepEqual(r.selected,[r.ids.actor]);
        assert.deepEqual([r.before.landHp,r.before.shoreHp,r.before.shipHp],[500,500,500]);
        assert.equal(r.before.actorHp,300);assert.equal(r.after.actorHp,300);
        assert.deepEqual(r.before.actorAt,[22,25]);assert.equal(r.before.actorLandType,LandType.Water);
        assert.equal(r.after.actorLandType,LandType.Water);
        assert.equal(r.attackAdmitted,c.allowed);assert.equal(r.hashes.length,65);
        if(c.allowed){
            assert(r.tasks.some(t=>t.includes("AttackTask")));
            assert.equal(r.shots.length,1);
            const tick=water?(cell?43:44):shore?40:cell?39:38;
            assert.deepEqual(r.shots,[{tick,weapon:"GAMEPROBE",targetId:r.ids.target,at:r.actualCell.at}]);
            assert.deepEqual([r.after.landHp,r.after.shoreHp,r.after.shipHp],water?[500,500,cell?500:490]:shore?[500,490,500]:[490,500,500]);
        }else{
            assert(!r.tasks.some(t=>t.includes("AttackTask")));assert.deepEqual(r.shots,[]);
            assert.deepEqual([r.after.landHp,r.after.shoreHp,r.after.shipHp],[500,500,500]);
        }
    }
    const checkWire=(r:TreeResult,expected:OrderType)=>{
        assert.deepEqual(r.wire.map(a=>a.type),[ActionType.SelectUnits,ActionType.OrderUnits]);
        assert.equal(r.wire[1].bytes[0],expected);
        assert.deepEqual(r.queued.map(a=>a.type),[ActionType.SelectUnits,ActionType.OrderUnits]);
        assert.equal(r.recorded.length,1);assert.equal(r.recorded[0].print,r.wire[1].print);
        const targetName=cell?"<none>":water?"FLOATMARK":shore?"SHOREGROVE":"LANDGROVE";
        assert.equal(r.recorded[0].print,`${OrderType[expected]} order [obj: ${targetName}, tile: ${r.actualCell.at.join(",")}]`);
    };
    checkWire(wire,order);
    if(c.allowed){
        assert.equal(ui.pointer,PointerType.AttackRange);
        assert.deepEqual(ui.emitted,[{type:order,at:ui.actualCell.at,targetId:ui.ids.target,terminal:kind==="water-cell"}]);
        assert.equal(ui.recorded.length,1);assert.equal(ui.recorded[0].print,wire.recorded[0].print);
        assert.deepEqual(ui.hashes,wire.hashes);
        return 65;
    }
    checkWire(move,OrderType.Move);assert.deepEqual(idle.recorded,[]);
    assert.deepEqual(wire.hashes,move.hashes);assert.deepEqual(ui.hashes,move.hashes);
    if(cell){
        assert.equal(ui.pointer,PointerType.Move);
        assert.deepEqual(ui.emitted,[{type:OrderType.Move,at:ui.actualCell.at,targetId:null,terminal:false}]);
        assert.equal(ui.recorded.length,1);assert.equal(ui.recorded[0].print,move.recorded[0].print);
        for(const r of [ui,wire,move]){
            assert(r.tasks.some(t=>t.includes("MoveTask")));
            assert.deepEqual(r.after.actorAt,shore?[26,25]:[25,25]);
        }
        assert.deepEqual(idle.after.actorAt,idle.before.actorAt);
        assert.notDeepEqual(wire.hashes,idle.hashes);
        return 130;
    }
    assert.equal(ui.pointer,PointerType.Default);assert.deepEqual(ui.emitted,[]);assert.deepEqual(ui.recorded,[]);
    for(const r of [ui,wire,move,idle]){
        assert(r.tasks.every(t=>!t.length));assert.deepEqual(r.after.actorAt,r.before.actorAt);
    }
    assert.deepEqual(wire.hashes,idle.hashes);
    return 195;
}
