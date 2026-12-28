import assert from "node:assert/strict";
import {ActionType} from "@/game/action/ActionType";
import {OrderType} from "@/game/order/OrderType";
import {PointerType} from "@/engine/type/PointerType";
import {TerrainType} from "@/engine/type/TerrainType";
import {LandType} from "@/game/type/LandType";
import {ZoneType} from "@/game/gameobject/unit/ZoneType";
import {CollisionType} from "@/game/gameobject/unit/CollisionType";
import {BridgeHeadType} from "@/game/map/Bridges";
import type {BridgeTargetKind,BridgeRoute,runHighBridgeArcing} from "./NpatchHighBridgeArcing";
export type BridgeCase={stock:boolean;cliff:boolean;subjectToCliffs:boolean;kind:BridgeTargetKind;force:boolean};
export type BridgeResult=ReturnType<typeof runHighBridgeArcing>;
export const bridgeCases:BridgeCase[]=[];
for(const stock of [false,true]){
    for(const subjectToCliffs of [false,true])for(const force of [false,true])
        bridgeCases.push({stock,cliff:true,subjectToCliffs,kind:"bridge",force});
    for(const subjectToCliffs of [false,true]){
        bridgeCases.push({stock,cliff:false,subjectToCliffs,kind:"bridge",force:false});
        bridgeCases.push({stock,cliff:true,subjectToCliffs,kind:"ground",force:false});
    }
}
const obstructed=(c:BridgeCase)=>c.cliff&&c.subjectToCliffs&&c.kind==="bridge";
export const bridgeRoutes=(c:BridgeCase):BridgeRoute[]=>obstructed(c)?["ui","wire","idle"]:["ui","wire"];
export function checkBridgeCase(c:BridgeCase,results:BridgeResult[]):number{
    const [ui,wire,idle]=results,deck=c.kind==="bridge",blocked=obstructed(c);
    const order=c.force?OrderType.ForceAttack:OrderType.Attack,at=deck?[27,25]:[20,22];
    for(const r of results){
        assert.equal(r.stock,c.stock);assert.equal(r.cliff,c.cliff);assert.equal(r.subjectToCliffs,c.subjectToCliffs);
        assert.equal(r.kind,c.kind);assert.equal(r.force,c.force);
        const g=r.geom,ids=r.ids;
        assert.equal(g.high,true);assert.equal(g.x,true);assert.equal(g.elevation,4);
        assert.equal(g.name,"TileOverlay24");
        assert.deepEqual(g.deckAt,[27,25]);assert.equal(g.deckOn,true);assert.equal(g.deckElevation,4);
        assert.equal(g.deckZone,ZoneType.Ground);assert.equal(g.deckLand,LandType.Water);assert.equal(g.aboveLand,LandType.Road);
        assert.deepEqual(g.floatAt,g.deckAt);assert.equal(g.floatOn,false);assert.equal(g.floatElevation,0);assert.equal(g.floatZone,ZoneType.Water);
        assert.equal(g.deckVehicle,true);assert.equal(g.floatVehicle,true);assert.equal(g.sourceVehicle,true);
        assert.equal(g.targetOwner,"Amber");assert.equal(g.sourceOwner,"Blue");
        assert.equal(g.deckPlaceholders.length,1);
        assert.deepEqual(g.deckOccupants,[g.id,g.deckPlaceholders[0],ids.deck,ids.floating]);
        assert.deepEqual(g.spec,{start:[24,24,4],end:[30,24,4],high:true});
        assert.equal(g.pieces.length,5);
        for(const [i,p] of g.pieces.entries()){
            assert.deepEqual(p.at,[25+i,24]);assert.equal(p.elevation,4);assert.equal(p.span,true);
            assert.equal(p.prev,i===0?null:g.pieces[i-1].id);assert.equal(p.next,i===4?null:g.pieces[i+1].id);
            assert.equal(p.head,i===0?BridgeHeadType.Start:i===4?BridgeHeadType.End:BridgeHeadType.None);
        }
        assert.equal(g.id,g.pieces[2].id);
        assert.deepEqual(g.cliff,{at:[22,25],z:c.cliff?4:0,terrain:c.cliff?TerrainType.Cliff:TerrainType.Clear,land:c.cliff?LandType.Cliff:LandType.Clear});
        assert.equal(g.targetBridge,deck?g.id:null);assert.equal(g.targetZone,ZoneType.Ground);
        assert.equal(g.targetElevation,deck?4:0);assert.equal(g.sourceZone,ZoneType.Ground);
        assert.equal(g.arcing,true);assert.equal(g.subjectToCliffs,c.subjectToCliffs);
        assert.equal(ids.target,deck?ids.deck:ids.ground);
        assert.deepEqual(r.selected,[ids.actor]);assert.equal(r.shrouded,false);
        assert.equal(r.valid,true);assert.equal(r.los,!blocked);assert.equal(r.pointer,blocked?PointerType.AttackNoRange:PointerType.AttackRange);
        assert.deepEqual([r.before.tick,r.after.tick],[35,185]);assert.equal(r.trace.length,150);
        assert.deepEqual(r.before.sourceAt,[20,25]);assert.equal(r.before.sourceLand,LandType.Clear);
        assert.deepEqual([r.before.deckHp,r.before.floatingHp,r.before.groundHp,r.before.bridgeHp],[500,500,500,1000]);
        assert(r.trace.every(t=>t.sourceHp===300&&t.floatingHp===500&&t.bridgeHp===1000));
        if(r.route==="idle"){
            assert.deepEqual(r.records,[]);assert.deepEqual(r.wire,[]);assert.deepEqual(r.shots,[]);
            assert.deepEqual(r.projectiles,[]);assert.deepEqual(r.projectileEnds,[]);assert.deepEqual(r.impacts,[]);assert.deepEqual(r.hits,[]);
            assert.deepEqual(r.after.sourceAt,r.before.sourceAt);assert.deepEqual([r.after.deckHp,r.after.groundHp],[500,500]);continue;
        }
        const shotTick=blocked?75:deck?35:40,hitTick=blocked?77:deck?54:49;
        assert.deepEqual(r.shots,[{tick:shotTick,source:ids.actor,target:ids.target,weapon:"GAMEARC"}]);
        assert.equal(r.projectiles.length,1);const projectile=r.projectiles[0];
        assert.deepEqual(projectile,{tick:shotTick,id:projectile.id,target:ids.target,arcing:true,cliffs:c.subjectToCliffs,source:ids.actor});
        assert(r.trace.some(t=>t.activeProjectiles.some(p=>p.id===projectile.id)));
        assert.equal(r.projectileEnds.length,1);
        assert.deepEqual(r.projectileEnds.map(p=>[p.tick,p.id,p.at,p.collision]),[[hitTick,projectile.id,blocked?[22,25]:at,
            blocked?CollisionType.Cliff:deck?CollisionType.OnBridge:CollisionType.None]]);
        assert.equal(r.impacts.length,1);
        assert.deepEqual(r.impacts.map(p=>[p.tick,p.at,p.zone]),[[hitTick,blocked?[22,25]:at,ZoneType.Ground]]);
        assert.equal(r.impacts[0].elevation,r.projectileEnds[0].elevation);
        if(blocked){
            // The direct order may legitimately pursue when its initial
            // line of sight is unavailable; the eventual cliff collision
            // is a real emitted game projectile, not a discarded order.
            assert(r.impacts[0].elevation<0);
            assert.deepEqual(r.after.sourceAt,[22,24]);assert.equal(r.after.sourceLand,LandType.Clear);
            assert(r.trace.some(t=>t.sourceAt[0]!==20||t.sourceAt[1]!==25));
            assert.deepEqual(r.hits,[]);assert.deepEqual([r.after.deckHp,r.after.groundHp],[500,500]);
        }else{
            assert.equal(r.impacts[0].elevation,deck?4:0);
            assert.deepEqual(r.after.sourceAt,r.before.sourceAt);
            assert.deepEqual(r.hits,[{tick:hitTick,id:ids.target,damage:10}]);
            assert.deepEqual([r.after.deckHp,r.after.groundHp],deck?[490,500]:[500,490]);
        }
        assert.deepEqual(r.after.activeProjectiles,[]);
        const targetName=deck?"DECKMARK":"GROUNDMARK";
        const expected=[{type:ActionType.SelectUnits,print:`Select unit(s) [${ids.actor}]`,bytes:[ids.actor,0,0,0]},
            {type:ActionType.OrderUnits,print:`${OrderType[order]} order [obj: ${targetName}, tile: ${at.join(",")}]`,
                bytes:[order,4,at[0],0,at[1],0,0,ids.target,0,0,0]}];
        assert.deepEqual(r.wire,expected);assert.deepEqual(r.records,expected.map(a=>({...a,tick:35,who:"Blue"})));
    }
    assert.deepEqual(ui.emitted,[{type:order,target:ui.ids.target,at,terminal:false}]);
    assert.deepEqual(wire.emitted,[]);assert.deepEqual(ui.before,wire.before);
    assert.deepEqual(ui.trace,wire.trace);
    assert.deepEqual(ui.records,wire.records);assert.deepEqual(ui.shots,wire.shots);assert.deepEqual(ui.projectiles,wire.projectiles);
    assert.deepEqual(ui.projectileEnds,wire.projectileEnds);assert.deepEqual(ui.hits,wire.hits);assert.deepEqual(ui.impacts,wire.impacts);
    if(blocked){assert.notDeepEqual(wire.trace,idle.trace);assert.notDeepEqual(wire.after.sourceAt,idle.after.sourceAt);}
    return 150;
}
