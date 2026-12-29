import {expect,test} from "bun:test";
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

type Mode="positive"|"negative"|"lethal"|"emp"|"rounding"|"capture"|"warp";
/** All plant construction, enemy attacks, damage,
 * EMP, paid wrench repair and destruction use normal actions/events. No
 * garrison, injected health, fake power entries or owner data. */
function scenario(mode:Mode){
    const cfg=rules.clone().mergeWith(new IniFile(`[General]
BuildSpeed=0.01
MaximumQueuedObjects=5
RepairRate=0.01
RepairStep=20
RepairPercent=50%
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
Power=${mode==="negative"?-60:150}
Repairable=yes
ClickRepairable=yes
ImmuneToEMP=no
Warpable=yes
Capturable=yes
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
Damage=${mode==="lethal"?300:mode==="rounding"?1:mode==="capture"?120:60}
ROF=60
Range=10
Speed=100
Projectile=TestInstant
Warhead=TestWH
FireOnce=yes
[TestWH]
Verses=100%,100%,100%,100%,100%,100%,100%,100%,100%,100%,100%
${mode==="emp"?"EMP.Duration=12\nEMP.Cap=12":""}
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
[Units]
0=Amber,VAN,256,30,22,0,Guard,None,0,0,0,0,0,0
${mode==="capture"||mode==="warp"?`[Infantry]
0=Amber,${mode==="capture"?"MECHANIC":"PHASER"},256,29,23,1,Guard,0,None,0,0,0,0,0`:""}`);
    const {game,local,actions,turns}=startAuthoredNpatchSkirmish(cfg,map,"none",gfx);
    const amber=game.getPlayerByName("Amber");
    const amberFactory=new ActionFactory(),amberQueue=new ActionQueue();new ActionFactoryReg().register(amberFactory,game,amber.name);
    const enemy=new ActionsApi(game as any,amberFactory,amberQueue,amber);
    const enemyTurns=new SoloPlayTurnManager(game,amber,amberQueue,undefined,{recordActions(){}});enemyTurns.init();
    const shooter=game.world.getAllObjects().find((o:any)=>o.name==="VAN"&&o.owner===amber) as any;
    const second=game.world.getAllObjects().find((o:any)=>o.name===(mode==="capture"?"MECHANIC":"PHASER")&&o.owner===amber) as any;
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
    game.events.subscribe(EventType.ObjectDestroy,(e:any)=>{if(e.target===plant)events.push({kind:"destroy",actualAttacker:e.attackerInfo?.obj===shooter,...current()});});
    game.events.subscribe(EventType.WeaponFire,(e:any)=>{if(e.gameObject===shooter&&plant)events.push({kind:"fire",...current()});});
    const step=(remote=false)=>{const t=remote?enemyTurns:turns;t.doGameTurn(game.currentTick*t.getTurnMillis());hashes.push(game.getHash());};
    const until=(pred:()=>boolean,max=1200)=>{for(let i=0;i<max&&!pred();i++)step();if(!pred())throw Error("Plant condition timeout: "+JSON.stringify(current()));};
    try{
        expect(shooter).toBeTruthy();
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
        expect(damaged.hp).toBe(mode==="rounding"?199:mode==="capture"?80:140);expect(plant.isDestroyed).toBe(false);
        enemy.orderUnits([shooter.id],OrderType.Stop);step(true);
        if(mode==="capture"){
            expect(second?.rules.engineer).toBe(true);
            enemy.orderUnits([second.id],OrderType.Capture,plant.id);step(true);
            until(()=>plant.owner===amber);
            const captured={...current(),amberPower:amber.powerTrait.debugGetState().power,
                amberNominal:(amber.powerTrait as any).powerByObject.get(plant),engineerConsumed:!amber.getOwnedObjects(true).includes(second),owner:plant.owner.name};
            expect(captured).toMatchObject({hp:80,power:1000,nominal:null,amberPower:1060,amberNominal:60,owner:"Amber",engineerConsumed:true});
            expect(amberPowerEvents).toHaveLength(1);
            return {initial,damaged,final:captured,events,amberPowerEvents,hashes};
        }
        let warped:any,unwarped:any;
        if(mode==="warp"){
            expect(second?.primaryWeapon?.warhead.rules.temporal).toBe(true);
            enemy.orderUnits([second.id],OrderType.Attack,plant.id);step(true);
            until(()=>plant.warpedOutTrait.isActive());warped=current();
            // The separate pre-existing world warp notification does not
            // currently remove this generator. Do not widen health routing
            // into that lifecycle; the damaged nominal is still current.
            expect(warped).toMatchObject({hp:140,power:1105,nominal:105,warped:true});
            enemy.orderUnits([second.id],OrderType.Stop);step(true);
            until(()=>!plant.warpedOutTrait.isActive());unwarped=current();
            expect(unwarped).toMatchObject({hp:140,power:1105,nominal:105,warped:false});
        }
        let expired:any;const empTimeline:any[]=[];
        if(mode==="emp"){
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
// Check the complete ordinary damage/repair cycles and deterministic repeats
// before evaluating their power/event projections.
test("ordinary paid generator health-scaled output changes before damage and paid repair health events",()=>{
    const r=scenario("positive");expect(scenario("positive")).toEqual(r);
    expect(r.events.filter(e=>e.kind==="health").map(e=>[e.hp,e.nominal,e.power,e.drain])).toEqual([
        [140,105,1105,0],[160,120,1120,0],[180,135,1135,0],[200,150,1150,0]
    ]);
    expect(r.events.map(e=>e.kind)).toEqual(["fire","power","health","damage","power","health","power","health","power","health"]);
},60_000);

test("ordinary paid negative-power building damage and paid repair preserve its authored drain",()=>{
    const r=scenario("negative");expect(scenario("negative")).toEqual(r);
    expect(r.initial).toMatchObject({power:1000,drain:60,nominal:null});
    expect(r.events.filter(e=>e.kind==="health").map(e=>[e.hp,e.power,e.drain])).toEqual([[140,1000,60],[160,1000,60],[180,1000,60],[200,1000,60]]);
    expect(r.events.map(e=>e.kind)).toEqual(["fire","health","damage","health","health","health"]);
},60_000);

test("ordinary lethal enemy hit removes the paid plant from the positive ledger",()=>{
    const r=scenario("lethal");expect(scenario("lethal")).toEqual(r);
    expect(r.initial).toMatchObject({power:1150,drain:0,nominal:150});expect(r.final).toMatchObject({power:1000,drain:0,nominal:null,dead:true,spawned:false});
    expect(r.events.map(e=>e.kind)).toEqual(["fire","health","damage","destroy","power"]);
},60_000);

test("ordinary EMP damage restores the current damaged nominal output when the authored EMP ends",()=>{
    const r=scenario("emp");expect(scenario("emp")).toEqual(r);
    // Preserve existing EMP suppression on the next turn; correct the
    // cached nominal amount at damage and restore that amount at expiry.
    expect(r.damaged).toMatchObject({hp:140,power:1150,emp:true,nominal:105});
    expect(r.empTimeline?.filter(e=>e.emp).every(e=>e.power===1000&&e.nominal===105)).toBe(true);
    expect(r.expired).toMatchObject({hp:140,power:1105,emp:false,nominal:105});
    expect(r.final).toMatchObject({hp:200,power:1150,emp:false,nominal:150,bank:770});
},60_000);


test("one HP hit and paid repair with unchanged rounded generator output emit no duplicate power notification",()=>{
    const r=scenario("rounding");expect(scenario("rounding")).toEqual(r);
    expect(r.events.filter(e=>e.kind==="health").map(e=>[e.hp,e.nominal,e.power])).toEqual([[199,150,1150],[200,150,1150]]);
    expect(r.events.filter(e=>e.kind==="power")).toEqual([]);
},60_000);

test("ordinary enemy engineer captures a damaged paid generator at its current health-scaled contribution",()=>{
    const r=scenario("capture");expect(scenario("capture")).toEqual(r);
    expect(r.damaged).toMatchObject({hp:80,power:1060,nominal:60});
    expect(r.events.filter(e=>e.kind==="power").map(e=>e.power)).toEqual([1060,1000]);
    expect(r.amberPowerEvents?.map(e=>e.power)).toEqual([1060]);
},60_000);

test("normal temporal warp and release preserve existing warp-event behavior and the corrected damaged nominal",()=>{
    const r=scenario("warp");expect(scenario("warp")).toEqual(r);
    expect(r.warped).toMatchObject({hp:140,power:1105,nominal:105,warped:true});
    expect(r.unwarped).toMatchObject({hp:140,power:1105,nominal:105,warped:false});
    expect(r.events.filter(e=>e.kind==="power").map(e=>e.power)).toEqual([1105,1120,1135,1150]);
},60_000);
