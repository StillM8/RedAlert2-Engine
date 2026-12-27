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
import { QueueType, QueueStatus } from "@/game/player/production/ProductionQueue";
import { SuperWeaponStatus } from "@/game/SuperWeapon";
import { OrderType } from "@/game/order/OrderType";
import { EventType } from "@/game/event/EventType";
import { SoloPlayTurnManager } from "@/network/gamestate/SoloPlayTurnManager";
import { captureExtensionState, restoreExtensionState } from "@/game/state/ExtensionStateSnapshot";
import { captureWorldState, restoreWorldState } from "@/game/state/WorldStateSnapshot";
import { rules, art, solidOverlayPack } from "./AuthoredRelayContent";

type Mode="normal"|"duplicate"|"restore"|"shell-off"|"phobos-power";
export function upgradeSuperWeaponSkirmish(mode:Mode="normal",restoreFrom?:any):any {
    const cfg=rules.clone(), ar=art.clone(), mixed=mode==="phobos-power";
    const sw=(name:string,extra:string="")=>`[${name}]
Type=UnitDelivery
IsPowered=yes
RechargeTime=0.05
SW.Deferment=1
Deliver.Types=VAN
Deliver.Owner=invoker
SW.RangeMaximum=6
${extra}`;
    cfg.mergeWith(new IniFile(`[General]
BuildSpeed=0.3
MaximumQueuedObjects=5
RefundPercent=50%
[BuildingTypes]
1=YARD
2=HUB
3=MODULE
4=AUX
5=EXTRA
[YARD]
Factory=BuildingType
ConstructionYard=yes
Strength=300
Owner=Indigo,Ochre
[HUB]
Strength=400
Cost=200
TechLevel=1
Owner=Indigo,Ochre
Capturable=yes
Upgrades=2
Power=-25
Powered=yes
SuperWeapon=BASIC
[MODULE]
Strength=80
Cost=120
TechLevel=1
Prerequisite=HUB
BuildCat=Tech
PowersUpBuilding=HUB
PowersUpToLevel=-1
Owner=Indigo,Ochre
SuperWeapon=DELIVERY
SuperWeapon2=LEGACYSLOT
SuperWeapons=basic,DELIVERY,LISTSLOT,NEGSLOT,COUNTRYONLY,AUXGATED,PLAIN,SHELLOFF
[AUX]
Strength=200
Power=100
Owner=Indigo,Ochre
Capturable=yes
[EXTRA]
Strength=200
Owner=Indigo,Ochre
Capturable=yes
[SuperWeaponTypes]
0=BASIC
1=DELIVERY
2=LEGACYSLOT
3=LISTSLOT
4=NEGSLOT
5=COUNTRYONLY
6=AUXGATED
7=PLAIN
8=SHELLOFF
[BASIC]
Type=PsychicReveal
IsPowered=no
RechargeTime=1
[PLAIN]
Type=PsychicReveal
IsPowered=no
RechargeTime=1
${sw("DELIVERY")}
${sw("SHELLOFF","DisableableFromShell=yes")}
${sw("LEGACYSLOT","AuxBuilding=MODULE")}
${sw("LISTSLOT","SW.AuxBuildings=MODULE")}
${sw("NEGSLOT","SW.NegBuildings=MODULE")}
${sw("COUNTRYONLY","SW.RequiredHouses=Indigo")}
${sw("AUXGATED","AuxBuilding=AUX\nSW.AuxBuildings=EXTRA")}`));
    // Optional authored mixed profile uses the same installed provider and ordinary
    // host power ledger; neither an effect phase nor a paid production slot is injected.
    if(mixed)cfg.mergeWith(new IniFile(`[HUB]
Armor=steel
AttachEffect.AttachTypes=FieldDone
[MODULE]
Power=15
[AttachEffectTypes]
0=FieldDone
[FieldDone]
Duration=-1
ArmorMultiplier=2
Powered=yes
[VAN]
Strength=200
Sight=10
ROT=15
Turret=yes
CanPassiveAquire=no
Primary=PowerProbe
[PowerProbe]
Damage=40
ROF=600
Range=8
Speed=100
Warhead=PowerProbeWH
Projectile=ProbeFlash
[ProbeFlash]
Inviso=yes
AG=yes
[Warheads]
74=PowerProbeWH
[PowerProbeWH]
AffectsOwner=yes
AffectsAllies=yes
Verses=100%,100%,100%,100%,100%,100%,100%,100%,100%,100%,100%`));
    ar.mergeWith(new IniFile("[YARD]\nFoundation=1x1\n[HUB]\nFoundation=2x2\n[MODULE]\nFoundation=1x1\n[AUX]\nFoundation=1x1\n[EXTRA]\nFoundation=1x1"));
    const objects=[
        "Blue,YARD,256,18,22,0,None,0,0,1,Guard,0,0,0,0,0",
        "Blue,HUB,256,20,20,0,None,0,0,1,Guard,0,0,0,0,0",
        "Blue,AUX,256,20,24,0,None,0,0,1,Guard,0,0,0,0,0",
        "Blue,EXTRA,256,21,24,0,None,0,0,1,Guard,0,0,0,0,0",
        "Amber,YARD,256,27,24,0,None,0,0,1,Guard,0,0,0,0,0",
        "Amber,DEPOT,256,26,25,0,None,0,0,1,Guard,0,0,0,0,0",
    ];
    const map=new MapFile().fromString(`[Basic]
Name=Installed special upgrades
MultiplayerOnly=yes
[Map]
Size=0,0,24,24
LocalSize=2,3,19,18
Theater=SNOW
[IsoMapPack5]
[OverlayPack]
1=${solidOverlayPack(255)}
[OverlayDataPack]
1=${solidOverlayPack(0)}
[Waypoints]
0=19019
1=26026
[Structures]
${objects.map((o,i)=>i+"="+o).join("\n")}
[Infantry]
0=Amber,MECHANIC,256,22,20,1,Guard,0,None,0,0,0,0
1=Amber,MECHANIC,256,22,23,1,Guard,0,None,0,0,0,0
2=Amber,MECHANIC,256,22,25,1,Guard,0,None,0,0,0,0
${mixed?`[Units]
0=Blue,VAN,256,19,19,0,Guard,None,0,0,0,0,0,0
1=Blue,VAN,256,19,21,0,Guard,None,0,0,0,0,0,0
2=Blue,VAN,256,21,19,0,Guard,None,0,0,0,0,0,0`:""}`);
    const terrain={getTileImage:()=>({terrainType:TerrainType.Clear,rampType:0,height:0}),isCliffTile:()=>false,isHighBridgeBoundaryTile:()=>false};
    const modes=new GameModes(new IniFile("[Battle]\n0=Battle,Special upgrades,fixture.ini,standard,yes"),()=>cfg);
    const humans=["Blue","Amber"].map((name,i)=>({name,countryId:i,colorId:i,startPos:i,teamId:i}));
    const game=GameFactory.create(map as any,terrain,cfg,ar,new IniFile(),new IniFile(),[],71,1,
        {gameSpeed:5,gameMode:0,credits:2000,unitCount:0,maxSlots:2,shortGame:false,multiEngineer:false,cratesAppear:false,superWeapons:mode!=="shell-off",humanPlayers:humans,aiPlayers:[]} as any,
        modes,true,{},undefined,new BoxedVar(false),new BoxedVar(-1),undefined,"legacy","none",mixed?"0.4.0.2":"none");
    const blue=game.getPlayerByName("Blue"),amber=game.getPlayerByName("Amber");game.init(blue);game.start();
    const controller=(owner:any)=>{
        const factory=new ActionFactory(),queue=new ActionQueue();
        new ActionFactoryReg().register(factory,game,owner.name);
        const turns=new SoloPlayTurnManager(game,owner,queue,undefined,{recordActions(){}});turns.init();
        return {turns,api:new ActionsApi(game as any,factory,queue,owner)};
    };
    const b=controller(blue),a=controller(amber);let active=b;
    const tick=()=>active.turns.doGameTurn(game.currentTick*active.turns.getTurnMillis());
    const step=(n:number)=>{for(let i=0;i<n;i++)tick();};
    const host=blue.getOwnedObjects().find(o=>o.name==="HUB") as any;
    const aux=blue.getOwnedObjects().find(o=>o.name==="AUX") as any;
    const extra=blue.getOwnedObjects().find(o=>o.name==="EXTRA") as any;
    const names=(owner:any)=>owner.superWeaponsTrait.getAll().map((w:any)=>w.name).sort();
    const swState=(owner:any,name:string)=>{
        const w=owner.superWeaponsTrait.get(name);
        return w ? {status:w.status,charge:w.chargeTicks,shots:w.shotsFired} : null;
    };
    const count=(owner:any)=>owner.getOwnedObjects().filter(o=>o.name==="VAN").length;
    const install=()=>{
        active=b;
        const q=blue.production.getQueue(QueueType.Structures);
        b.api.queueForProduction(QueueType.Structures,ObjectType.Building,"MODULE",1);
        for(let i=0;i<600&&q.status!==QueueStatus.Ready;i++)tick();
        if(q.status!==QueueStatus.Ready)throw Error("Module payment did not complete");
        b.api.placeBuilding("MODULE",21,21);tick();
        if(!host.aresUpgradeTrait?.getInstalledNames().includes("MODULE"))throw Error("Module not installed");
    };
    const capture=(building:any)=>{
        active=a;
        const engineer=amber.getOwnedObjects().filter(o=>o.name==="MECHANIC")
            .sort((x:any,y:any)=>Math.hypot(x.tile.rx-building.tile.rx,x.tile.ry-building.tile.ry)-
                Math.hypot(y.tile.rx-building.tile.rx,y.tile.ry-building.tile.ry))[0];
        a.api.orderUnits([engineer.id],OrderType.Capture,building.id);
        for(let i=0;i<300&&building.owner!==amber;i++)tick();
        if(building.owner!==amber)throw Error("Capture failed: "+building.name);
        step(2);
    };
    const launch=(owner:any, control:typeof b, target:{rx:number,ry:number}, name="DELIVERY")=>{
        active=control;
        const before=count(owner);control.api.activateSuperWeapon(name,target);step(4);
        return {delivered:count(owner)-before,sw:swState(owner,name)};
    };
    const near={rx:23,ry:21},far={rx:28,ry:28};
    const probes=blue.getOwnedObjects().filter((o:any)=>o.name==="VAN").sort((x:any,y:any)=>x.id-y.id);
    const hashParts=()=>{const g=game as any;return {objects:g.world.getAllObjects().slice().sort((a:any,b:any)=>a.id-b.id).map((o:any)=>[o.id,o.name,o.getHash()]),players:g.playerList.getAll().map((p:any)=>[p.name,p.getHash()]),prng:g.prng.getHash(),countdown:g.countdownTimer.getHash(),selection:g.unitSelection?.getHash?.(),alliance:g.alliances.getHash(),services:[g.aresAnimationDamageRuntime.getHash(),g.aresParticleRuntime.getHash(),g.aresParticleDamageRuntime.getHash(),g.aresLaserFenceRuntime.getHash(),g.aresMakeInfantryService.getHash(),g.aresSecretLabService?.getHash?.(),g.triggers?.getHash?.(),g.teamRuntime?.getHash?.(),g.rules?.getObjectTechLevelOverrideHash?.()],traits:g.traits.getAll().map((t:any)=>[t.constructor.name,t.getHash?.()])};};
    const readMixed=()=>({tick:game.currentTick,owner:host.owner.name,hostId:host.id,hp:host.healthTrait.getHitPoints(),
        bluePower:[blue.powerTrait.power,blue.powerTrait.drain],amberPower:[amber.powerTrait.power,amber.powerTrait.drain],
        isPowered:host.poweredTrait?.isPoweredOn(),effect:host.phobosInnateEffectTrait?.captureState(),
        paidSlots:host.aresUpgradeTrait.captureState().slots.map((s:any)=>[s.name,s.paidPrice]),
        blueSw:swState(blue,"DELIVERY"),amberSw:swState(amber,"DELIVERY"),hash:game.getHash()});
    const fire=(index:number)=>{
        const shooter=probes[index],hp=host.healthTrait.getHitPoints(),shots:number[]=[];
        if(!shooter)throw Error("Missing authored probe");
        const listener=(e:any)=>{if(e.gameObject===shooter)shots.push(game.currentTick);};
        game.events.subscribe(EventType.WeaponFire,listener);
        active=b;
        b.api.orderUnits([shooter.id],host.owner===blue?OrderType.ForceAttack:OrderType.Attack,host.id);
        for(let i=0;i<120&&host.healthTrait.getHitPoints()===hp;i++)tick();
        const failureProbe={id:shooter.id,owner:shooter.owner.name,tile:[shooter.tile?.rx,shooter.tile?.ry],primary:shooter.primaryWeapon?.rules?.name,attack:shooter.attackTrait?.captureState?.()};
        b.api.orderUnits([shooter.id],OrderType.Stop);tick();
        if(shots.length!==1||host.healthTrait.getHitPoints()===hp)throw Error("Authored mixed probe failed: "+JSON.stringify({shots,failureProbe,state:readMixed()}));
        return {damage:hp-host.healthTrait.getHitPoints(),shots:shots.slice(),state:readMixed()};
    };
    try {
        step(50);
        const initial=names(blue),basic=blue.superWeaponsTrait.get("BASIC");
        const before=blue.credits;
        install();
        const after=names(blue),paid=before-blue.credits,first=swState(blue,"DELIVERY");
        const sameBasic=blue.superWeaponsTrait.get("BASIC")===basic;
        const standalone=game.world.getAllObjects().some((o:any)=>o.name==="MODULE");
        if(mixed){
            step(100);
            const online=fire(0),blueDelivery=launch(blue,b,near);
            capture(host);
            const offline=fire(1),offlineDelivery=launch(amber,a,near);
            // Fresh deterministic replay starts from a fresh game, repeats only
            // authored orders, then displaces the stopped checkpoint before restoring.
            const boundary=readMixed(),boundaryParts=hashParts();
            const snapshot=JSON.parse(JSON.stringify({world:captureWorldState(game),extension:captureExtensionState(game)}));
            let displaced:any=null,restored:any=null,restoreDiff:any=null;
            if(restoreFrom){
                step(5);displaced=readMixed();
                restoreWorldState(game,restoreFrom.world,{strict:true,
                    unspawnObject:o=>game.restoreUnspawnedObject(o),spawnObject:(o,t)=>game.restoreSpawnedObject(o,t)});
                restoreExtensionState(game,restoreFrom.extension,{strict:true,superWeaponWorld:game});
                restored=readMixed();
                const actual={world:captureWorldState(game),extension:captureExtensionState(game)};
                const restoredParts=hashParts();
                restoreDiff={parts:Object.keys(boundaryParts).filter(k=>JSON.stringify((boundaryParts as any)[k])!==JSON.stringify((restoredParts as any)[k])).map(k=>[k,(boundaryParts as any)[k],(restoredParts as any)[k]]),world:Object.keys(restoreFrom.world).filter(k=>JSON.stringify(restoreFrom.world[k])!==JSON.stringify((actual.world as any)[k])),extension:Object.keys(restoreFrom.extension).filter(k=>JSON.stringify(restoreFrom.extension[k])!==JSON.stringify((actual.extension as any)[k]))};
                for(const k of restoreDiff.world)if(k!=="objects")restoreDiff[k]=[restoreFrom.world[k],(actual.world as any)[k]];
                if(restoreDiff.world.includes("objects"))restoreDiff.objects=restoreFrom.world.objects.map((o:any,i:number)=>({id:o.id,fields:Object.keys(o).filter(k=>JSON.stringify(o[k])!==JSON.stringify((actual.world as any).objects[i]?.[k]))})).filter((o:any)=>o.fields.length);
            }
            const idleTrace=[];for(let i=0;i<15;i++){tick();idleTrace.push(readMixed());}
            capture(aux);capture(extra);step(100);
            const recovered=fire(2),amberDelivery=launch(amber,a,near);
            const afterRecovery=readMixed();
            active=a;a.api.sellBuilding(host.id);
            for(let i=0;i<150&&game.world.hasObjectId(host.id);i++)tick();
            if(game.world.hasObjectId(host.id))throw Error("Mixed host sale incomplete");
            step(3);const sold=launch(amber,a,near);
            const result={paid,standalone,online,offline,recovered,blueDelivery,offlineDelivery,amberDelivery,afterRecovery,sold,
                afterSale:names(amber),powerAfterSale:[amber.powerTrait.power,amber.powerTrait.drain],boundary,displaced,restored,restoreDiff,idleTrace};
            return restoreFrom?result:{...result,cold:upgradeSuperWeaponSkirmish("phobos-power",snapshot)};
        }
        if(mode==="duplicate") {
            const original=blue.superWeaponsTrait.get("DELIVERY");
            step(2); install();
            return {initial,after,paid,first,sameBasic,standalone,
                slots:host.aresUpgradeTrait.getInstalledNames(), afterDuplicate: names(blue),
                sameDelivery:blue.superWeaponsTrait.get("DELIVERY")===original};
        }
        if(mode==="restore"){
            step(7);
            const checkpointState=swState(blue,"DELIVERY");
            if(restoreFrom) {
                step(5);
                const displaced=swState(blue,"DELIVERY");
                restoreWorldState(game,restoreFrom.world,{strict:true,
                    unspawnObject:o=>game.restoreUnspawnedObject(o),spawnObject:(o,t)=>game.restoreSpawnedObject(o,t)});
                restoreExtensionState(game,restoreFrom.extension,{strict:true,superWeaponWorld:game});
                const restored=swState(blue,"DELIVERY");
                step(100);
                return {initial,after,paid,first,sameBasic,standalone,checkpointState,displaced,restored,result:launch(blue,b,near)};
            }
            const checkpoint=JSON.parse(JSON.stringify({world:captureWorldState(game),extension:captureExtensionState(game)}));
            step(100);
            return {initial,after,paid,first,sameBasic,standalone,checkpointState,result:launch(blue,b,near),restored:upgradeSuperWeaponSkirmish("restore",checkpoint)};
        }
        step(100);
        const farLaunch=launch(blue,b,far),nearLaunch=launch(blue,b,near);
        capture(host);
        const previousAfterCapture=names(blue),nextAfterCapture=names(amber),paused=swState(amber,"DELIVERY"),plainPaused=swState(amber,"PLAIN");
        const unavailableLaunch=launch(amber,a,near);
        capture(aux);
        const afterAux=names(amber);
        capture(extra);
        const afterBoth=names(amber);
        step(100);
        const capturedLaunch=launch(amber,a,near);
        active=a;
        a.api.sellBuilding(host.id);
        for(let i=0;i<150&&game.world.hasObjectId(host.id);i++)tick();
        if(game.world.hasObjectId(host.id))throw Error("Host sale incomplete");
        step(3);
        const afterSale=names(amber),soldLaunch=launch(amber,a,near);
        return {initial,after,paid,first,sameBasic,standalone,farLaunch,nearLaunch,
            previousAfterCapture,nextAfterCapture,paused,plainPaused,unavailableLaunch,afterAux,afterBoth,capturedLaunch,afterSale,soldLaunch};
    } finally {a.turns.dispose();b.turns.dispose();game.dispose();}
}
