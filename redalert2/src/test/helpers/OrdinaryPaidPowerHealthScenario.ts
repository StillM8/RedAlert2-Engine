import {IniFile} from "@/data/IniFile";
import {MapFile} from "@/data/MapFile";
import {ObjectType} from "@/engine/type/ObjectType";
import {BuildStatus} from "@/game/gameobject/Building";
import {ActionsApi} from "@/game/api/ActionsApi";
import {ActionFactory} from "@/game/action/ActionFactory";
import {ActionFactoryReg} from "@/game/action/ActionFactoryReg";
import {ActionQueue} from "@/game/action/ActionQueue";
import {SoloPlayTurnManager} from "@/network/gamestate/SoloPlayTurnManager";
import {OrderType} from "@/game/order/OrderType";
import {QueueType,QueueStatus} from "@/game/player/production/ProductionQueue";
import {EventType} from "@/game/event/EventType";
import {rules,art,solidOverlayPack} from "@/test/helpers/AuthoredRelayContent";
import {startAuthoredNpatchSkirmish} from "@/test/helpers/AuthoredNpatchSkirmish";

export type PowerHealthMode="positive"|"negative"|"lethal"|"emp"|"rounding"|"capture"|"warp"|"warp-negative"|"warp-emp"|"warp-lethal"|"warp-capture"|"warp-neutral";

/** Identical fixture checks in Bun and the asset-free browser run. */
export type PowerHealthExpect=(actual:any)=>{
    toBe(expected:any):void;toEqual(expected:any):void;toBeTruthy():void;
    toBeUndefined():void;toBeNull():void;toHaveLength(expected:number):void;toMatchObject(expected:any):void;
};
/** All plant construction, enemy attacks, damage,
 * EMP, paid wrench repair and destruction use normal actions/events. No
 * garrison, injected health, fake power entries or owner data. */
