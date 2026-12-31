import { expect, test } from "bun:test";
import { IniFile } from "@/data/IniFile";
import { MapFile } from "@/data/MapFile";
import { EngineType } from "@/engine/EngineType";
import { GAME_PROFILES } from "@/engine/GameProfile";
import { ObjectType } from "@/engine/type/ObjectType";
import { PointerType } from "@/engine/type/PointerType";
import { TerrainType } from "@/engine/type/TerrainType";
import { GameFactory } from "@/game/GameFactory";
import { GameModes } from "@/game/ini/GameModes";
import { GameModeType } from "@/game/ini/GameModeType";
import type { TechnoRules } from "@/game/rules/TechnoRules";
import { ActionType } from "@/game/action/ActionType";
import { ActionFactory } from "@/game/action/ActionFactory";
import { ActionFactoryReg } from "@/game/action/ActionFactoryReg";
import { ActionQueue } from "@/game/action/ActionQueue";
import { UpdateType } from "@/game/action/UpdateQueueAction";
import { ActionsApi } from "@/game/api/ActionsApi";
import { AttackOrder } from "@/game/order/AttackOrder";
import { CaptureOrder } from "@/game/order/CaptureOrder";
import { DockOrder } from "@/game/order/DockOrder";
import { OrderType } from "@/game/order/OrderType";
import { EventType } from "@/game/event/EventType";
import { BuildStatus } from "@/game/gameobject/BuildStatus";
import { DockableTrait } from "@/game/gameobject/trait/DockableTrait";
import { ZoneType } from "@/game/gameobject/unit/ZoneType";
import { VeteranLevel } from "@/game/gameobject/unit/VeteranLevel";
import { LocomotorType } from "@/game/type/LocomotorType";
import { SpeedType } from "@/game/type/SpeedType";
import { MovementZone } from "@/game/type/MovementZone";
import { LandType } from "@/game/type/LandType";
import { QueueType } from "@/game/player/production/ProductionQueue";
import { SoloPlayTurnManager } from "@/network/gamestate/SoloPlayTurnManager";
import { ReplayTurnManager } from "@/network/gamestate/ReplayTurnManager";
import { ReplayRecorder } from "@/network/gamestate/ReplayRecorder";
import { Replay } from "@/network/gamestate/Replay";
import { BoxedVar } from "@/util/BoxedVar";
import { EventDispatcher } from "@/util/event";
import { SellMode } from "@/gui/screen/game/worldInteraction/SellMode";
import { CombatantSidebarModel } from "@/gui/screen/game/component/hud/viewmodel/CombatantSidebarModel";
import { resolveSidebarItemTooltipText } from "@/gui/screen/game/TooltipTextResolver";
import { rules, art, solidOverlayPack } from "@/test/helpers/AuthoredRelayContent";
import { findOwnedTargetOrderTick, readOwnedWeaponDamageEvidence } from "@/test/helpers/OwnedWeaponDamageEvidence";
import type { YrAreaArmorProfile } from "@/game/rules/YrOrdinaryAreaArmorPolicy";
import { YR_ORDINARY_AREA_ARMOR_POLICY } from "@/game/rules/YrOrdinaryAreaArmorPolicy";
import type { MultiEngineerPolicy } from "@/game/rules/MultiEngineerPolicy";
import type { NpatchEdition } from "@/extensions/npatch/Edition";
import type { PhobosEdition } from "@/extensions/phobos/MissionVariables";

