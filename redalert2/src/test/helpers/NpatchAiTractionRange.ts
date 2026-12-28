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
import {BuiltInBotAdapter} from "@/game/ai/thirdpartbot/builtIn/BuiltInBotAdapter";
import {AiDifficulty} from "@/game/gameopts/GameOpts";
import {BoxedVar} from "@/util/BoxedVar";
import {OrderType} from "@/game/order/OrderType";
import {RangeHelper} from "@/game/gameobject/unit/RangeHelper";
import {rules,art,solidOverlayPack} from "./AuthoredRelayContent";
import type {AiTractionRangeCase} from "./NpatchAiTractionRangeCases";
export {aiTractionRangeCases} from "./NpatchAiTractionRangeCases";

export function aiTractionRangeBattle(c:AiTractionRangeCase){
    const defs=rules.clone().mergeWith(new IniFile(`[General]
NormalTargetingDelay=1
GuardAreaTargetingDelay=1
[BuildingTypes]
1=ANCHOR
[DEPOT]
Strength=4000
Sight=12
TechLevel=-1
[ANCHOR]
Strength=4000
Cost=500
TechLevel=-1
ConstructionYard=yes
Factory=BuildingType
Sight=12
Owner=Indigo,Ochre
[VehicleTypes]
1=LIFTER
2=CARGO
[LIFTER]
Strength=300
Cost=400
Armor=steel
Speed=8
ROT=25
Sight=12
Owner=Indigo,Ochre
TechLevel=-1
Locomotor={4A582741-9839-11d1-B709-00A024DDAFD1}
MovementZone=Normal
SpeedType=Track
Turret=yes
Primary=DRAWWAVE
CanPassiveAquire=${c.passiveOff?"no":"yes"}
CanRetaliate=no
DefaultToGuardArea=${c.guard?"yes":"no"}
GuardRange=6
IsSelectableCombatant=no
[CARGO]
Strength=200
Cost=200
Armor=steel
Speed=12
ROT=25
Sight=10
Owner=Indigo,Ochre
TechLevel=-1
Locomotor={4A582741-9839-11d1-B709-00A024DDAFD1}
MovementZone=Normal
SpeedType=Track
Primary=BENCH
ThreatPosed=20
CanPassiveAquire=no
CanRetaliate=no
[DRAWWAVE]
Damage=1
ROF=${c.refresh?20:90}
Range=4
Speed=100
IsMagBeam=${c.nonmag?"no":"yes"}
Projectile=FLASH
Warhead=HOLDWH
[BENCH]
Damage=5
ROF=90
Range=4
Speed=100
Projectile=FLASH
Warhead=DAMAGE
[FLASH]
Inviso=yes
AG=yes
[Warheads]
1=HOLDWH
[HOLDWH]
Verses=100%,100%,100%,100%,100%,100%,100%,100%,100%,100%,100%
IsLocomotor=${c.ordinary?"no":"yes"}
AffectsOwner=no
AffectsAllies=no
PreventScatter=yes
[Clear]
Track=100%
Wheel=100%`));
    const graphics=art.clone().mergeWith(new IniFile("[ANCHOR]\nFoundation=1x1\n[LIFTER]\nVoxel=yes\n[CARGO]\nVoxel=yes"));
    const map=new MapFile().fromString(`[Basic]
Name=Authored AI logical traction range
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
0=30026
1=19019
[Structures]
0=Blue,DEPOT,256,31,26,0,None,0,0,1,Guard,0,0,0,0,0
1=Spawn2,ANCHOR,256,18,19,0,None,0,0,1,Guard,0,0,0,0,0
[Units]
0=Spawn2,LIFTER,256,20,22,64,Guard,None,0,-1,0,0,0,-1,None,None,None,0
1=Blue,CARGO,256,27,22,64,Guard,None,0,-1,0,0,0,-1,None,None,None,0`);
    const terrain={getTileImage:()=>({terrainType:TerrainType.Clear,rampType:0,height:0}),isCliffTile:()=>false,isHighBridgeBoundaryTile:()=>false};
    const modes=new GameModes(new IniFile("[Battle]\n0=Battle,AI traction range,fixture.ini,standard,yes"),()=>defs);
    const aiPlayers=[{countryId:1,colorId:1,startPos:1,teamId:1,difficulty:AiDifficulty.Brutal}];
    const humans=[{name:"Blue",countryId:0,colorId:0,startPos:0,teamId:0}];
    const game=GameFactory.create(map as any,terrain,defs,graphics,new IniFile(),new IniFile(),[],71,1,
        {gameSpeed:5,gameMode:0,credits:1000,unitCount:0,maxSlots:2,shortGame:false,multiEngineer:true,cratesAppear:false,
            superWeapons:false,humanPlayers:humans,aiPlayers} as any,
        modes,true,{},undefined,new BoxedVar(false),new BoxedVar(-1),undefined,"legacy",c.stock?"none":"extended-169","none");
    const blue=game.getPlayerByName("Blue"),bot=game.getPlayerByName(game.getAiPlayerName(aiPlayers[0]));
    game.init(blue);game.start();
    const factory=new ActionFactory(),queue=new ActionQueue();new ActionFactoryReg().register(factory,game,blue.name);
    const turns=new SoloPlayTurnManager(game,blue,queue,undefined,{recordActions(){}});turns.init();
    const actions=new ActionsApi(game as any,factory,queue,blue);
    const lifter=bot.getOwnedObjects().find(o=>o.name==="LIFTER")!,target=blue.getOwnedObjects().find(o=>o.name==="CARGO")!;
    const range=new RangeHelper(game.map.tileOccupation),weapon=lifter.primaryWeapon;
    const inRange=()=>range.isInWeaponRange(lifter,target,weapon,game.rules);
    const hold=()=>target.magnetizedTrait.captureState();
    const active=()=>target.magnetizedTrait.isActive(),hp=()=>target.healthTrait.getHitPoints(),cell=(o:any)=>[o.tile.rx,o.tile.ry];
    const trace:any[]=[],events:any[]=[],phases:any[]=[],commands:any[]=[],emissions:any[]=[];
    const emittedIds=new Set<number>();
    game.events.subscribe(EventType.ObjectSpawn,(e:any)=>{
        const q=e.gameObject;
        if(q?.isProjectile?.()&&q.fromObject===lifter){
            emittedIds.add(q.id);emissions.push({kind:"spawn",id:q.id,tick:game.currentTick,source:q.fromObject.id,
                target:q.target.obj?.id??null,weapon:q.fromWeapon.rules.name,inRange:inRange()});
        }
    });
    game.events.subscribe(EventType.ObjectUnspawn,(e:any)=>{
        if(emittedIds.has(e.gameObject.id))emissions.push({kind:"unspawn",id:e.gameObject.id,tick:game.currentTick});
    });
    game.events.subscribe(EventType.WeaponFire,(e:any)=>{if(e.gameObject===lifter)events.push({kind:"fire",tick:game.currentTick,
        source:lifter.id,owner:lifter.owner.name,target:lifter.attackTrait.captureState().currentTargetId,weapon:e.weapon.rules.name,inRange:inRange(),
        sourceCell:cell(lifter),targetCell:cell(target),hold:hold(),hp:hp()});});
    game.events.subscribe(EventType.WarheadDetonate,(e:any)=>{if(e.sourceObject===lifter)events.push({kind:"impact",tick:game.currentTick,
        source:lifter.id,owner:e.sourcePlayer?.name??null,warhead:e.target.rules.name,cell:[e.centerTile.rx,e.centerTile.ry],hp:hp()});});
    const task=(o:any)=>o.unitOrderTrait.getCurrentTask()?.getDeterministicState()??null;
    const read=()=>({tick:game.currentTick,hash:game.getHash(),prng:game.prng.getHash(),inRange:inRange(),
        sourceCell:cell(lifter),targetCell:cell(target),sourcePosition:lifter.position.worldPosition.toArray(),targetPosition:target.position.worldPosition.toArray(),
        sourceHp:lifter.healthTrait.getHitPoints(),hp:hp(),hold:hold(),disabled:[target.moveTrait.isDisabled(),target.attackTrait.isDisabled()],
        sourceTask:task(lifter),targetTask:task(target),sourceTarget:lifter.attackTrait.captureState().currentTargetId,
        sourceGuard:lifter.guardMode,cooldown:weapon.getCooldownTicks(),spawned:[lifter.isSpawned,target.isSpawned],guardCell:lifter.guardArea?.tile?cell({tile:lifter.guardArea.tile}):null,
        targetOwner:target.owner.name,sourceOwner:lifter.owner.name,credits:[blue.credits,bot.credits],events:events.slice(),emissions:emissions.slice()});
    const step=()=>{turns.doGameTurn(game.currentTick*turns.getTurnMillis());trace.push(read());};
    const until=(p:()=>boolean,msg:string,max=300)=>{for(let i=0;i<max&&!p();i++)step();if(!p())throw Error(msg+" "+JSON.stringify(read()));};
    const sample=(name:string)=>phases.push({name,...read()});
    const move=(x:number,y:number)=>{
        commands.push({tick:game.currentTick,owner:blue.name,id:target.id,cell:[x,y],disabled:target.moveTrait.isDisabled()});
        actions.orderUnits([target.id],OrderType.Move,x,y);
    };
    try{
        sample("start");
        for(let i=0;i<12;i++)step();sample("outside");
        if(c.outOnly){while(game.currentTick<200)step();sample("settled");}
        else if(c.guard){
            until(()=>active(),"Actual guard approach did not hold");sample("first-hold");
            until(()=>!active(),"Actual short hold did not release");sample("release");
            move(31,22);
            while(game.currentTick<220)step();sample("settled");
        }else{
            move(23,22);
            if(c.passiveOff){
                until(()=>target.tile.rx===23&&target.tile.ry===22,"Target did not enter range");sample("inside");
                while(game.currentTick<200)step();sample("settled");
            }else if(c.ordinary){
                until(()=>events.some(e=>e.kind==="impact"),"Actual ordinary impact absent");sample("ordinary-impact");
                move(27,22);until(()=>target.tile.rx===27&&target.tile.ry===22,"Ordinary target did not exit");sample("outside-again");
                while(game.currentTick<200)step();sample("settled");
            }else{
                until(()=>active(),"Actual logical hold absent");sample("first-hold");
                if(c.refresh){
                    move(27,22);
                    for(let i=0;i<85;i++)step();sample("refresh-held");
                    while(game.currentTick<200)step();sample("settled");
                }else{
                    until(()=>!active(),"Actual hold expiry absent");sample("release");
                    move(27,22);
                    until(()=>target.tile.rx===27&&target.tile.ry===22,"Actual release exit absent");sample("outside-again");
                    for(let i=0;i<95;i++)step();sample("outside-settled");
                    move(23,22);until(()=>active(),"Actual reentry hold absent");sample("reentered");
                    until(()=>!active(),"Actual reentry hold expiry absent");sample("second-release");
                    move(27,22);
                    until(()=>target.tile.rx===27&&target.tile.ry===22,"Actual second exit absent");
                    for(let i=0;i<20;i++)step();sample("settled");
                }
            }
        }
        return {case:c.name,ids:{lifter:lifter.id,target:target.id},meta:{adapter:(game.botManager as any).bots.get(bot) instanceof BuiltInBotAdapter,
            ai:bot.isAi,human:!blue.isAi,sourceOwner:lifter.owner.name,targetOwner:target.owner.name,
            range:weapon.rules.range,rof:weapon.rules.rof,mag:weapon.rules.isMagBeam,locomotor:weapon.warhead.rules.isLocomotor,
            defaultGuard:lifter.rules.defaultToGuardArea,passive:lifter.rules.canPassiveAquire},commands,phases,trace,events,emissions};
    }finally{turns.dispose();game.dispose();}
}
