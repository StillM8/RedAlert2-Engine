import { expect, test } from "bun:test";
import { IniFile } from "@/data/IniFile";
import { MapFile } from "@/data/MapFile";
import { EngineType } from "@/engine/EngineType";
import { GAME_PROFILES } from "@/engine/GameProfile";
import { TerrainType } from "@/engine/type/TerrainType";
import { GameFactory } from "@/game/GameFactory";
import { GameModes } from "@/game/ini/GameModes";
import { GameModeType } from "@/game/ini/GameModeType";
import { ActionsApi } from "@/game/api/ActionsApi";
import { ActionFactory } from "@/game/action/ActionFactory";
import { ActionFactoryReg } from "@/game/action/ActionFactoryReg";
import { ActionQueue } from "@/game/action/ActionQueue";
import { ActionType } from "@/game/action/ActionType";
import { EventType } from "@/game/event/EventType";
import { AttackOrder } from "@/game/order/AttackOrder";
import { AttackMoveOrder } from "@/game/order/AttackMoveOrder";
import { OrderType } from "@/game/order/OrderType";
import { ArmorType } from "@/game/type/ArmorType";
import { LandType } from "@/game/type/LandType";
import { LandTargeting } from "@/game/type/LandTargeting";
import { SpeedType } from "@/game/type/SpeedType";
import { NavalTargeting } from "@/game/type/NavalTargeting";
import { LocomotorType } from "@/game/type/LocomotorType";
import { MovementZone } from "@/game/type/MovementZone";
import { ZoneType } from "@/game/gameobject/unit/ZoneType";
import { RangeHelper } from "@/game/gameobject/unit/RangeHelper";
import { LosHelper } from "@/game/gameobject/unit/LosHelper";
import { VeteranLevel } from "@/game/gameobject/unit/VeteranLevel";
import { WeaponType } from "@/game/WeaponType";
import { MoveTask } from "@/game/gameobject/task/move/MoveTask";
import { AttackTask } from "@/game/gameobject/task/AttackTask";
import { AttackMoveTargetTask } from "@/game/gameobject/task/move/AttackMoveTargetTask";
import { SoloPlayTurnManager } from "@/network/gamestate/SoloPlayTurnManager";
import { ReplayTurnManager } from "@/network/gamestate/ReplayTurnManager";
import { Replay } from "@/network/gamestate/Replay";
import { ReplayRecorder } from "@/network/gamestate/ReplayRecorder";
import { BoxedVar } from "@/util/BoxedVar";
import { YR_ORDINARY_AREA_ARMOR_POLICY, type YrAreaArmorProfile } from "@/game/rules/YrOrdinaryAreaArmorPolicy";
import type { MultiEngineerPolicy } from "@/game/rules/MultiEngineerPolicy";
import type { NpatchEdition } from "@/extensions/npatch/Edition";
import type { PhobosEdition } from "@/extensions/phobos/MissionVariables";
import { art, rules, solidOverlayPack } from "@/test/helpers/AuthoredRelayContent";
import { findOwnedTargetOrderTick, readOwnedWeaponDamageEvidence, type OwnedWeaponDamageEvidence } from "@/test/helpers/OwnedWeaponDamageEvidence";