export function runOrdinaryPaidPowerHealthScenario(mode:PowerHealthMode,expect:PowerHealthExpect){
    const usesWarp=mode.startsWith("warp"),usesEMP=mode==="emp"||mode==="warp-emp";
    const usesCapture=mode==="capture"||mode==="warp-capture",usesNeutral=mode==="warp-neutral";
    const cfg=rules.clone().mergeWith(new IniFile(`[General]
BuildSpeed=0.01
MaximumQueuedObjects=5
RepairRate=0.01
RepairStep=20
RepairPercent=50%
${usesNeutral?"EngineerAlwaysCaptureTech=yes":""}
[DEPOT]
ConstructionYard=yes
Factory=BuildingType
BaseNormal=yes
Sight=12
Power=1000
[BuildingTypes]
1=PLANT
[PLANT]
BuildCat=Power
Strength=200
Cost=200
Armor=steel
Owner=Indigo,Ochre
TechLevel=1
Adjacent=5
BaseNormal=yes
Power=${mode==="negative"||mode==="warp-negative"?-60:150}
Repairable=yes
ClickRepairable=yes
ImmuneToEMP=no
Warpable=yes
Capturable=yes
${usesNeutral?"NeedsEngineer=yes":""}
CanPassiveAquire=no
CanRetaliate=no
Sight=8
[VAN]
Strength=200
Armor=steel
ROT=15
Turret=yes
Sight=12
Trainable=no
Primary=TestShot
CanPassiveAquire=no
CanRetaliate=no
[TestShot]
Damage=${mode==="lethal"?300:mode==="rounding"?1:usesCapture?120:60}
ROF=60
Range=10
Speed=100
Projectile=TestInstant
Warhead=TestWH
FireOnce=yes
[TestWH]
Verses=100%,100%,100%,100%,100%,100%,100%,100%,100%,100%,100%
${usesEMP?"EMP.Duration=12\nEMP.Cap=12":""}
[InfantryTypes]
1=PHASER
[PHASER]
Strength=200
Cost=100
Trainable=no
Owner=Indigo,Ochre
Sight=15
Speed=6
SpeedType=Foot
MovementZone=Infantry
Locomotor={4A582744-9839-11d1-B709-00A024DDAFD1}
Primary=WarpShot
CanPassiveAquire=no
CanRetaliate=no
[WarpShot]
Damage=100
ROF=600
Range=10
Speed=100
Projectile=TestInstant
Warhead=WarpWH
[WarpWH]
Verses=100%,100%,100%,100%,100%,100%,100%,100%,100%,100%,100%
Temporal=yes
[TestInstant]
Inviso=yes
AG=yes
[Clear]
Foot=100%
Track=100%
Wheel=100%
Buildable=yes`));
    const gfx=art.clone().mergeWith(new IniFile("[PLANT]\nFoundation=1x1\n"));
    const map=new MapFile().fromString(`[Basic]
Name=Authored ordinary paid plant health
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
0=Blue,DEPOT,256,23,21,0,None,0,0,1,Guard,0,0,0,0,0
1=Amber,DEPOT,256,29,26,0,None,0,0,1,Guard,0,0,0,0,0
${usesNeutral?"2=Civilian,PLANT,256,27,22,0,None,0,0,1,Guard,0,0,0,0,0":""}
[Units]
0=Amber,VAN,256,30,22,0,Guard,None,0,0,0,0,0,0
${usesCapture||usesWarp?`[Infantry]
0=Amber,${usesCapture?"MECHANIC":"PHASER"},256,29,23,1,Guard,0,None,0,0,0,0,0
${mode==="warp-capture"?"1=Amber,PHASER,256,30,23,1,Guard,0,None,0,0,0,0,0":usesNeutral?"1=Amber,MECHANIC,256,30,23,1,Guard,0,None,0,0,0,0,0":""}`:""}`);
    const {game,local,actions,turns}=startAuthoredNpatchSkirmish(cfg,map,"none",gfx);
    const amber=game.getPlayerByName("Amber");
    const amberFactory=new ActionFactory(),amberQueue=new ActionQueue();new ActionFactoryReg().register(amberFactory,game,amber.name);
    const enemy=new ActionsApi(game as any,amberFactory,amberQueue,amber);
    const enemyTurns=new SoloPlayTurnManager(game,amber,amberQueue,undefined,{recordActions(){}});enemyTurns.init();
    const shooter=game.world.getAllObjects().find((o:any)=>o.name==="VAN"&&o.owner===amber) as any;
    const second=game.world.getAllObjects().find((o:any)=>o.name===(mode==="capture"?"MECHANIC":"PHASER")&&o.owner===amber) as any;
    const engineer=usesCapture||usesNeutral?game.world.getAllObjects().find((o:any)=>o.name==="MECHANIC"&&o.owner===amber):undefined;
    const queue=local.production.getQueue(QueueType.Structures),worker=game.getConstructionWorker(local);
    let plant:any;
    const events:any[]=[],hashes:number[]=[],amberPowerEvents:any[]=[];
    const current=()=>({tick:game.currentTick,hp:plant?.healthTrait.getHitPoints(),power:local.powerTrait.debugGetState().power,
        drain:local.powerTrait.debugGetState().drain,nominal:(local.powerTrait as any).powerByObject.get(plant)??null,
        bank:local.credits,emp:plant?.empTrait?.isUnderEMP()??false,empFrames:plant?.empTrait?.getRemainingFrames()??0,dead:plant?.isDestroyed??false,spawned:plant?.isSpawned??false,
        warped:plant?.warpedOutTrait?.isActive()??false});
    game.events.subscribe(EventType.HealthChange,(e:any)=>{if(e.target===plant)events.push({kind:"health",...current()});});
    game.events.subscribe(EventType.PowerChange,(e:any)=>{if(e.target===local&&plant)events.push({kind:"power",eventPower:e.power,eventDrain:e.drain,...current()});
        if(e.target===amber&&plant)amberPowerEvents.push({tick:game.currentTick,power:e.power,drain:e.drain,owner:plant.owner?.name});});
    game.events.subscribe(EventType.InflictDamage,(e:any)=>{if(e.target===plant)events.push({kind:"damage",actualAttacker:e.attacker?.obj===shooter,amount:e.damageHitPoints,...current()});});
    game.events.subscribe(EventType.ObjectDestroy,(e:any)=>{if(e.target===plant)events.push({kind:"destroy",actualAttacker:e.attackerInfo?.obj===shooter,...(usesWarp?{actualTemporalAttacker:e.attackerInfo?.obj===second}:{}),...current()});});
    game.events.subscribe(EventType.WeaponFire,(e:any)=>{if(e.gameObject===shooter&&plant)events.push({kind:"fire",...current()});});
    const step=(remote=false)=>{const t=remote?enemyTurns:turns;t.doGameTurn(game.currentTick*t.getTurnMillis());hashes.push(game.getHash());};
    const until=(pred:()=>boolean,max=1200)=>{for(let i=0;i<max&&!pred();i++)step();if(!pred())throw Error("Plant condition timeout: "+JSON.stringify(current()));};
    try{
        expect(shooter).toBeTruthy();
        if(usesNeutral){
            plant=game.world.getAllObjects().find((o:any)=>o.name==="PLANT");
            expect(plant?.owner.isNeutral).toBe(true);expect(plant.rules.needsEngineer).toBe(true);
            expect(second?.primaryWeapon?.warhead.rules.temporal).toBe(true);expect(engineer?.rules.engineer).toBe(true);
            const originalOwner=plant.owner;
            const neutralRead=()=>({...current(),neutral:plant.owner===originalOwner,
                neutralNominal:originalOwner.powerTrait?.powerByObject?.get(plant)??null,
                amberPower:amber.powerTrait.debugGetState().power,
                amberNominal:(amber.powerTrait as any).powerByObject.get(plant)??null});
            const initial=neutralRead();events.length=0;amberPowerEvents.length=0;
            enemy.orderUnits([second.id],OrderType.ForceAttack,plant.id);step(true);
            until(()=>plant.warpedOutTrait.isActive());const warped=neutralRead();
            enemy.orderUnits([second.id],OrderType.Stop);step(true);
            until(()=>!plant.warpedOutTrait.isActive());const unwarped=neutralRead();
            enemy.orderUnits([engineer!.id],OrderType.Capture,plant.id);step(true);
            until(()=>plant.owner===amber);const final=neutralRead();
            expect(final.hp).toBe(200);expect(final.neutralNominal).toBeNull();
            return {initial,warped,unwarped,final,events,amberPowerEvents,hashes};
        }
        actions.queueForProduction(QueueType.Structures,ObjectType.Building,"PLANT",1);step();
        expect(queue.currentSize).toBe(1);until(()=>queue.status===QueueStatus.Ready);
        const tile=game.map.tiles.getByMapCoords(27,22)!;expect(worker.canPlaceAt("PLANT",tile,{normalizedTile:true,paidPlacement:true})).toBe(true);
        actions.placeBuilding("PLANT",27,22);step();expect(queue.currentSize).toBe(0);
        plant=local.getOwnedObjects().find((o:any)=>o.name==="PLANT");expect(plant).toBeTruthy();
        until(()=>plant.buildStatus===BuildStatus.Ready);
        expect(plant.purchaseValue).toBe(200);expect(local.credits).toBe(800);expect(plant.healthTrait.getHitPoints()).toBe(200);
        expect(plant.garrisonTrait).toBeUndefined();expect(plant.owner).toBe(local);expect(plant.isSpawned).toBe(true);
        const initial=current();events.length=0;
        enemy.orderUnits([shooter.id],OrderType.Attack,plant.id);step(true);
        until(()=>events.some(e=>e.kind==="damage"));
        const damaged=current();expect(events.filter(e=>e.kind==="damage")).toHaveLength(1);
        expect(events.find(e=>e.kind==="damage")?.actualAttacker).toBe(true);
        if(mode==="lethal"){
            until(()=>plant.isDestroyed&&!plant.isSpawned);const final=current();
            expect(events.find(e=>e.kind==="destroy")?.actualAttacker).toBe(true);expect(final.power).toBe(1000);expect(final.drain).toBe(0);
            expect(final.nominal).toBeNull();expect(final.bank).toBe(800);
            return {initial,damaged,final,events,hashes};
        }
        expect(damaged.hp).toBe(mode==="rounding"?199:usesCapture?80:140);expect(plant.isDestroyed).toBe(false);
        enemy.orderUnits([shooter.id],OrderType.Stop);step(true);
        let warped:any,unwarped:any;
        if(usesWarp){
            expect(second?.primaryWeapon?.warhead.rules.temporal).toBe(true);
            enemy.orderUnits([second.id],OrderType.Attack,plant.id);step(true);
            until(()=>plant.warpedOutTrait.isActive());warped=current();
            // Complete the actual attack and release or erasure before
            // asserting the ledger so the baseline captures both transitions.
            expect(warped).toMatchObject({hp:usesCapture?80:140,warped:true});
            if(mode==="warp-lethal"){
                until(()=>plant.isDestroyed&&!plant.isSpawned);
                const final=current();
                expect(events.find(e=>e.kind==="destroy")?.actualTemporalAttacker).toBe(true);
                expect(final.bank).toBe(800);
                return {initial,damaged,warped,final,events,hashes};
            }
            enemy.orderUnits([second.id],OrderType.Stop);step(true);
            until(()=>!plant.warpedOutTrait.isActive());unwarped=current();
            expect(unwarped).toMatchObject({hp:usesCapture?80:140,warped:false});
        }
        if(usesCapture){
            expect(engineer?.rules.engineer).toBe(true);
            enemy.orderUnits([engineer!.id],OrderType.Capture,plant.id);step(true);
            until(()=>plant.owner===amber);
            const captured={...current(),amberPower:amber.powerTrait.debugGetState().power,
                amberNominal:(amber.powerTrait as any).powerByObject.get(plant),engineerConsumed:!amber.getOwnedObjects(true).includes(engineer),owner:plant.owner.name};
            expect(captured).toMatchObject({hp:80,power:1000,nominal:null,amberPower:1060,amberNominal:60,owner:"Amber",engineerConsumed:true});
            expect(amberPowerEvents).toHaveLength(1);
            return {initial,damaged,...(usesWarp?{warped,unwarped}:{}),final:captured,events,amberPowerEvents,hashes};
        }
        let expired:any;const empTimeline:any[]=[];
        if(usesEMP){
            expect(damaged.emp).toBe(true);
            for(let i=0;i<120&&plant.empTrait.isUnderEMP();i++){empTimeline.push(current());step();}
            expect(plant.empTrait.isUnderEMP()).toBe(false);expired=current();empTimeline.push(expired);
        }
        actions.toggleRepairWrench(plant.id);step();
        until(()=>plant.healthTrait.getHitPoints()===200&&plant.autoRepairTrait.isDisabled());
        const final=current();expect(final.bank).toBe(mode==="rounding"?790:770);expect(final.hp).toBe(200);expect(final.spawned&&!final.dead).toBe(true);
        expect(events.filter(e=>e.kind==="fire")).toHaveLength(1);
        expect(events.filter(e=>e.kind==="health").map(e=>[e.hp,e.bank])).toEqual(mode==="rounding"?[[199,800],[200,790]]:[[140,800],[160,790],[180,780],[200,770]]);
        return {initial,damaged,expired,warped,unwarped,final,empTimeline,events,hashes};
    }finally{turns.dispose();enemyTurns.dispose();game.dispose();}
}