// Test-first: do not import the proposed policy. All content is authored,
// with existing real factory/capture/4x3 repair-dock fixtures as geometry
// references, but this composed scenario is unqualified until actually run.
const mountedYr:YrAreaArmorProfile=Object.freeze({id:"yr",engine:EngineType.YurisRevenge,activeEngine:EngineType.YurisRevenge});
const raw=800, starting=2000;
interface Case {
    label:string; expected:number; initialQuote:number; liveQuote:number;
    capture?:boolean; ownAtStart?:boolean; noFactoryPlant?:boolean; bonus?:number;
    otherCategory?:boolean; multiple?:boolean; multiplier?:number; countryCost?:number;
    soylent?:number; buildingSale?:boolean; implicitHostSale?:boolean;
    profile?:YrAreaArmorProfile|null; engineer?:MultiEngineerPolicy; npatch?:NpatchEdition; phobos?:PhobosEdition;
    selected?:boolean;
}
const selected:Case={label:"selected mounted stock YR ordinary paid Track vehicle after capture",expected:300,initialQuote:800,liveQuote:600,capture:true};
function createBattle(c:Case) {
    const cfg=rules.clone().mergeWith(new IniFile(`[General]
BuildSpeed=0.01
MaximumQueuedObjects=5
RefundPercent=50%
RepairStep=1
RepairPercent=25%
URepairRate=3
[Indigo]
CostUnitsMult=${c.countryCost??1}
[Ochre]
CostUnitsMult=1
[DEPOT]
Power=100
Sight=12
[BuildingTypes]
1=GARAGE
2=SHOP
3=WORKSHOP
[GARAGE]
Cost=750
Strength=400
Armor=wood
Owner=Indigo,Ochre
Sight=10
UnitRepair=yes
UnitSell=yes
NumberOfDocks=1
Powered=yes
Power=-10
[SHOP]
Factory=UnitType
Strength=300
Cost=100
Owner=Indigo,Ochre
Sight=10
[WORKSHOP]
Strength=120
Cost=100
Owner=Indigo,Ochre
Capturable=yes
FactoryPlant=${c.noFactoryPlant?"no":"yes"}
UnitsCostBonus=${c.bonus??0.75}
InfantryCostBonus=${c.otherCategory?0.75:1}
[VehicleTypes]
1=MAINTVAN
[MAINTVAN]
UiName=MAINTVAN
Strength=100
Cost=${raw}
TechLevel=1
Prerequisite=SHOP
Owner=Indigo,Ochre
Speed=8
ROT=12
Sight=10
Armor=steel
Organic=no
Crewed=no
Naval=no
Underwater=no
MovementZone=Normal
SpeedType=Track
Locomotor={4A582741-9839-11d1-B709-00A024DDAFD1}
Dock=GARAGE
CanPassiveAquire=no
CanRetaliate=no
${c.multiplier===undefined?"":"FactoryPlant.Multiplier="+c.multiplier}
${c.soylent===undefined?"":"Soylent="+c.soylent}
[VAN]
Strength=100
Speed=6
ROT=15
Sight=16
Armor=steel
Primary=PREPWORK
MovementZone=Normal
SpeedType=Track
CanPassiveAquire=no
CanRetaliate=no
[PREPWORK]
Damage=50
ROF=600
Range=12
Speed=100
Projectile=FLASH
Warhead=PREPWH
[FLASH]
Inviso=yes
AG=yes
[Warheads]
1=PREPWH
[PREPWH]
Verses=100%,100%,100%,100%,100%,100%,100%,100%,100%,100%
CellSpread=0
AffectsOwner=no
AffectsAllies=no
PreventScatter=yes
[Clear]
Track=100%`));
    const ar=art.clone().mergeWith(new IniFile("[MAINTVAN]\nVoxel=yes\n[SHOP]\nFoundation=1x1\n[GARAGE]\nFoundation=4x3\nDockingOffset0=-768,0,0\n[WORKSHOP]\nFoundation=1x1"));
    const base=[
        "Blue,DEPOT,256,18,18,0,None,0,0,1,Guard,0,0,0,0,0",
        "Amber,DEPOT,256,30,26,0,None,0,0,1,Guard,0,0,0,0,0",
        "Blue,GARAGE,256,24,22,0,None,0,0,1,Guard,0,0,0,0,0",
        "Blue,SHOP,256,23,18,0,None,0,0,1,Guard,0,0,0,0,0",
        `${c.ownAtStart?"Blue":"Amber"},WORKSHOP,256,26,18,0,None,0,0,1,Guard,0,0,0,0,0`];
    if(c.multiple)base.push("Amber,WORKSHOP,256,28,19,0,None,0,0,1,Guard,0,0,0,0,0");
    const map=new MapFile().fromString(`[Basic]
Name=Authored current-owner depot resale witness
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
${base.map((s,i)=>i+"="+s).join("\n")}
[Units]
0=Amber,VAN,256,21,20,64,Guard,None,0,-1,0,0,0,-1,None,None,None,0
[Infantry]
0=Blue,MECHANIC,256,25,19,1,Guard,0,None,0,0,0,0
${c.multiple?"1=Blue,MECHANIC,256,27,20,1,Guard,0,None,0,0,0,0":""}`);
    const terrain={getTileImage:()=>({terrainType:TerrainType.Clear,rampType:0,height:0}),isCliffTile:()=>false,isHighBridgeBoundaryTile:()=>false};
    const modes=new GameModes(new IniFile("[Battle]\n1=Battle,Resale,fixture.ini,standard,yes"),()=>cfg);
    expect(modes.getById(1).type).toBe(GameModeType.Battle);
    const opts={gameSpeed:5,gameMode:1,credits:starting,unitCount:0,maxSlots:2,shortGame:false,multiEngineer:false,
        cratesAppear:false,superWeapons:false,humanPlayers:["Blue","Amber"].map((name,i)=>({name,countryId:i,colorId:i,startPos:i,teamId:i})),aiPlayers:[]};
    const game=GameFactory.create(map as any,terrain,cfg,ar,new IniFile(),new IniFile(),[],71,1,opts as any,modes,true,{},undefined,new BoxedVar(false),new BoxedVar(-1),undefined,
        c.engineer??"legacy",c.npatch??"none",c.phobos??"none",undefined,c.profile===null?undefined:c.profile??mountedYr);
    const blue=game.getPlayerByName("Blue"),amber=game.getPlayerByName("Amber");game.init(blue);game.start();
    const own=(name:string)=>blue.getOwnedObjects().find(o=>o.name===name) as any;
    const garage=own("GARAGE"),shop=own("SHOP"),prep=amber.getOwnedObjects().find(o=>o.name==="VAN") as any;
    const plants=[...blue.buildings,...amber.buildings].filter(o=>o.name==="WORKSHOP") as any[];
    const mechanics=blue.getOwnedObjects().filter(o=>o.name==="MECHANIC") as any[];
    const item=game.rules.getObject("MAINTVAN",ObjectType.Vehicle) as TechnoRules,sidebar=new CombatantSidebarModel(blue,game),otherSidebar=new CombatantSidebarModel(amber,game);
    const quote=()=>sidebar.computePurchaseCost(item),enemyQuote=()=>otherSidebar.computePurchaseCost(item);
    const tooltip=()=>resolveSidebarItemTooltipText({target:{rules:item}},sidebar,{get:(name:string)=>name});
    const view=()=>{const tank=own("MAINTVAN"),link=tank?.traits.find(DockableTrait);
        return {tick:game.currentTick,hash:game.getHash(),rng:game.prng.getHash(),credits:blue.credits,enemyCredits:amber.credits,
            quote:quote(),enemyQuote:enemyQuote(),plants:plants.map(p=>[p.id,p.owner.name,p.isSpawned]),
            target:tank?{id:tank.id,hp:tank.healthTrait.getHitPoints(),value:tank.purchaseValue,cell:[tank.tile.rx,tank.tile.ry],
                dock:link?.dock?.id??null,reserved:link?.reservedDock?.id??null,docked:garage.dockTrait.isDocked(tank),
                occupied:garage.dockTrait.occupiesDockTile(tank),idle:tank.unitOrderTrait.isIdle()}:null,
            garage:garage.isSpawned,dockCount:garage.isSpawned?garage.dockTrait.getDockedUnits().length:0,clock:garage.isSpawned?(garage.unitRepairTrait as any).cooldownTicks:null};};
    return {game,opts,blue,amber,garage,shop,prep,plants,mechanics,own,item,quote,enemyQuote,tooltip,view};
}
function actual(c:Case){
    const b=createBattle(c),{game,blue,amber,garage,shop,prep,plants,mechanics,own,item,quote,enemyQuote,tooltip,view}=b;
    const replay=new Replay();replay.gameOpts=b.opts;replay.gameTimestamp=game.startTimestamp;replay.name="Authored current-owner depot resale";
    const recorder=new ReplayRecorder(game,replay),f=new ActionFactory(),q=new ActionQueue(),ef=new ActionFactory(),eq=new ActionQueue();
    new ActionFactoryReg().register(f,game,blue.name);new ActionFactoryReg().register(ef,game,amber.name);
    const local=new SoloPlayTurnManager(game,blue,q,undefined,recorder),remote=new SoloPlayTurnManager(game,amber,eq,undefined,recorder);
    local.init();remote.init();const api=new ActionsApi(game as any,f,q,blue),enemy=new ActionsApi(game as any,ef,eq,amber);
    const trace:any[]=[],births:any[]=[],captures:any[]=[],damage:any[]=[],fires:any[]=[],sales:any[]=[];
    const weapon=prep.primaryWeapon;
    game.events.subscribe(EventType.FactoryProduceUnit,(e:any)=>{if(e.target.owner===blue&&e.target.name==="MAINTVAN")births.push({tick:game.currentTick,id:e.target.id,paid:e.paid,value:e.target.purchaseValue,spawned:e.target.isSpawned});});
    game.events.subscribe(EventType.ObjectOwnerChange,(e:any)=>{if(plants.includes(e.target))captures.push({tick:game.currentTick,id:e.target.id,from:e.prevOwner.name,to:e.target.owner.name});});
    game.events.subscribe(EventType.WeaponFire,(e:any)=>{if(e.gameObject===prep&&e.weapon===weapon)fires.push({tick:game.currentTick,weapon:e.weapon.rules.name});});
    game.events.subscribe(EventType.InflictDamage,(e:any)=>{if(e.target===own("MAINTVAN")){const hit=readOwnedWeaponDamageEvidence(e,prep,e.target,weapon,weapon.rules.name);if(!hit)throw Error("Wrong actual vehicle damage provenance");damage.push({tick:game.currentTick,...hit});}});
    game.events.subscribe(EventType.ObjectSell,(e:any)=>{sales.push({tick:game.currentTick,id:e.target.id,name:e.target.name,credits:blue.credits,spawned:e.target.isSpawned,purchaseValue:e.target.purchaseValue});});
    const step=(manager=local)=>{manager.doGameTurn(game.currentTick*manager.getTurnMillis());trace.push(view());};
    const until=(p:()=>boolean,label:string,manager=local,max=1400)=>{for(let i=0;i<max&&!p();i++)step(manager);if(!p())throw Error(label+" "+JSON.stringify({state:view(),births,captures,damage,sales}));};
    function targetWire(minimumTick:number,actorId:number,targetId:number,order:OrderType,actor=blue){
        expect(findOwnedTargetOrderTick(replay.actionRecords,{playerId:game.getPlayerNumber(actor),minimumTick,actorId,targetId,
            selectionAction:ActionType.SelectUnits,orderAction:ActionType.OrderUnits,order})).toBeDefined();
    }
    function saleWire(id:number,minimumTick:number){
        const records=replay.actionRecords.filter(a=>a.playerId===game.getPlayerNumber(blue)&&a.tick>=minimumTick&&a.actionType===ActionType.SellObject);
        expect(records).toHaveLength(1);const bytes=records[0].data;
        expect(bytes.length).toBe(4);expect(new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength).getUint32(0,true)).toBe(id);
    }
    const frames=new EventDispatcher<null,number>();let pointer:PointerType|undefined;
    const ui=new SellMode(game,blue,{}, {setPointerType:(p:PointerType)=>{pointer=p;}},{onFrame:frames.asEvent()});
    ui.onExecute.subscribe((object:any)=>api.sellObject(object.id));ui.enter();
    try{
        expect(game.rules.yrOrdinaryAreaArmorPolicy).toBe(c.selected===false?"legacy":YR_ORDINARY_AREA_ARMOR_POLICY);
        expect(blue.isAi).toBe(false);expect(amber.isAi).toBe(false);expect(game.alliances.areAllied(blue,amber)).toBe(false);
        expect(own("MAINTVAN")).toBeUndefined();expect(blue.credits).toBe(starting);
        // Preplaced buildings naturally enter Ready, never assert it at tick 0.
        until(()=>[shop,garage,...plants].every(o=>o.buildStatus===BuildStatus.Ready)&&garage.poweredTrait?.isPoweredOn?.()===true,
            "Real ordinary factory, service bay and plant readiness/power missing");
        expect(garage.rules.unitRepair).toBe(true);expect(garage.rules.unitSell).toBe(true);expect(garage.rules.numberOfDocks).toBe(1);
        expect(blue.production!.isAvailableForProduction(item)).toBe(true);expect(item.cost).toBe(raw);
        const initial=quote(),enemyInitial=enemyQuote();expect(initial).toBe(c.initialQuote);expect(tooltip()).toBe("MAINTVAN\n$"+initial);
        const beforePurchase=blue.credits,paidAt=game.currentTick;api.queueForProduction(QueueType.Vehicles,ObjectType.Vehicle,"MAINTVAN",1);
        until(()=>!!own("MAINTVAN")&&!shop.factoryTrait.deliveringUnit&&own("MAINTVAN").unitOrderTrait.isIdle()&&own("MAINTVAN").moveTrait.isIdle(),"Actual ordinary paid vehicle delivery failed");
        const tank=own("MAINTVAN"),link=tank.traits.get(DockableTrait),paid=beforePurchase-blue.credits;
        expect(paid).toBe(initial);expect(tank.purchaseValue).toBe(paid);expect(tank.healthTrait.getHitPoints()).toBe(100);
        expect(tank.rules.cost).toBe(raw);expect(births).toHaveLength(1);expect(births[0]).toMatchObject({id:tank.id,paid:true,value:paid,spawned:true});
        expect(blue.production!.getQueue(QueueType.Vehicles).currentSize).toBe(0);
        const adds=replay.actionRecords.filter(a=>a.playerId===game.getPlayerNumber(blue)&&a.tick>=paidAt&&a.actionType===ActionType.UpdateQueue);
        expect(adds).toHaveLength(1);const wire=adds[0].data,bytes=new DataView(wire.buffer,wire.byteOffset,wire.byteLength);
        expect(wire.length).toBe(9);expect(bytes.getUint8(0)).toBe(QueueType.Vehicles);expect(bytes.getUint8(1)).toBe(UpdateType.Add);
        expect(bytes.getUint32(2,true)).toBe(item.index);expect(bytes.getUint8(6)).toBe(ObjectType.Vehicle);expect(bytes.getUint16(7,true)).toBe(1);
        expect(damage).toHaveLength(0);expect(fires).toHaveLength(0);
        if(c.capture){
            for(const [i,plant] of plants.entries()){
                const mechanic=mechanics[i];expect(plant.owner).toBe(amber);expect(mechanic?.isSpawned).toBe(true);
                const capture=new CaptureOrder(game).set(mechanic,game.createTarget(plant,plant.tile));expect(capture.isValid()&&capture.isAllowed()).toBe(true);
                const at=game.currentTick;api.orderUnits([mechanic.id],OrderType.Capture,plant.id);
                until(()=>plant.owner===blue&&!mechanic.isSpawned,"Ordinary engineer capture did not transfer actual plant");
                targetWire(at,mechanic.id,plant.id,OrderType.Capture);
                expect(captures.at(-1)).toMatchObject({id:plant.id,from:amber.name,to:blue.name});
                expect(plant.buildStatus).toBe(BuildStatus.Ready);
            }
            expect(captures).toHaveLength(plants.length);
            expect(enemyQuote()).toBe(raw);
        }else expect(captures).toHaveLength(0);
        expect(tank.purchaseValue).toBe(paid);expect(quote()).toBe(c.liveQuote);expect(tooltip()).toBe("MAINTVAN\n$"+c.liveQuote);
        expect(beforePurchase-blue.credits).toBe(paid);expect(tank.healthTrait.getHitPoints()).toBe(100);
        const attack=new AttackOrder(game).set(prep,game.createTarget(tank,tank.tile));expect(attack.isValid()&&attack.isAllowed()).toBe(true);
        const attackAt=game.currentTick;enemy.orderUnits([prep.id],OrderType.Attack,tank.id);
        until(()=>damage.length===1,"Actual attributed hostile preparation hit missing",remote);
        const stopAt=game.currentTick;enemy.orderUnits([prep.id],OrderType.Stop);step(remote);
        const stops=replay.actionRecords.filter(a=>a.tick>=stopAt&&a.playerId===game.getPlayerNumber(amber)&&a.actionType===ActionType.OrderUnits);
        expect(stops).toHaveLength(1);expect([...stops[0].data]).toEqual([OrderType.Stop,0]);
        const stopSelection=replay.actionRecords.find(a=>a.tick===stops[0].tick&&a.playerId===game.getPlayerNumber(amber)&&a.actionType===ActionType.SelectUnits);
        expect(stopSelection?.data.length).toBe(4);const stopActor=stopSelection!.data;
        expect(new DataView(stopActor.buffer,stopActor.byteOffset,stopActor.byteLength).getUint32(0,true)).toBe(prep.id);
        expect(fires).toHaveLength(1);expect(damage[0]).toMatchObject({hpBefore:100,hpAfter:50,hpLost:50});
        targetWire(attackAt,prep.id,tank.id,OrderType.Attack,amber);expect(tank.healthTrait.getHitPoints()).toBe(50);
        const framesHover=()=>{const hover={tile:tank.tile,gameObject:tank};ui.hover(hover,false);frames.dispatch(null,game.currentTick*100);return hover;};
        framesHover();expect(pointer).toBe(PointerType.NoSell);
        const dockOrder=new DockOrder(game).set(tank,game.createTarget(garage,garage.tile));expect(dockOrder.isValid()&&dockOrder.isAllowed()).toBe(true);
        const dockAt=game.currentTick;api.orderUnits([tank.id],OrderType.Dock,garage.id);
        until(()=>garage.dockTrait.isDocked(tank)&&garage.dockTrait.occupiesDockTile(tank)&&tank.unitOrderTrait.isIdle()&&tank.moveTrait.isIdle(),
            "Actual normal settled owned physical depot occupancy missing");
        targetWire(dockAt,tank.id,garage.id,OrderType.Dock);
        expect(tank.isSpawned).toBe(true);expect(tank.isDisposed).toBe(false);expect(tank.owner).toBe(blue);
        expect(tank.zone).toBe(ZoneType.Ground);expect(tank.tile.landType).toBe(LandType.Clear);
        expect(tank.rules.locomotor).toBe(LocomotorType.Vehicle);expect(tank.rules.speedType).toBe(SpeedType.Track);
        expect(tank.rules.movementZone).toBe(MovementZone.Normal);expect(tank.veteranLevel).toBe(VeteranLevel.None);
        expect(tank.tile).toBe(garage.dockTrait.getDockTile(0));expect(link.dock).toBe(garage);expect(link.reservedDock).toBeUndefined();
        expect(garage.dockTrait.hasReservedDockAt(0)).toBe(false);expect(garage.dockTrait.getDockedUnits()).toEqual([tank]);
        expect(garage.poweredTrait.isPoweredOn()).toBe(true);expect(game.map.getGroundObjectsOnTile(tank.tile)).toContain(tank);
        expect(tank.healthTrait.getHitPoints()).toBeLessThan(100);
        // Permit the unchanged first dock repair pulse (if it happens on the
        // arrival tick), then require a real long-running cooldown. No
        // coincident repair/payout may obscure the exact sale credit delta.
        until(()=>(garage.unitRepairTrait as any).cooldownTicks>10,"Real repair clock never started");
        // Real all-layer occupation: only the exact actor, and the exact
        // host if its footprint occupies that physical berth. Observe
        // separately; do not claim native building-cell sale admission.
        const occupants=game.map.getObjectsOnTile(tank.tile);
        expect(occupants.filter(o=>o===tank)).toEqual([tank]);
        expect(occupants.length).toBeLessThanOrEqual(2);expect(occupants.every(o=>o===tank||o===garage)).toBe(true);
        const ordinaryAdmission={berth:[tank.tile.rx,tank.tile.ry],host:garage.id,actor:tank.id,
            occupants:occupants.map(o=>({id:o.id,name:o.name})).sort((a,b)=>a.id-b.id),
            hostOccupiesBerth:occupants.includes(garage),moveDisabled:tank.moveTrait.isDisabled(),
            chronoLocked:tank.moveTrait.isChronoAftereffectLocked(),attackDisabled:tank.attackTrait?tank.attackTrait.isDisabled():null,
            mindControlled:!!tank.mindControllableTrait?.isActive?.(),controlsOthers:!!tank.mindControllerTrait?.isActive?.(),
            magnetized:!!tank.magnetizedTrait?.isActive?.(),berserk:!!tank.berserkTrait?.isActive?.(),
            driverKilled:!!tank.aresDriverTrait?.isDriverKilled?.(),hijacker:!!tank.aresVehicleHijackerTrait?.hasHijacker?.(),
            chargedBomb:!!tank.tntChargeTrait?.hasCharge?.(),enslaves:!!tank.rules.enslaves,
            warped:!!tank.warpedOutTrait?.isActive?.(),invulnerable:!!tank.invulnerableTrait?.isActive?.(),emp:!!tank.empTrait?.isUnderEMP?.(),
            infested:!!tank.parasiteableTrait?.isInfested?.(),paralyzed:!!tank.parasiteableTrait?.isParalyzed?.(),
            temporalTarget:!!tank.temporalTrait?.getTarget?.(),weaponsDisabled:!!tank.aresWarheadEffectTrait?.areWeaponsDisabled?.(),
            sonar:!!tank.aresWarheadEffectTrait?.isRevealedBySonar?.(),specialPower:!!(tank.aresPoweredByTrait||tank.robotControlTrait),
            ownedCanonical:blue.getOwnedObjects(true).includes(tank)&&blue.getOwnedObjects(true).includes(garage),
            hostIdle:garage.unitOrderTrait.isIdle(),providerIdle:plants.every(plant=>plant.unitOrderTrait.isIdle())};
        expect(ordinaryAdmission).toMatchObject({moveDisabled:false,chronoLocked:false,mindControlled:false,controlsOthers:false,
            magnetized:false,berserk:false,driverKilled:false,hijacker:false,chargedBomb:false,enslaves:false,
            warped:false,invulnerable:false,emp:false,infested:false,paralyzed:false,temporalTarget:false,
            weaponsDisabled:false,sonar:false,specialPower:false,ownedCanonical:true,hostIdle:true,providerIdle:true});
        expect([false,null]).toContain(ordinaryAdmission.attackDisabled);
        const before=view(),beforeSale=blue.credits,enemyBefore=amber.credits,saleAt=game.currentTick;
        expect(link.canSellAtDock(tank)).toBe(true);
        expect(game.sellTrait.computeRefundValue(tank)).toBe((c.soylent??0)>0?c.soylent:paid/2);
        const hover=framesHover();expect(pointer).toBe(PointerType.SellMini);
        let hostRefund:number|undefined;
        if(c.implicitHostSale){
            // Deliberately sell the BUILDING, not its occupant. The ordinary
            // DockTrait implicit nested sale must retain the historic quote,
            // while the building's own independently qualified refund remains.
            expect(game.sellTrait.computeRefundValue(garage)).toBe(375);
            api.sellObject(garage.id);
            until(()=>!game.world.hasObjectId(garage.id)&&!game.world.hasObjectId(tank.id),"Implicit occupied host sale control failed");
            saleWire(garage.id,saleAt);expect(garage.isSpawned).toBe(false);
            expect(sales).toHaveLength(2);expect(sales[1]).toMatchObject({id:garage.id,name:"GARAGE",spawned:false});
            hostRefund=sales[1].credits-sales[0].credits;expect(hostRefund).toBe(375);
        } else {
            ui.execute(hover,false);until(()=>!game.world.hasObjectId(tank.id),"Actual ordinary SellMode/SellObject sale failed",local,12);
            expect(sales).toHaveLength(1);saleWire(tank.id,saleAt);
            expect(garage.isSpawned).toBe(true);expect(garage.dockTrait.getDockedUnits()).toHaveLength(0);
            expect(garage.dockTrait.hasReservedDockAt(0)).toBe(false);
        }
        expect(sales[0]).toMatchObject({id:tank.id,name:"MAINTVAN",spawned:false,purchaseValue:paid});
        expect(tank.isDisposed).toBe(true);expect(tank.isSpawned).toBe(false);expect(amber.credits).toBe(enemyBefore);
        const refund=sales[0].credits-beforeSale,after=view();expect(blue.credits-beforeSale).toBe(refund+(hostRefund??0));
        expect(quote()).toBe(c.liveQuote);expect(tank.purchaseValue).toBe(paid);
        let buildingRefund:number|undefined;
        if(c.buildingSale){
            const plant=plants[0];expect(plant.owner).toBe(blue);expect(plant.buildStatus).toBe(BuildStatus.Ready);
            expect(game.sellTrait.computeRefundValue(plant)).toBe(50);
            const bank=blue.credits,at=game.currentTick;api.sellObject(plant.id);
            until(()=>!game.world.hasObjectId(plant.id),"Ordinary building sale control failed");
            buildingRefund=blue.credits-bank;saleWire(plant.id,at);expect(sales).toHaveLength(2);
            expect(sales[1]).toMatchObject({id:plant.id,name:"WORKSHOP",spawned:false});
            expect(quote()).toBe(raw);
        }
        expect(damage).toHaveLength(1);expect(fires).toHaveLength(1);
        replay.finish(game.currentTick);return {initial,enemyInitial,paid,before,after,refund,buildingRefund,hostRefund,ordinaryAdmission,births,captures,damage,fires,sales,trace,wireReplay:replay.serialize()};
    }finally{ui.cancel();ui.dispose();remote.dispose();local.dispose();game.dispose();}
}
function actualRecordOnlyViewer(c:Case,wire:string){
    const {game,blue,view}=createBattle(c),r=new Replay();r.unserialize(wire);
    const f=new ActionFactory();new ActionFactoryReg().register(f,game,blue.name);const viewer=new ReplayTurnManager(game,r,f),trace:any[]=[];
    viewer.init();try{
        for(let i=0;i<r.finishedTick;i++){expect(viewer.doGameTurn(game.currentTick*viewer.getTurnMillis())).toBe(true);trace.push(view());}
        viewer.doGameTurn(game.currentTick*viewer.getTurnMillis());expect(viewer.isFinished()).toBe(true);return trace;
    }finally{viewer.dispose();game.dispose();}
}
function qualified(c:Case){
    const a=actual(c);
    if(process.env.RA2_RESALE_BASELINE_TRACE==="yes") console.log("Actual resale observation",JSON.stringify({case:c,
        initial:a.initial,enemyInitial:a.enemyInitial,paid:a.paid,before:a.before,after:a.after,refund:a.refund,
        buildingRefund:a.buildingRefund,hostRefund:a.hostRefund,ordinaryAdmission:a.ordinaryAdmission,births:a.births,captures:a.captures,damage:a.damage,fires:a.fires,sales:a.sales}));
    // This assertion is last, AFTER admission, physical and recorded action
    // witnesses. Failure before here is setup failure, not a desired RED.
    expect(a.refund).toBe(c.expected);expect(a.after.credits-a.before.credits).toBe(c.expected+(a.hostRefund??0));
    expect(a.trace).toEqual(actualRecordOnlyViewer(c,a.wireReplay));
    return a;
}
test(selected.label,()=>{const a=qualified(selected);expect(a.trace).toEqual(actual(selected).trace);});
const held:Case[]=[
    {...selected,label:"enemy-only provider: no own bonus",capture:false,liveQuote:800,expected:400},
    {...selected,label:"captured structure without FactoryPlant tag",noFactoryPlant:true,liveQuote:800,expected:400},
    {...selected,label:"captured other-category provider, unchanged Units quote",otherCategory:true,bonus:1,liveQuote:800,expected:400},
    {...selected,label:"vehicle paid at current discount before same normal dock sale",capture:false,ownAtStart:true,initialQuote:600,expected:300,buildingSale:true},
    {...selected,label:"implicit occupied host sale and building payout stay historical",implicitHostSale:true,expected:400},
    {...selected,label:"explicit Soylent still determines sale value",soylent:225,expected:225},
    {...selected,label:"authored per-type multiplier stays held",multiplier:.5,liveQuote:700,expected:400},
    {...selected,label:"authored nonneutral country cost bias stays held",countryCost:.75,expected:400},
    {...selected,label:"two real captured providers stay held",multiple:true,liveQuote:450,expected:400},
    {...selected,label:"different authored discount stays held",bonus:.5,liveQuote:400,expected:400},
    {...selected,label:"unmarked legacy",selected:false,profile:null,expected:400},
    {...selected,label:"mounted RA2",selected:false,profile:{...GAME_PROFILES.ra2,activeEngine:EngineType.RedAlert2},expected:400},
    {...selected,label:"named YR",selected:false,profile:{...mountedYr,activeMod:"named"},expected:400},
    {...selected,label:"mounted Mental Omega profile (authored rules only)",selected:false,profile:{...GAME_PROFILES["mental-omega"],activeEngine:EngineType.YurisRevenge},expected:400},
    {...selected,label:"alternate engineer profile",selected:false,engineer:"ares-skirmish-choice",expected:400},
    {...selected,label:"selected NPatch edition",selected:false,npatch:"extended-169",expected:400},
    {...selected,label:"selected Phobos edition",selected:false,phobos:"0.4.0.2",expected:400},
];
for(const c of held)test(c.label,()=>{const r=qualified(c);if(c.buildingSale)expect(r.buildingRefund).toBe(50);});