// Source-comparison baseline ONLY. Conventional surface Ship/Float actors
// on actual Water, NavalTargeting=3; two positive, equipped ordinary slots.
// Native selector includes Organic OR Unnatural. Actual authored project
// witness, not a claim about a particular installed stock unit, native
// timing, or an unrestricted permission/weapon-fallback implementation.
const mountedYr:YrAreaArmorProfile=Object.freeze({id:"yr",engine:EngineType.YurisRevenge,activeEngine:EngineType.YurisRevenge});
const actorCell=[22,25],targetCell=[24,27],emptyCell=[25,25],hp=1000,starting=1000;
const slotNames=["primary","secondary"] as const;
const weaponNames=["M3PrimaryProbe","M3SecondaryProbe"] as const;
const whNames=["M3PrimaryWH","M3SecondaryWH"] as const;
const rawDamage=[11,23] as const;
const enemyWeapon="M3EnemyProbe",enemyWh="M3EnemyWH",enemyDamage=10;
type Slot=typeof slotNames[number];
type Route="ordinary"|"force"|"passive"|"retaliation"|"empty-water"|"target-attack-move";
interface Case {
    label:string; route?:Route; organic?:boolean; unnatural?:boolean; naturalSource?:boolean;
    expectedSlot:Slot|null; secondaryVerse?:number; secondaryNeverUse?:boolean; secondaryMask?:boolean; sourceTurretCount?:number;
    profile?:YrAreaArmorProfile|null; engineer?:MultiEngineerPolicy;
    npatch?:NpatchEdition; phobos?:PhobosEdition;
    expectedAreaPolicy?:"legacy"|typeof YR_ORDINARY_AREA_ARMOR_POLICY;
}
const desired:Case={label:"desired mode3 selects secondary on a live nonorganic Unnatural Water hull (ordinary Attack)",expectedSlot:"secondary"};
function setup(c:Case){
    const route=c.route??"ordinary",organic=c.organic??false,unnatural=c.unnatural??true;
    const cfg=rules.clone().mergeWith(new IniFile(`[Indigo]
Armor=1.0
Firepower=1.0
[Ochre]
Armor=1.0
Firepower=1.0
[DEPOT]
Strength=1000
Sight=6
[VehicleTypes]
1=SHIPACTOR
2=SHIPTARGET
[SHIPACTOR]
Strength=${hp}
Cost=1000
Owner=Indigo,Ochre
Armor=steel
Speed=6
ROT=100
Turret=yes${c.sourceTurretCount===undefined?"":"\nTurretCount="+c.sourceTurretCount}
Sight=18
Primary=${weaponNames[0]}
Secondary=${weaponNames[1]}
Naval=yes
Underwater=no
Cloakable=no
Organic=no
Natural=${c.naturalSource?"yes":"no"}
Unnatural=no
C4=no
NavalTargeting=3
LandTargeting=1
MovementZone=Water
SpeedType=Float
Locomotor={2BEA74E1-7CCA-11d3-BE14-00104B62A16C}
CanPassiveAquire=${route==="passive"?"yes":"no"}
CanRetaliate=${route==="retaliation"?"yes":"no"}
DefaultToGuardArea=no
LegalTarget=yes
Selectable=yes
IsSelectableCombatant=yes
ThreatPosed=20
[SHIPTARGET]
Strength=${hp}
Cost=1000
Owner=Indigo,Ochre
Armor=steel
Speed=6
ROT=100
Turret=yes
Sight=18
${route==="retaliation"?"Primary="+enemyWeapon:""}
Naval=yes
Underwater=no
Cloakable=no
Organic=${organic?"yes":"no"}
Natural=no
Unnatural=${unnatural?"yes":"no"}
NavalTargeting=5
LandTargeting=1
MovementZone=Water
SpeedType=Float
Locomotor={2BEA74E1-7CCA-11d3-BE14-00104B62A16C}
CanPassiveAquire=no
CanRetaliate=no
DefaultToGuardArea=no
LegalTarget=yes
Selectable=yes
IsSelectableCombatant=yes
ThreatPosed=20
Civilian=no
Insignificant=no
[${weaponNames[0]}]
Damage=${rawDamage[0]}
Range=12
ROF=600
Speed=100
Burst=1
Projectile=M3Instant
Warhead=${whNames[0]}
[${weaponNames[1]}]
Damage=${rawDamage[1]}
Range=12
ROF=600
Speed=100
Burst=1
Projectile=M3Instant
Warhead=${whNames[1]}
${c.secondaryNeverUse?"NeverUse=yes":""}
${c.secondaryMask?"CanTarget=Land":""}
[${enemyWeapon}]
Damage=${enemyDamage}
Range=12
ROF=600
Speed=100
Burst=1
Projectile=M3Instant
Warhead=${enemyWh}
[M3Instant]
Inviso=yes
AG=yes
AA=no
Arcing=no
Inaccurate=no
[Warheads]
1=${whNames[0]}
2=${whNames[1]}
3=${enemyWh}
[${whNames[0]}]
Verses=100%,100%,100%,100%,100%,100%,100%,100%,100%,100%,100%
CellSpread=0
PercentAtMax=1
AffectsOwner=no
AffectsAllies=no
PreventScatter=yes
Wall=no
[${whNames[1]}]
Verses=100%,100%,100%,100%,100%,100%,100%,${c.secondaryVerse??100}%,100%,100%,100%
CellSpread=0
PercentAtMax=1
AffectsOwner=no
AffectsAllies=no
PreventScatter=yes
Wall=no
[${enemyWh}]
Verses=100%,100%,100%,100%,100%,100%,100%,100%,100%,100%,100%
CellSpread=0
PercentAtMax=1
AffectsOwner=no
AffectsAllies=no
PreventScatter=yes
Wall=no
[Clear]
Track=100%
Wheel=100%
Foot=100%
Float=0%
[Water]
Track=0%
Wheel=0%
Foot=0%
Float=100%`));
    const gfx=art.clone().mergeWith(new IniFile("[SHIPACTOR]\nVoxel=yes\n[SHIPTARGET]\nVoxel=yes\n"));
    const map=new MapFile().fromString(`[Basic]
Name=Authored mode3 ordinary Unnatural Water hull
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
1=22030
[Structures]
0=Blue,DEPOT,256,19,19,0,None,0,0,1,Guard,0,0,0,0,0
1=Amber,DEPOT,256,30,22,0,None,0,0,1,Guard,0,0,0,0,0
[Units]
0=Blue,SHIPACTOR,256,${actorCell.join(",")},64,Guard,None,0,0,0,0,0,0
1=Amber,SHIPTARGET,256,${targetCell.join(",")},64,Guard,None,0,0,0,0,0,0
`);
    // Authored terrain before the actual game loads its map objects.
    // No runtime HP/owner/position, visibility, task or clock setters.
    for(const tile of map.tiles)if(tile&&tile.ry>=24)tile.tileNum=1;
    map.maxTileNum=1;
    const terrain={getTileImage:(n:number)=>({terrainType:n===1?TerrainType.Water:TerrainType.Clear,rampType:0,height:0}),
        isCliffTile:()=>false,isHighBridgeBoundaryTile:()=>false};
    const modes=new GameModes(new IniFile("[Battle]\n1=Battle,Authored,fixture.ini,standard,yes"),()=>cfg);
    expect(modes.getById(1).type).toBe(GameModeType.Battle);
    const opts={gameSpeed:5,gameMode:1,credits:starting,unitCount:0,maxSlots:2,shortGame:false,multiEngineer:false,
        cratesAppear:false,superWeapons:false,humanPlayers:[
            {name:"Blue",countryId:0,colorId:0,startPos:0,teamId:0},
            {name:"Amber",countryId:1,colorId:1,startPos:1,teamId:1},
        ],aiPlayers:[]};
    const profile=c.profile===null?undefined:c.profile??mountedYr;
    const game=GameFactory.create(map as any,terrain,cfg,gfx,new IniFile(),new IniFile(),[],71,1,opts as any,modes,true,{},
        undefined,new BoxedVar(false),new BoxedVar(-1),undefined,c.engineer??"legacy",c.npatch??"none",c.phobos??"none",undefined,profile);
    const blue=game.getPlayerByName("Blue"),amber=game.getPlayerByName("Amber");game.init(blue);game.start();
    const actor=blue.getOwnedObjects().find((o:any)=>o.name==="SHIPACTOR") as any;
    const target=amber.getOwnedObjects().find((o:any)=>o.name==="SHIPTARGET") as any;
    if(!actor||!target)throw Error("Missing actual authored Water actor or target");
    const snapshot=(o:any)=>({id:o.id,hp:o.healthTrait.getHitPoints(),owner:o.owner.name,
        alive:!o.isDestroyed&&!o.isDisposed,spawned:o.isSpawned,world:game.world.hasObjectId(o.id),
        tile:[o.tile.rx,o.tile.ry],actualLand:o.tile.landType,zone:o.zone,position:o.position.worldPosition.toArray()});
    const visible=()=>!game.mapShroudTrait.getPlayerShroud(blue).isShrouded(target.tile,target.tileElevation);
    const observe=()=>{const task=actor.unitOrderTrait.getCurrentTask(),retaliateTask=target.unitOrderTrait.getCurrentTask();
        return {tick:game.currentTick,hash:game.getHash(),rng:game.prng.getHash(),wallet:[blue.credits,amber.credits],
            actor:snapshot(actor),target:snapshot(target),visible:visible(),attackTask:task instanceof AttackTask,
            moveTask:task instanceof MoveTask,moving:actor.moveTrait.isMoving(),attackTarget:actor.attackTrait.currentTarget?.obj?.id??null,
            targetPassive:task instanceof AttackTask?(task.options.passive??null):null,
            enemyAttackTask:retaliateTask instanceof AttackTask};};
    return {game,opts,blue,amber,actor,target,snapshot,observe,visible};
}
type Setup=ReturnType<typeof setup>;
function observeActual(c:Case){
    const route=c.route??"ordinary",b=setup(c),{game,opts,blue,amber,actor,target,snapshot,observe,visible}=b;
    const replay=new Replay();replay.gameOpts=opts;replay.gameTimestamp=game.startTimestamp;replay.name="Authored mode3 ordinary Unnatural targeting";
    const recorder=new ReplayRecorder(game,replay),f=new ActionFactory(),q=new ActionQueue(),ef=new ActionFactory(),eq=new ActionQueue();
    new ActionFactoryReg().register(f,game,blue.name);new ActionFactoryReg().register(ef,game,amber.name);
    const local=new SoloPlayTurnManager(game,blue,q,undefined,recorder),remote=new SoloPlayTurnManager(game,amber,eq,undefined,recorder);
    local.init();remote.init();
    const api=new ActionsApi(game as any,f,q,blue),enemyApi=new ActionsApi(game as any,ef,eq,amber);
    const trace:ReturnType<typeof observe>[]=[];
    const weapons=[actor.primaryWeapon,actor.secondaryWeapon],enemy=target.primaryWeapon;
    const picked=(w:any)=>weapons.indexOf(w),fires:any[]=[],projectiles:any[]=[],impacts:any[]=[],
        hits:(OwnedWeaponDamageEvidence&{tick:number;slot:Slot;targetId:number})[]=[],enemyFires:any[]=[],wounds:any[]=[],timeline:any[]=[];
    game.events.subscribe(EventType.WeaponFire,(e:any)=>{
        if(e.gameObject===actor){
            const i=picked(e.weapon);if(i<0)throw Error("Unknown actual firing slot");
            const task=actor.unitOrderTrait.getCurrentTask();
            fires.push({tick:game.currentTick,slot:slotNames[i],weapon:e.weapon.rules.name,
                visible:visible(),actorCell:[actor.tile.rx,actor.tile.ry],targetCell:[target.tile.rx,target.tile.ry],
                actorWater:actor.zone===ZoneType.Water&&actor.tile.landType===LandType.Water,
                targetWater:target.zone===ZoneType.Water&&target.tile.landType===LandType.Water,
                task:task instanceof AttackTask,passive:task instanceof AttackTask?task.options.passive===true:null,
                targetAttackMove:task instanceof AttackMoveTargetTask,
                force:task instanceof AttackTask?task.options.force===true:null,
                targetId:actor.attackTrait.currentTarget?.obj?.id??null});
            timeline.push({kind:"ownFire",tick:game.currentTick,slot:slotNames[i]});
        }else if(e.gameObject===target){
            expect(route).toBe("retaliation");expect(e.weapon).toBe(enemy);
            enemyFires.push({tick:game.currentTick,targetId:target.attackTrait.currentTarget?.obj?.id??null});
            timeline.push({kind:"enemyFire",tick:game.currentTick});
        }
    });
    game.events.subscribe(EventType.ObjectSpawn,(e:any)=>{
        const p=e.gameObject;if(!p.isProjectile?.()||p.fromObject!==actor)return;
        const i=picked(p.fromWeapon);if(i<0)throw Error("Invalid real projectile weapon provenance");
        projectiles.push({tick:game.currentTick,id:p.id,slot:slotNames[i],targetId:p.target.obj?.id??null,
            cell:[p.target.tile.rx,p.target.tile.ry],raw:p.fromWeapon.rules.damage,baseMultiplier:p.baseDamageMultiplier,
            baseBonus:p.baseDamageBonus,veteranDamageMultiplier:p.veteranDamageMult});
    });
    game.events.subscribe(EventType.WarheadDetonate,(e:any)=>{if(e.sourceObject===actor){
        const i=weapons.findIndex(w=>w.warhead===e.target);if(i<0)throw Error("Invalid actual warhead");
        expect(e.sourcePlayer).toBe(blue);
        impacts.push({tick:game.currentTick,slot:slotNames[i],cell:[e.centerTile?.rx,e.centerTile?.ry],zone:e.zone});
    }});
    game.events.subscribe(EventType.InflictDamage,(e:any)=>{
        if(e.target===target){
            const i=picked(e.attacker?.weapon);if(i<0)throw Error("Invalid concrete damage weapon");
            const hit=readOwnedWeaponDamageEvidence(e,actor,target,weapons[i],weaponNames[i]);
            if(!hit)throw Error("Invalid actual attributed body damage");
            hits.push({...hit,slot:slotNames[i],tick:game.currentTick,targetId:target.id});
            timeline.push({kind:"ownHit",tick:game.currentTick,slot:slotNames[i]});
        }else if(e.target===actor){
            const hit=readOwnedWeaponDamageEvidence(e,target,actor,enemy,enemyWeapon);
            if(!hit)throw Error("Retaliation requires a genuine attributed enemy first hit");
            wounds.push({...hit,tick:game.currentTick,targetId:actor.id});
            timeline.push({kind:"enemyHit",tick:game.currentTick});
        }
    });
    const step=(turn=local)=>{expect(turn.doGameTurn(game.currentTick*turn.getTurnMillis())).toBe(true);trace.push(observe());};
    const wire=(at:number,player:any,source:any,victim:any,order:OrderType)=>findOwnedTargetOrderTick(replay.actionRecords,{
        playerId:game.getPlayerNumber(player),minimumTick:at,actorId:source.id,targetId:victim.id,
        selectionAction:ActionType.SelectUnits,orderAction:ActionType.OrderUnits,order});
    try{
        expect(game.rules.yrOrdinaryAreaArmorPolicy).toBe(c.expectedAreaPolicy??YR_ORDINARY_AREA_ARMOR_POLICY);
        expect(game.rules.multiEngineerPolicy).toBe(c.engineer??"legacy");
        expect(game.rules.npatchEdition).toBe(c.npatch??"none");expect(game.rules.phobosEdition).toBe(c.phobos??"none");
        expect(game.gameOpts.ordinaryNavalAi).toBeUndefined();
        expect(blue.isAi).toBe(false);expect(amber.isAi).toBe(false);expect(blue.isCombatant()&&amber.isCombatant()).toBe(true);
        expect(game.areFriendly(actor,target)).toBe(false);expect(actor.owner).toBe(blue);expect(target.owner).toBe(amber);
        for(const [obj,cell] of [[actor,actorCell],[target,targetCell]] as const){
            expect(obj.isVehicle()&&obj.isSpawned&&!obj.isDestroyed&&!obj.isDisposed).toBe(true);
            expect(game.world.getObjectById(obj.id)).toBe(obj);
            expect(obj.tile).toBe(game.map.tiles.getByMapCoords(cell[0],cell[1]));
            expect(game.map.isWithinBounds(obj.tile)).toBe(true);
            expect(game.map.tileOccupation.isTileOccupiedBy(obj.tile,obj)).toBe(true);
            expect(game.map.getGroundObjectsOnTile(obj.tile)).toEqual([obj]);
            expect(obj.zone).toBe(ZoneType.Water);expect(obj.tile.landType).toBe(LandType.Water);
            expect(obj.tile.terrainType).toBe(TerrainType.Water);expect(obj.tile.rampType).toBe(0);
            expect(obj.onBridge).toBe(false);expect(obj.tile.onBridgeLandType).toBeUndefined();
            expect(game.map.tileOccupation.getBridgeOnTile(obj.tile)).toBeUndefined();
            expect(obj.rules.naval).toBe(true);expect(obj.rules.underwater).toBe(false);
            expect(obj.rules.locomotor).toBe(LocomotorType.Ship);expect(obj.rules.speedType).toBe(SpeedType.Float);
            expect(obj.rules.movementZone).toBe(MovementZone.Water);expect(obj.rules.armor).toBe(ArmorType.Steel);
            expect(!obj.submergibleTrait&&!obj.cloakableTrait&&!obj.disguiseTrait&&!obj.transportTrait).toBe(true);
            expect(obj.veteranLevel).toBe(VeteranLevel.None);expect(obj.healthTrait.getHitPoints()).toBe(hp);
        }
        expect(actor.rules.natural).toBe(c.naturalSource??false);expect(actor.rules.organic).toBe(false);
        if(c.sourceTurretCount!==undefined){
            expect(actor.rules.ini.has("TurretCount")).toBe(true);expect(actor.rules.ini.getString("TurretCount")).toBe(String(c.sourceTurretCount));
            expect(actor.rules.turretCount).toBe(c.sourceTurretCount);
        }
        expect(actor.rules.navalTargeting).toBe(NavalTargeting.OrganicSecondary);
        expect(actor.rules.landTargeting).toBe(LandTargeting.LandNotOk);
        expect(actor.rules.canPassiveAquire).toBe(route==="passive");expect(actor.rules.canRetaliate).toBe(route==="retaliation");
        expect(target.rules.canPassiveAquire).toBe(false);expect(target.rules.canRetaliate).toBe(false);
        expect(target.rules.organic).toBe(c.organic??false);expect(target.rules.unnatural).toBe(c.unnatural??true);
        expect(actor.unitOrderTrait.isIdle()&&actor.moveTrait.isIdle()&&actor.attackTrait.isIdle()).toBe(true);
        expect(target.unitOrderTrait.isIdle()&&target.moveTrait.isIdle()).toBe(true);
        expect(actor.crateBonuses.firepower).toBe(1);expect(target.crateBonuses.armor).toBe(1);
        expect(actor.veteranTrait.getVeteranDamageMultiplier()).toBe(1);expect(target.veteranTrait.getVeteranArmorMultiplier()).toBe(1);
        const range=new RangeHelper(game.map.tileOccupation as any),los=new LosHelper(game.map.tiles,game.map.tileOccupation as any);
        expect(weapons[0]).toBeDefined();expect(weapons[1]).toBeDefined();expect(weapons[0]).not.toBe(weapons[1]);
        const ordinaryAvailable=c.secondaryNeverUse?[weapons[0]]:weapons;
        expect(actor.attackTrait.getAvailableWeapons(actor,false,false)).toEqual(ordinaryAvailable);
        expect(actor.attackTrait.getAvailableWeapons(actor,true,false)).toEqual(ordinaryAvailable);
        for(const [i,w] of weapons.entries()){
            expect(w.gameObject).toBe(actor);expect(actor.armedTrait.isEquippedWithWeapon(w)).toBe(true);
            expect(w.type).toBe(i===0?WeaponType.Primary:WeaponType.Secondary);expect(w.rules.name).toBe(weaponNames[i]);
            expect(w.warhead.rules.name).toBe(whNames[i]);expect(w.rules.damage).toBe(rawDamage[i]);
            const verse=i===1?(c.secondaryVerse??100)/100:1;
            expect(w.warhead.rules.cellSpread).toBe(0);expect(w.warhead.rules.verses.get(ArmorType.Steel)).toBe(verse);
            expect(w.rules.neverUse).toBe(i===1&&!!c.secondaryNeverUse);
            expect(w.rules.hasAuthoredPhobosTargetSelection()).toBe(i===1&&!!c.secondaryMask);
            expect(w.projectileRules.inviso&&w.projectileRules.isAntiGround&&!w.projectileRules.isAntiAir).toBe(true);
            for(const mode of [{},{forceFire:true},{passiveAcquire:true},{retaliate:true}])
                expect(actor.attackTrait.canTargetArmor(w.warhead.rules,target,mode)).toBe(verse>0);
            expect(range.isInWeaponRange(actor,target,w,game.rules)).toBe(true);
            expect(los.hasLineOfSight(actor,target,w)).toBe(true);
        }
        const passiveEligible=actor.attackTrait.canPassiveAcquire(target,game,actor,weapons[0]);
        if(route==="passive")expect(passiveEligible).toBe(true);
        const targetRef=game.createTarget(target,target.tile);
        expect(targetRef.obj).toBe(target);expect(targetRef.tile).toBe(target.tile);
        const cellMode=route==="empty-water";
        const cell=game.map.tiles.getByMapCoords(emptyCell[0],emptyCell[1]);
        expect(cell.landType).toBe(LandType.Water);expect(game.map.getObjectsOnTile(cell)).toEqual([]);
        expect(game.map.isWithinBounds(cell)).toBe(true);expect(cell.onBridgeLandType).toBeUndefined();
        const ref=cellMode?game.createTarget(undefined,cell):targetRef;
        const isForce=route==="force"||cellMode;
        const preHash=game.getHash();
        const queries={
            direct:weapons.map(w=>w.targeting.canTarget(target,target.tile,game,false,false)),
            force:weapons.map(w=>w.targeting.canTarget(target,target.tile,game,true,false)),
            passive:weapons.map(w=>w.targeting.canTarget(target,target.tile,game,false,true)),
            cell:weapons.map(w=>w.targeting.canTarget(undefined,cell,game,true,false)),
            directSlot:picked(actor.attackTrait.selectWeaponVersus(actor,targetRef,game,false,false,false,true)),
            forceSlot:picked(actor.attackTrait.selectWeaponVersus(actor,targetRef,game,true,false)),
            passiveSlot:picked(actor.attackTrait.selectWeaponVersus(actor,targetRef,game,false,true)),
            retaliationSlot:picked(actor.attackTrait.selectWeaponVersus(actor,targetRef,game,false,false,true)),
        };
        expect(game.getHash()).toBe(preHash); // query is descriptive; no new permission or fake action.
        const beforeActor=snapshot(actor),beforeTarget=snapshot(target);
        let inputAt:number|null=null;
        let admitted:boolean|null=null;
        if(route==="ordinary"||isForce||route==="retaliation"||route==="target-attack-move"){
            for(let i=0;i<30&&!visible();i++)step();
            expect(visible()).toBe(true);expect(fires).toHaveLength(0);expect(hits).toHaveLength(0);expect(wounds).toHaveLength(0);
            expect(actor.unitOrderTrait.isIdle()&&actor.moveTrait.isIdle()).toBe(true);
            inputAt=game.currentTick;
            if(route==="retaliation"){
                expect(enemy).toBeDefined();expect(enemy.rules.name).toBe(enemyWeapon);expect(enemy.rules.damage).toBe(enemyDamage);
                expect(!game.mapShroudTrait.getPlayerShroud(amber).isShrouded(actor.tile,actor.tileElevation)).toBe(true);
                expect(range.isInWeaponRange(target,actor,enemy,game.rules)).toBe(true);
                expect(los.hasLineOfSight(target,actor,enemy)).toBe(true);
                const attack=new AttackOrder(game,{noIvanBomb:true}).set(target,game.createTarget(actor,actor.tile));
                expect(attack.isValid()&&attack.isAllowed()).toBe(true);
                enemyApi.orderUnits([target.id],OrderType.Attack,actor.id);
                step(remote);
                expect(wire(inputAt,amber,target,actor,OrderType.Attack)).toBe(inputAt);
            }else{
                const order=route==="target-attack-move"
                    ?new AttackMoveOrder(game,game.map).set(actor,ref)
                    :new AttackOrder(game,{noIvanBomb:true,forceAttack:isForce}).set(actor,ref);
                const orderType=route==="target-attack-move"?OrderType.AttackMove:isForce?OrderType.ForceAttack:OrderType.Attack;
                admitted=order.isValid()&&order.isAllowed();
                if(cellMode)api.orderUnits([actor.id],orderType,emptyCell[0],emptyCell[1]);
                else api.orderUnits([actor.id],orderType,target.id);
                step();
                if(!cellMode)expect(wire(inputAt,blue,actor,target,orderType)).toBe(inputAt);
                else{
                    const rec=replay.actionRecords.filter(r=>r.tick===inputAt&&r.playerId===game.getPlayerNumber(blue));
                    expect(rec).toHaveLength(2);expect(rec.map(r=>r.actionType)).toEqual([ActionType.SelectUnits,ActionType.OrderUnits]);
                    expect(rec[0].data.length).toBe(4);
                    expect(new DataView(rec[0].data.buffer,rec[0].data.byteOffset,4).getUint32(0,true)).toBe(actor.id);
                    expect([...rec[1].data]).toEqual([OrderType.ForceAttack,2,emptyCell[0],0,emptyCell[1],0]);
                }
            }
        }else{
            // Genuine natural idle passive acquisition. No Guard/Attack
            // input, query-induced task, initial stance mutation, or enemy
            // provocation; the only in-range eligible hostile Water target.
            expect(route).toBe("passive");expect(replay.actionRecords).toHaveLength(0);
            expect(target.rules.threatPosed).toBeGreaterThan(1);
            expect(actor.rules.canRetaliate).toBe(false);expect(target.primaryWeapon).toBeUndefined();
        }
        for(let i=0;i<72;i++)step();
        if(route==="passive"){
            expect(replay.actionRecords).toHaveLength(0);expect(enemyFires).toHaveLength(0);expect(wounds).toHaveLength(0);
            // A helper query or unrelated actual attack does not qualify.
            expect(fires).toHaveLength(1);expect(fires[0]).toMatchObject({task:true,visible:true,passive:true,force:false,targetId:target.id});
            expect(trace.some(t=>t.targetPassive===true&&t.attackTask)).toBe(true);
        }else if(route==="retaliation"){
            expect(replay.actionRecords).toHaveLength(2);
            expect(replay.actionRecords.every(r=>r.playerId===game.getPlayerNumber(amber))).toBe(true);
            expect(enemyFires).toHaveLength(1);expect(enemyFires[0].targetId).toBe(actor.id);
            expect(wounds).toHaveLength(1);expect(wounds[0]).toMatchObject({weapon:enemyWeapon,warhead:enemyWh,hpBefore:hp,
                hpAfter:hp-enemyDamage,hpLost:enemyDamage,targetId:actor.id});
            expect(fires).toHaveLength(1);expect(fires[0]).toMatchObject({task:true,visible:true,passive:false,force:false,targetId:target.id});
            expect(timeline.findIndex(x=>x.kind==="enemyHit")).toBeLessThan(timeline.findIndex(x=>x.kind==="ownFire"));
        }else{
            expect(replay.actionRecords).toHaveLength(2);
            expect(replay.actionRecords.every(r=>r.playerId===game.getPlayerNumber(blue))).toBe(true);
            expect(enemyFires).toHaveLength(0);expect(wounds).toHaveLength(0);
        }
        const after=observe(),fallback={move:trace.some(t=>t.moveTask),attack:trace.some(t=>t.attackTask),actorMoved:trace.some(t=>t.actor.tile.join(",")!==actorCell.join(","))};
        expect(after.target.tile).toEqual(targetCell);expect(after.target.alive&&after.actor.alive).toBe(true);
        expect(after.actor.hp).toBe(route==="retaliation"?hp-enemyDamage:hp);
        expect([blue.credits,amber.credits]).toEqual([starting,starting]);
        let outcome:Slot|null=null;
        if(fires.length){
            expect(fires).toHaveLength(1);const i=slotNames.indexOf(fires[0].slot);expect(i).toBeGreaterThanOrEqual(0);
            outcome=slotNames[i];
            expect(fires[0].targetId).toBe(cellMode?null:target.id);
            if(route!=="passive"&&route!=="retaliation")
                expect(fires[0]).toMatchObject({task:true,force:isForce,passive:false,targetAttackMove:route==="target-attack-move"});
            if(!cellMode)expect(fires[0]).toMatchObject({visible:true,actorCell,targetCell,actorWater:true,targetWater:true});
            expect(projectiles).toHaveLength(1);expect(impacts).toHaveLength(1);
            expect(projectiles[0]).toMatchObject({slot:outcome,targetId:cellMode?null:target.id,
                cell:cellMode?emptyCell:targetCell,raw:rawDamage[i],baseMultiplier:1,baseBonus:0,veteranDamageMultiplier:1});
            expect(impacts[0]).toMatchObject({slot:outcome,cell:cellMode?emptyCell:targetCell,zone:ZoneType.Water});
            if(cellMode){expect(hits).toHaveLength(0);expect(after.target.hp).toBe(hp);}
            else{
                expect(hits).toHaveLength(1);
                expect(hits[0]).toMatchObject({slot:outcome,weapon:weaponNames[i],warhead:whNames[i],
                    targetId:target.id,hpBefore:hp,hpAfter:hp-rawDamage[i],hpLost:rawDamage[i],appliedDamage:rawDamage[i]});
                expect(after.target.hp).toBe(hp-rawDamage[i]);
            }
        }else{
            expect(projectiles).toHaveLength(0);expect(impacts).toHaveLength(0);expect(hits).toHaveLength(0);expect(after.target.hp).toBe(hp);
        }
        replay.finish(game.currentTick);
        return {queries,inputAt,admitted,outcome,trace,after,fallback,beforeActor,beforeTarget,fires,projectiles,impacts,hits,enemyFires,wounds,timeline,
            actionRecords:replay.actionRecords.map(r=>({tick:r.tick,playerId:r.playerId,type:r.actionType,bytes:[...r.data]})),
            serial:replay.serialize()};
    }finally{remote.dispose();local.dispose();game.dispose();}
}
function replayAgain(c:Case,serial:string){
    const b=setup(c),r=new Replay();r.unserialize(serial);const f=new ActionFactory();new ActionFactoryReg().register(f,b.game,b.blue.name);
    const viewer=new ReplayTurnManager(b.game,r,f);viewer.init();const trace:ReturnType<Setup["observe"]>[]=[];
    try{
        while(b.game.currentTick<r.finishedTick){expect(viewer.doGameTurn(b.game.currentTick*viewer.getTurnMillis())).toBe(true);trace.push(b.observe());}
        viewer.doGameTurn(b.game.currentTick*viewer.getTurnMillis());expect(viewer.isFinished()).toBe(true);return trace;
    }finally{viewer.dispose();b.game.dispose();}
}
function qualify(c:Case){
    const r=observeActual(c);
    expect(replayAgain(c,r.serial)).toEqual(r.trace);
    const {serial,...receipt}=r;
    if(process.env.RA2_MODE3_UNNATURAL_BASELINE_TRACE==="yes")
        console.log("Actual mode3 Unnatural witness",JSON.stringify({case:c,...receipt}));
    // Intended baseline mismatch is the actual attributed body hit's slot,
    // AFTER live ready/setup, normal wire or genuine autonomous provenance,
    // full observation and independent complete record-only replay.
    if(c.expectedSlot){
        // Prerequisite to the intended slot RED: actual established
        // projectile and impact and (for object targets) exactly ONE real
        // attributed body hit. A target/setup/route no-shot failure is not
        // evidence that the primary was chosen, and must fail earlier.
        expect(receipt.fires).toHaveLength(1);
        expect(receipt.projectiles).toHaveLength(1);expect(receipt.impacts).toHaveLength(1);
        if(c.route!=="empty-water")expect(receipt.hits).toHaveLength(1);
        else expect(receipt.hits).toHaveLength(0);
        expect(receipt.outcome).not.toBeNull();
    }else expect(receipt.hits).toHaveLength(0);
    expect(receipt.outcome).toBe(c.expectedSlot);
    if(c.expectedSlot&&c.route!=="empty-water")expect(receipt.hits[0].slot).toBe(c.expectedSlot);
    if(c.route==="ordinary"||c.route==="force"||c.route==="target-attack-move"||c.route===undefined){
        expect(receipt.admitted).toBe(c.expectedSlot!==null);
    }
    if(c.naturalSource){expect(receipt.queries).toMatchObject({direct:[false,false],force:[false,false],passive:[false,false]});}
    else {
        // No changed cell permissions, even in qualified object cases.
        expect(receipt.queries.cell).toEqual([true,false]);
    }
    return receipt;
}
const held:Case[]=[
    {label:"held ordinary mode3 nonorganic non-Unnatural Water hull uses primary",unnatural:false,expectedSlot:"primary"},
    {label:"held organic non-Unnatural Water hull uses secondary",organic:true,unnatural:false,expectedSlot:"secondary"},
    {label:"held organic plus Unnatural Water hull uses secondary",organic:true,expectedSlot:"secondary"},
    {label:"held actual Natural actor versus Unnatural Water hull is refused",naturalSource:true,expectedSlot:null},
    {label:"held actual hostile Ctrl ForceAttack on nonorganic normal Water hull",route:"force",unnatural:false,expectedSlot:"primary"},
    {label:"held ordinary idle passive acquisition against normal Water hull",route:"passive",unnatural:false,expectedSlot:"primary"},
    {label:"held ordinary real enemy wound and retaliation against normal Water hull",route:"retaliation",unnatural:false,expectedSlot:"primary"},
    {label:"held actual ForceAttack to empty Water cell uses primary not object mode",route:"empty-water",expectedSlot:"primary"},
    {label:"held target-object AttackMove on normal Water hull uses primary",route:"target-attack-move",unnatural:false,expectedSlot:"primary"},
    {label:"held mode3 Unnatural with zero secondary armor uses primary",secondaryVerse:0,expectedSlot:"primary"},
    {label:"held mode3 Unnatural with secondary NeverUse uses primary",secondaryNeverUse:true,expectedSlot:"primary"},
    {label:"held mode3 Unnatural with authored secondary target filter uses primary",secondaryMask:true,expectedSlot:"primary"},
];
for(const c of held)test(c.label,()=>{qualify(c);},60_000);
const excluded:[string,Partial<Case>][]=[
    ["unmarked direct GameFactory",{profile:null}],
    ["selected RA2",{profile:{...GAME_PROFILES.ra2,activeEngine:EngineType.RedAlert2}}],
    ["selected Mental Omega / Ares",{profile:{...GAME_PROFILES["mental-omega"],activeEngine:EngineType.YurisRevenge},engineer:"ares-authored"}],
    ["named YR mod",{profile:{...mountedYr,activeMod:"authored-reference-mod"}}],
    ["inconsistent selected active engine",{profile:{...mountedYr,activeEngine:EngineType.RedAlert2}}],
    ["selected alternate runtime",{profile:{...mountedYr,extensionRuntime:"ares"}}],
    ["nonlegacy engineer policy",{engineer:"ares-authored"}],
    ["NPatch",{npatch:"extended-169"}],["Phobos",{phobos:"0.4.0.2"}],
];
for(const [label,opts] of excluded){
    const c:Case={...desired,...opts,label:"held mode3 Unnatural Water current choice for "+label,expectedSlot:"primary",expectedAreaPolicy:"legacy"};
    test(c.label,()=>{qualify(c);},60_000);
}
test(desired.label,()=>{qualify(desired);},60_000);
for(const [route,label] of [
    ["force","desired mode3 selects secondary (hostile Ctrl ForceAttack)"],
    ["passive","desired mode3 selects secondary (actual idle passive acquisition)"],
    ["retaliation","desired mode3 selects secondary (actual enemy wound and retaliation)"],
    ["target-attack-move","desired mode3 selects secondary (actual target-object AttackMove)"],
] as const){
    const c:Case={...desired,route,label};
    test(c.label,()=>{qualify(c);},60_000);
}

