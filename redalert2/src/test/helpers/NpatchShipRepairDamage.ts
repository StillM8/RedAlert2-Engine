import {IniFile} from "@/data/IniFile";
import {MapFile} from "@/data/MapFile";
import {TerrainType} from "@/engine/type/TerrainType";
import {GameFactory} from "@/game/GameFactory";
import {GameModes} from "@/game/ini/GameModes";
import {EventType} from "@/game/event/EventType";
import {ActionFactory} from "@/game/action/ActionFactory";
import {ActionFactoryReg} from "@/game/action/ActionFactoryReg";
import {ActionQueue} from "@/game/action/ActionQueue";
import {ActionsApi} from "@/game/api/ActionsApi";
import {SoloPlayTurnManager} from "@/network/gamestate/SoloPlayTurnManager";
import {BoxedVar} from "@/util/BoxedVar";
import {OrderType} from "@/game/order/OrderType";
import {DockableTrait} from "@/game/gameobject/trait/DockableTrait";
import {AttackOrder} from "@/game/order/AttackOrder";
import {rules,art,solidOverlayPack} from "./AuthoredRelayContent";
import type {ShipRepairDamageCase} from "./NpatchShipRepairDamageCases";
export {shipRepairDamageCases} from "./NpatchShipRepairDamageCases";

