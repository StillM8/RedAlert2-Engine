import { IniFile } from "@/data/IniFile";
import { MapFile } from "@/data/MapFile";
import { ObjectType } from "@/engine/type/ObjectType";
import { TerrainType } from "@/engine/type/TerrainType";
import { GameFactory } from "@/game/GameFactory";
import { GameModes } from "@/game/ini/GameModes";
import { BoxedVar } from "@/util/BoxedVar";
import { ActionsApi } from "@/game/api/ActionsApi";
import { ActionFactory } from "@/game/action/ActionFactory";
import { ActionFactoryReg } from "@/game/action/ActionFactoryReg";
import { ActionQueue } from "@/game/action/ActionQueue";
import { QueueType } from "@/game/player/production/ProductionQueue";
import { OrderType } from "@/game/order/OrderType";
import { EventType } from "@/game/event/EventType";
import { authoredBaseFlh,authoredAlternateFlhs } from "./NpatchAlternateFlhScenario";
import { SoloPlayTurnManager } from "@/network/gamestate/SoloPlayTurnManager";
import { captureWorldState, restoreWorldState } from "@/game/state/WorldStateSnapshot";
import { captureExtensionState, restoreExtensionState } from "@/game/state/ExtensionStateSnapshot";
import { rules, art, solidOverlayPack } from "./AuthoredRelayContent";