// Raw boundary controls only, not a moving-target simulation or a second
// gameplay witness. Real owned objects and existing map cells, no state
// mutation or forged Target. The twenty-one actual held receipts above are unchanged.
test("mode3 boundary keeps stale context, empty cell and combined-mode raw checks legacy",()=>{
    const {game,blue,amber,actor,target,visible}=setup(desired);
    try{
        expect(actor.owner).toBe(blue);expect(target.owner).toBe(amber);expect(visible()).toBe(true);
        expect(actor.moveTrait.isIdle()&&target.moveTrait.isIdle()).toBe(true);
        expect(game.getWorld().getObjectById(actor.id)).toBe(actor);expect(game.getWorld().getObjectById(target.id)).toBe(target);
        expect(game.map.tileOccupation.isTileOccupiedBy(target.tile,target)).toBe(true);
        expect(actor.rules.navalTargeting).toBe(NavalTargeting.OrganicSecondary);
        expect(target.rules.organic).toBe(false);expect(target.rules.unnatural).toBe(true);
        const empty=game.map.tiles.getByMapCoords(emptyCell[0],emptyCell[1]);
        expect(empty).not.toBe(target.tile);expect(empty.landType).toBe(LandType.Water);
        expect(game.map.getGroundObjectsOnTile(empty)).toEqual([]);
        const pair=[actor.primaryWeapon,actor.secondaryWeapon],before=game.getHash();
        expect(pair.map(w=>w.rules.name)).toEqual([...weaponNames]);
        expect(pair.every(w=>actor.armedTrait.isEquippedWithWeapon(w))).toBe(true);
        for(const [force,passive] of [[false,false],[true,false],[false,true]] as const){
            expect(pair.map(w=>w.targeting.canTarget(target,empty,game,force,passive))).toEqual([true,false]);
            expect(pair.map(w=>w.targeting.canTarget(undefined,empty,game,force,passive))).toEqual([true,false]);
        }
        expect(pair.map(w=>w.targeting.canTarget(target,target.tile,game,true,true))).toEqual([true,false]);
        expect(game.getHash()).toBe(before);
    }finally{game.dispose();}
},60_000);

// Authored TurretCount is held (native special turret selection has priority),
// even when the parsed count equals the ordinary default for Turret=yes.
const authoredTurretHeld:Case={...desired,label:"mode3 boundary held authored TurretCount one",sourceTurretCount:1,expectedSlot:"primary"};
test(authoredTurretHeld.label,()=>{qualify(authoredTurretHeld);},60_000);