export function shipRepairDamageBattle(c:ShipRepairDamageCase){
    const defs=rules.clone().mergeWith(new IniFile(`[General]
RepairStep=10
RepairPercent=20%
URepairRate=0.02
[BuildingTypes]
1=YARD
[YARD]
Strength=400
Armor=wood
Owner=Indigo,Ochre
Sight=12
UnitRepair=${c.noRepair?"no":"yes"}
NumberOfDocks=1
Naval=yes
[VehicleTypes]
1=SHIP
2=PRESSURE
[SHIP]
Strength=100
Cost=200
Owner=Indigo,Ochre
Speed=8
ROT=12
Sight=10
Armor=steel
Organic=no
Naval=yes
MovementZone=Water
SpeedType=Float
Locomotor={2BEA74E1-7CCA-11d3-BE14-00104B62A16C}
Dock=YARD
CanPassiveAquire=no
CanRetaliate=no
[VAN]
Strength=100
Cost=200
Owner=Indigo,Ochre
Speed=6
ROT=15
Sight=16
Armor=steel
Primary=PREPWORK
NavalTargeting=5
CanPassiveAquire=no
CanRetaliate=no
[PRESSURE]
Strength=100
Cost=200
Owner=Indigo,Ochre
Speed=6
ROT=15
Sight=16
Armor=steel
Primary=PRESSWORK
Locomotor={4A582741-9839-11d1-B709-00A024DDAFD1}
NavalTargeting=5
CanPassiveAquire=no
CanRetaliate=no
[PREPWORK]
Damage=50
ROF=90
Range=12
Speed=100
Projectile=FLASH
Warhead=PREPWH
[PRESSWORK]
Damage=20
ROF=90
Range=12
Speed=100
Projectile=FLASH
Warhead=PRESSWH
[FLASH]
Inviso=yes
AG=yes
[Warheads]
1=PREPWH
2=PRESSWH
[PREPWH]
Verses=100%,100%,100%,100%,100%,100%,100%,100%,100%,100%,100%
AffectsOwner=no
AffectsAllies=no
PreventScatter=yes
[PRESSWH]
Verses=100%,100%,100%,100%,100%,100%,100%,${c.mode==="excluded"?"0%":"100%"},100%,100%,100%
CellSpread=${c.mode==="direct"||c.mode==="none"?0:1.5}
PercentAtMax=100%
AffectsOwner=no
AffectsAllies=no
PreventScatter=yes
[Clear]
Float=0%
Track=100%
[Water]
Float=100%
Track=0%`));
    const map=new MapFile().fromString(`[Basic]
Name=Authored repair vulnerability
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
0=Blue,DEPOT,256,18,18,0,None,0,0,1,Guard,0,0,0,0,0
1=Amber,DEPOT,256,30,26,0,None,0,0,1,Guard,0,0,0,0,0
2=Blue,YARD,256,24,22,0,None,0,0,1,Guard,0,0,0,0,0
[Units]
0=Blue,SHIP,256,19,22,64,Guard,None,0,-1,0,0,0,-1,None,None,None,0
1=Amber,VAN,256,21,20,64,Guard,None,0,-1,0,0,0,-1,None,None,None,0
2=Amber,PRESSURE,256,25,20,64,Guard,None,0,-1,0,0,0,-1,None,None,None,0`);
    for(const t of map.tiles)if(t&&t.rx>=18&&t.rx<=27&&t.ry>=21&&t.ry<=25)t.tileNum=1;
    const terrain={getTileImage:(n:number)=>({terrainType:n===1?TerrainType.Water:TerrainType.Clear,rampType:0,height:0}),isCliffTile:()=>false,isHighBridgeBoundaryTile:()=>false};
    const modes=new GameModes(new IniFile("[Battle]\n0=Battle,Naval vulnerability,fixture.ini,standard,yes"),()=>defs);
    const humans=["Blue","Amber"].map((name,i)=>({name,countryId:i,colorId:i,startPos:i,teamId:i}));
    const game=GameFactory.create(map as any,terrain,defs,art.clone().mergeWith(new IniFile("[SHIP]\nVoxel=yes\n[PRESSURE]\nVoxel=yes\n[YARD]\nFoundation=1x1\nDockingOffset0=-256,0,0")),
        new IniFile(),new IniFile(),[],71,1,
        {gameSpeed:5,gameMode:0,credits:1000,unitCount:0,maxSlots:2,shortGame:false,multiEngineer:true,cratesAppear:false,superWeapons:false,humanPlayers:humans,aiPlayers:[]} as any,
        modes,true,{},undefined,new BoxedVar(false),new BoxedVar(-1),undefined,"legacy",c.stock?"none":"extended-169","none");
    const blue=game.getPlayerByName("Blue"),amber=game.getPlayerByName("Amber");game.init(blue);game.start();
    const ship=blue.getOwnedObjects().find(x=>x.name==="SHIP")!,yard=blue.getOwnedObjects().find(x=>x.name==="YARD")!,
        prep=amber.getOwnedObjects().find(x=>x.name==="VAN")!,pressure=amber.getOwnedObjects().find(x=>x.name==="PRESSURE")!;
    const factory=new ActionFactory(),queue=new ActionQueue();new ActionFactoryReg().register(factory,game,blue.name);
    const turns=new SoloPlayTurnManager(game,blue,queue,undefined,{recordActions(){}});turns.init();
    const af=new ActionFactory(),aq=new ActionQueue();new ActionFactoryReg().register(af,game,amber.name);
    const remote=new SoloPlayTurnManager(game,amber,aq,undefined,{recordActions(){}});remote.init();
    const actions=new ActionsApi(game as any,factory,queue,blue),enemy=new ActionsApi(game as any,af,aq,amber);
    const dockable=ship.traits.get(DockableTrait),berth=yard.dockTrait.getDockTile(0),serviceClock=yard.unitRepairTrait as any;
    const events:any[]=[],trace:any[]=[],phases:any[]=[],commands:any[]=[];
    const state=()=>({tick:game.currentTick,hash:game.getHash(),prng:game.prng.getHash(),
        hp:ship.healthTrait.getHitPoints(),yardHp:yard.healthTrait.getHitPoints(),credits:blue.credits,enemyCredits:amber.credits,
        owner:ship.owner.name,zone:ship.zone,spawned:ship.isSpawned,cell:[ship.tile.rx,ship.tile.ry],berth:[berth.rx,berth.ry],
        dock:dockable.dock?.id??null,reserved:dockable.reservedDock?.id??null,docked:yard.dockTrait.isDocked(ship),
        occupied:yard.dockTrait.occupiesDockTile(ship),available:yard.dockTrait.getAvailableDockCount(),
        protected:ship.invulnerableTrait.isActive(),repairStatus:serviceClock?.status??null,cooldown:serviceClock?.cooldownTicks??null,
        tasks:ship.unitOrderTrait.getTasks().map((t:any)=>t.constructor.name)});
    const eventState=()=>{const s=state();return {hp:s.hp,yardHp:s.yardHp,credits:s.credits,docked:s.docked,occupied:s.occupied,repairStatus:s.repairStatus,protected:s.protected};};
    game.events.subscribe(EventType.UnitRepairStart,(e:any)=>{if(e.target===ship)events.push({kind:"repair-start",tick:game.currentTick,...eventState()});});
    game.events.subscribe(EventType.UnitRepairFinish,(e:any)=>{if(e.target===ship)events.push({kind:"repair-finish",tick:game.currentTick,from:e.from.id,...eventState()});});
    game.events.subscribe(EventType.WeaponFire,(e:any)=>{if(e.gameObject===prep||e.gameObject===pressure)
        events.push({kind:"fire",tick:game.currentTick,source:e.gameObject.id,target:e.gameObject.attackTrait.captureState().currentTargetId,
            weapon:e.weapon.rules.name,...eventState()});});
    game.events.subscribe(EventType.WarheadDetonate,(e:any)=>{if(e.sourceObject===prep||e.sourceObject===pressure)
        events.push({kind:"impact",tick:game.currentTick,source:e.sourceObject.id,warhead:e.target.rules.name,cell:[e.centerTile.rx,e.centerTile.ry],zone:e.zone,...eventState()});});
    const read=()=>({...state(),events:events.slice()});
    const step=(actor=turns)=>{actor.doGameTurn(game.currentTick*actor.getTurnMillis());trace.push(read());};
    const until=(p:()=>boolean,msg:string,actor=turns,max=500)=>{for(let i=0;i<max&&!p();i++)step(actor);if(!p())throw Error(msg+" "+JSON.stringify(read()));};
    const sample=(name:string)=>phases.push({name,...read()});
    const attack=(source:any,target:any)=>{
        const order=new AttackOrder(game).set(source,game.createTarget(target,target.tile));
        commands.push({kind:"attack",tick:game.currentTick,source:source.id,target:target.id,legal:order.isValid()&&order.isAllowed()});
        enemy.orderUnits([source.id],OrderType.Attack,target.id);
        until(()=>events.some(e=>e.kind==="impact"&&e.source===source.id),"Actual impact absent",remote);
        enemy.orderUnits([source.id],OrderType.Stop);step(remote);
    };
    try{
        for(let i=0;i<8;i++)step();sample("undamaged");
        attack(prep,ship);sample("initial-damage");
        commands.push({kind:"dock",tick:game.currentTick,target:yard.id});
        actions.orderUnits([ship.id],OrderType.Dock,yard.id);
        until(()=>yard.dockTrait.isDocked(ship),"Actual ship did not dock");
        if(!c.noRepair)until(()=>events.some(e=>e.kind==="repair-start"),"Actual paid repair did not start");
        sample("docked-before-pressure");
        if(c.mode!=="none"){
            if(c.samePulse){for(let i=0;i<(c.mode==="direct"?10:11);i++)step();sample("same-pulse-command");}
            attack(pressure,c.mode==="direct"?ship:yard);sample("after-pressure");
        }
        if(!c.noRepair){
            until(()=>events.some(e=>e.kind==="repair-finish"),"Actual paid repair did not finish");sample("repair-finish");
            for(let i=0;i<25;i++)step();
        }else for(let i=0;i<30;i++)step();
        sample("end");
        return {case:c.name,ids:{ship:ship.id,yard:yard.id,prep:prep.id,pressure:pressure.id},
            meta:{organic:ship.rules.organic,naval:ship.rules.naval,value:ship.purchaseValue,repair:yard.rules.unitRepair,
                sourceOwner:pressure.owner.name,sourceZone:pressure.zone,shipArmor:ship.rules.armor,yardArmor:yard.rules.armor,
                damage:pressure.primaryWeapon.rules.damage,spread:pressure.primaryWeapon.warhead.rules.cellSpread,
                shipVerses:pressure.primaryWeapon.warhead.rules.verses.get(ship.rules.armor),
                yardVerses:pressure.primaryWeapon.warhead.rules.verses.get(yard.rules.armor),
                projectile:{inviso:pressure.primaryWeapon.projectileRules.inviso,ag:pressure.primaryWeapon.projectileRules.isAntiGround}},
            phases,trace,events,commands};
    }finally{remote.dispose();turns.dispose();game.dispose();}
}