export type CloneMode="inf-default"|"inf-veto"|"inf-explicit"|"inf-wrong"|"vehicle-default"|"vehicle-explicit"|"blocked"|"capture"|"only-vat"|"missing-substitute"|"vat-substitute"|"restore"|"restore-armed"|"vat-rally-veteran"|"vat-rally-rookie"|"vat-rally-substitute"|"explicit-rank-control"|"custom-blocked"|"custom-one-exit";
export function cloningSkirmish(mode:CloneMode="inf-default",restoreFrom?:any):any {
    const cfg=rules.clone(), ar=art.clone(), armed=mode==="restore-armed";
    const vehicle=mode.startsWith("vehicle");
    const outlined=mode==="custom-blocked"||mode==="custom-one-exit";
    const deliveryReview=mode.startsWith("vat-rally-")||mode==="explicit-rank-control";
    const factoryType=vehicle?"UnitType":"InfantryType";
    const tags=mode==="inf-veto"?"Cloneable=no\nClonedAt=CUSTOM":
        mode==="inf-explicit"||mode==="restore"||armed?"ClonedAt=cUsToM,DECOY\nClonedAs=altinf":
        mode==="vat-substitute"||mode==="vat-rally-substitute"?"ClonedAs=altinf":
        mode==="explicit-rank-control"?"ClonedAt=CUSTOM":
        mode==="inf-wrong"?"ClonedAs=VAN":
        mode==="missing-substitute"?"ClonedAs=MISSING":
        mode==="vehicle-explicit"?"ClonedAt=CUSTOM,NAVALCLONE":
        mode==="blocked"||mode==="capture"||outlined?"ClonedAt=CUSTOM":"";
    cfg.mergeWith(new IniFile(`[General]
BuildSpeed=0.3
MaximumQueuedObjects=5
[BuildingTypes]
1=VAT
2=FIELD
3=NAVALCLONE
4=CUSTOM
5=DECOY
6=BLOCK
[DEPOT]
Factory=${factoryType}
Cost=500
Power=100
[VAT]
Cloning=yes
Owner=Indigo,Ochre
Strength=300
[FIELD]
CloningFacility=yes
Owner=Indigo,Ochre
Strength=300
WeaponsFactory=yes
[NAVALCLONE]
CloningFacility=yes
Naval=yes
Owner=Indigo,Ochre
Strength=300
[CUSTOM]
Owner=Indigo,Ochre
Strength=300
Capturable=yes
[DECOY]
Factory=${factoryType}
CloningFacility=yes
Owner=Indigo,Ochre
Strength=300
[BLOCK]
Owner=Indigo,Ochre
Strength=500
[${vehicle?"VehicleTypes":"InfantryTypes"}]
1=SCOUT
${vehicle?"":"2=ALTINF"}
[SCOUT]
Strength=100
Cost=100
Speed=7
TechLevel=1
Owner=Indigo,Ochre
Prerequisite=${mode==="only-vat"?"VAT":"DEPOT"}
MovementZone=${vehicle?"Normal":"Infantry"}
Locomotor=${vehicle?"{4A582741-9839-11d1-B709-00A024DDAFD1}":"{4A582744-9839-11d1-B709-00A024DDAFD1}"}
${tags}
[ALTINF]
Strength=120
Cost=300
Speed=7
TechLevel=1
Owner=Indigo,Ochre
MovementZone=Infantry
Locomotor={4A582744-9839-11d1-B709-00A024DDAFD1}
[Clear]
Track=100%
Wheel=100%`));
    if(deliveryReview){
        cfg.mergeWith(new IniFile("[Indigo]\nVeteranInfantry="+(mode==="vat-rally-rookie"?"MECHANIC":"SCOUT")+"\n[SCOUT]\nTrainable=yes\nSight=15\n[ALTINF]\nTrainable=yes\nSight=15"));
    }
    if(armed){
        cfg.mergeWith(new IniFile(`[DEPOT]
Strength=10000
[SCOUT]
Primary=PaidProbe
Sight=16
ROT=25
CanPassiveAquire=no
UseROFAsBurstDelays=yes
UseAlternateFLH=yes
[ALTINF]
Primary=CloneProbe
Sight=16
ROT=25
CanPassiveAquire=no
UseROFAsBurstDelays=yes
UseAlternateFLH=yes
[PaidProbe]
Damage=1
Range=18
ROF=12
Burst=5
Speed=100
Projectile=ProbeFlash
Warhead=DAMAGE
IsLaser=yes
[CloneProbe]
Damage=2
Range=18
ROF=12
Burst=5
Speed=100
Projectile=ProbeFlash
Warhead=DAMAGE
IsLaser=yes
[ProbeFlash]
Inviso=yes
AG=yes`));
        ar.mergeWith(new IniFile(`[SCOUT]
PrimaryFireFLH=${authoredBaseFlh.primary}
${authoredAlternateFlhs.map((v,i)=>"AlternateFLH"+i+"="+v.join(",")).join("\n")}
[ALTINF]
PrimaryFireFLH=${authoredBaseFlh.elite}
${authoredAlternateFlhs.map((v,i)=>"AlternateFLH"+i+"="+v.join(",")).join("\n")}`));
    }
    ar.mergeWith(new IniFile("[VAT]\nFoundation=1x1\n[FIELD]\nFoundation=1x1\n[NAVALCLONE]\nFoundation=1x1\n[CUSTOM]\nFoundation=1x1\n[DECOY]\nFoundation=1x1\n[BLOCK]\nFoundation=1x1\n[ALTINF]\n[SCOUT]"+(vehicle?"\nVoxel=yes":"")));
    if(outlined){
        // Ares outline cells are not occupied footprint cells. The outside
        // border of this outline lies beyond every legal exit of the 1x1.
        ar.mergeWith(new IniFile("[CUSTOM]\nFoundation=Custom\nFoundation.X=1\nFoundation.Y=1\nFoundation.0=0,0\nFoundationOutline.Length=4\nFoundationOutline.0=-1,-1\nFoundationOutline.1=1,-1\nFoundationOutline.2=-1,1\nFoundationOutline.3=1,1"));
    }
    const positions:{[name:string]:[number,number]}={DEPOT:[25,29],VAT:[28,25],FIELD:[31,27],NAVALCLONE:[35,28],CUSTOM:[32,32],DECOY:[26,34]};
    const names=mode==="only-vat"?["VAT","FIELD","CUSTOM"]:Object.keys(positions);
    const placements=names.map(name=>`Blue,${name},256,${positions[name].join(",")}`);
    placements.push("Amber,DEPOT,256,37,33");
    if(mode==="blocked"||outlined)for(let x=31;x<=33;x++)for(let y=31;y<=33;y++)if((x!==32||y!==32)&&!(mode==="custom-one-exit"&&x===31&&y===32))
        placements.push(`Blue,BLOCK,256,${x},${y}`);
    const map=new MapFile().fromString(`[Basic]
Name=Cloning source test
MultiplayerOnly=yes
[Map]
Size=0,0,32,32
LocalSize=2,3,27,26
Theater=SNOW
[IsoMapPack5]
[OverlayPack]
1=${solidOverlayPack(255)}
[OverlayDataPack]
1=${solidOverlayPack(0)}
[Waypoints]
0=25025
1=37037
[Structures]
${placements.map((o,i)=>i+"="+o+",0,None,0,0,1,Guard,0,0,0,0,0").join("\n")}
${mode==="capture"?"[Infantry]\n0=Amber,MECHANIC,256,33,31,1,Guard,0,None,0,0,0,0":""}`);
    const terrain={getTileImage:()=>({terrainType:TerrainType.Clear,rampType:0,height:0}),isCliffTile:()=>false,isHighBridgeBoundaryTile:()=>false};
    const modes=new GameModes(new IniFile("[Battle]\n0=Battle,Cloning,fixture.ini,standard,yes"),()=>cfg);
    const humans=["Blue","Amber"].map((name,i)=>({name,countryId:i,colorId:i,startPos:i,teamId:i}));
    const game=GameFactory.create(map as any,terrain,cfg,ar,new IniFile(),new IniFile(),[],71,1,
        {gameSpeed:5,gameMode:0,credits:1500,unitCount:0,maxSlots:2,shortGame:false,multiEngineer:false,cratesAppear:false,superWeapons:false,humanPlayers:humans,aiPlayers:[]} as any,
        modes,true,{},undefined,new BoxedVar(false),new BoxedVar(-1),undefined,"legacy",armed?"extended-169":"none","none");
    const blue=game.getPlayerByName("Blue"),amber=game.getPlayerByName("Amber");
    game.init(blue);game.start();
    const controller=(owner:any)=>{
        const factory=new ActionFactory(),queue=new ActionQueue();
        new ActionFactoryReg().register(factory,game,owner.name);
        const turns=new SoloPlayTurnManager(game,owner,queue,undefined,{recordActions(){}});
        turns.init();return {turns,api:new ActionsApi(game as any,factory,queue,owner)};
    };
    const b=controller(blue),a=controller(amber);let active=b;
    const tick=()=>active.turns.doGameTurn(game.currentTick*active.turns.getTurnMillis());
    const step=(n:number)=>{for(let i=0;i<n;i++)tick();};
    const productType=vehicle?ObjectType.Vehicle:ObjectType.Infantry;
    const queueType=vehicle?QueueType.Vehicles:QueueType.Infantry;
    const facilities=game.world.getAllObjects().filter(o=>o.isBuilding()&&o.name!=="BLOCK") as any[];
    const produce=(owner:any,control:typeof b,partial=false)=>{
        active=control;
        const queue=owner.production.getQueue(queueType);
        const visible=owner.production.getAvailableObjects().some(o=>o.name==="SCOUT");
        const before=owner.credits;
        const units=new Set(owner.getOwnedObjects().map(o=>o.id));
        const deliveries:any[]=[];
        control.api.queueForProduction(queueType,productType,"SCOUT",1);tick();
        const queued=queue.currentSize;
        const state=()=>({credits:owner.credits,paid:queue.getFirst()?.creditsSpent,progress:queue.getFirst()?.progress});
        let parked:any,displaced:any,recovered:any,worldAt:any,worldDisplaced:any,worldRestored:any;
        if(partial) {
            step(12);parked=state();
            if(armed)worldAt={tick:game.currentTick,hash:game.getHash()};
            if(restoreFrom) {
                step(7);displaced=state();
                if(armed)worldDisplaced={tick:game.currentTick,hash:game.getHash()};
                restoreWorldState(game,restoreFrom.world,{strict:true,
                    unspawnObject:o=>game.restoreUnspawnedObject(o),spawnObject:(o,t)=>game.restoreSpawnedObject(o,t)});
                restoreExtensionState(game,restoreFrom.extension,{strict:true,superWeaponWorld:game});
                recovered=state();
                if(armed)worldRestored={tick:game.currentTick,hash:game.getHash()};
            } else {
                const checkpoint=JSON.parse(JSON.stringify({world:captureWorldState(game),extension:captureExtensionState(game)}));
                const restored=cloningSkirmish(armed?"restore-armed":"restore",checkpoint);
                recovered={restored};
            }
        }
        for(let i=0;i<600&&(queue.currentSize||i<5);i++) {
            tick();
            for(const unit of owner.getOwnedObjects().filter(o=>["SCOUT","ALTINF"].includes(o.name)) as any[]) {
                if(units.has(unit.id))continue;
                units.add(unit.id);
                const exact=facilities.find(f=>f.factoryTrait?.deliveringUnit===unit);
                const near=facilities.find(f=>f.owner===owner&&Math.max(Math.abs(f.tile.rx-unit.tile.rx),Math.abs(f.tile.ry-unit.tile.ry))<=1);
                deliveries.push({name:unit.name,source:(exact??near)?.name,spawned:unit.isSpawned,free:!exact});
            }
        }
        return {visible,queued,deliveries,paid:before-owner.credits,remaining:queue.currentSize,
            unitsBuilt:owner.getUnitsBuilt(productType),parked,displaced,recovered,...(armed?{worldAt,worldDisplaced,worldRestored}:{})};
    };
    try{
        step(50);
        if(mode==="capture"){
            active=a;
            const source=facilities.find(f=>f.name==="CUSTOM");
            const engineer=amber.getOwnedObjects().find(o=>o.name==="MECHANIC");
            a.api.orderUnits([engineer.id],OrderType.Capture,source.id);
            for(let i=0;i<200&&source.owner!==amber;i++)tick();
            if(source.owner!==amber)throw Error("Capture did not finish");
            return {blue:produce(blue,b),amber:produce(amber,a),captured:source.owner.name};
        }
        if(deliveryReview){
            const vat=facilities.find(f=>f.name==="VAT");
            b.api.orderUnits([vat.id],OrderType.Move,32,25);step(3);
            const rally=vat.rallyTrait.getRallyPoint();
            const r=produce(blue,b);
            const paid=facilities.find(f=>f.name==="DEPOT"&&f.owner===blue)?.factoryTrait.deliveringUnit;
            const clone=blue.getOwnedObjects().find(o=>o!==paid && (o.name==="SCOUT"||o.name==="ALTINF")) as any;
            if(!paid||!clone)throw Error("Missing paid factory delivery or clone");
            const pos=(o:any)=>[o.tile.rx,o.tile.ry];
            const start=pos(clone);
            step(350);
            return {...r,rally:[rally.rx,rally.ry],start,end:pos(clone),paidRank:paid.veteranLevel,cloneRank:clone.veteranLevel};
        }
        const production=produce(blue,b,mode==="restore"||armed);
        if(outlined){
            const units=blue.getOwnedObjects().filter(o=>o.name==="SCOUT");
            return {...production,positions:units.map(o=>[o.tile.rx,o.tile.ry])};
        }
        if(!armed)return production;
        // Both ordinary units must come from the actual paid queue + clone
        // delivery, never from a spawned substitute or edited weapon state.
        const paid=blue.getOwnedObjects().find(o=>o.name==="SCOUT") as any,clone=blue.getOwnedObjects().find(o=>o.name==="ALTINF") as any;
        const target=facilities.find(f=>f.owner===amber&&f.name==="DEPOT");
        if(!paid||!clone||!target)throw Error("Missing delivered authored armed pair");
        step(10);
        const bank=blue.credits,origins:any[]=[],shots:any[]=[];
        game.events.subscribe(EventType.ObjectSpawn,(e:any)=>{
            const obj=e.gameObject,host=obj.fromObject;
            if(!obj.isProjectile?.()||(host!==paid&&host!==clone))return;
            origins.push({id:obj.id,unit:host.name,host:host.id,weapon:obj.fromWeapon.name,tick:game.currentTick,
                facing:obj.direction,source:host.position.worldPosition.toArray(),origin:obj.position.worldPosition.toArray(),target:obj.target.getWorldCoords().toArray()});
        });
        game.events.subscribe(EventType.WeaponFire,(e:any)=>{if(e.gameObject===paid||e.gameObject===clone)shots.push({unit:e.gameObject.name,tick:game.currentTick,cooldown:e.weapon.getCooldownTicks()});});
        b.api.orderUnits([paid.id,clone.id],OrderType.Attack,target.id);
        for(let i=0;i<350&&[paid,clone].some(o=>origins.filter(s=>s.host===o.id).length<6);i++)tick();
        b.api.orderUnits([paid.id,clone.id],OrderType.Stop);tick();
        if([paid,clone].some(o=>origins.filter(s=>s.host===o.id).length<6))throw Error("Delivered authored units did not emit complete bursts");
        return {...production,battle:{paidId:paid.id,cloneId:clone.id,paidValue:paid.purchaseValue,cloneValue:clone.purchaseValue,
            afterCredits:blue.credits,beforeCredits:bank,hp:target.healthTrait.getHitPoints(),origins,shots,hash:game.getHash()}};
    }finally {a.turns.dispose();b.turns.dispose();game.dispose();}
}
