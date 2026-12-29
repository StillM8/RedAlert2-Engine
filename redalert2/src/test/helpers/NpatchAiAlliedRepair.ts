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
import {rules,art,solidOverlayPack} from "./AuthoredRelayContent";
import type {AiAlliedRepairCase} from "./NpatchAiAlliedRepairCases";
export {aiAlliedRepairCases} from "./NpatchAiAlliedRepairCases";

export function aiAlliedRepairBattle(c:AiAlliedRepairCase){
    const defs=rules.clone().mergeWith(new IniFile(`[General]
NormalTargetingDelay=1
GuardAreaTargetingDelay=1
[MultiplayerDialogSettings]
AlliesAllowed=yes
[BuildingTypes]
1=ANCHOR
[DEPOT]
Strength=4000
Sight=14
TechLevel=-1
[ANCHOR]
Strength=4000
Cost=500
TechLevel=-1
ConstructionYard=yes
Factory=BuildingType
Sight=15
Owner=Indigo,Ochre
[VehicleTypes]
1=REPAIRER
2=SUPPORTTARGET
[REPAIRER]
Strength=200
Cost=400
Armor=steel
Speed=8
ROT=15
Sight=12
Owner=Indigo,Ochre
TechLevel=-1
Locomotor={4A582741-9839-11d1-B709-00A024DDAFD1}
MovementZone=Normal
SpeedType=Track
Turret=yes
${c.missing?"":"Primary=MEND"}
CanPassiveAquire=${c.passiveOff?"no":"yes"}
CanRetaliate=no
DefaultToGuardArea=${c.idle?"no":"yes"}
GuardRange=6
IsSelectableCombatant=no
[SUPPORTTARGET]
Strength=100
Cost=100
Armor=steel
Speed=6
ROT=15
Sight=8
Owner=Indigo,Ochre
TechLevel=-1
Locomotor={4A582741-9839-11d1-B709-00A024DDAFD1}
MovementZone=Normal
SpeedType=Track
ThreatPosed=${c.lowThreat?0:20}
CanPassiveAquire=no
CanRetaliate=no
[VAN]
Strength=200
Cost=100
Armor=steel
Speed=6
ROT=15
Sight=12
TechLevel=-1
Primary=MARKER
CanPassiveAquire=no
CanRetaliate=no
[MEND]
Damage=-25
ROF=8
Range=2
Speed=100
Projectile=FLASH
Warhead=MENDWH
[MARKER]
Damage=60
ROF=90
Range=12
Speed=100
Projectile=FLASH
Warhead=MARKWH
[FLASH]
Inviso=yes
AG=yes
[Warheads]
1=MARKWH
2=MENDWH
[MARKWH]
Verses=100%,100%,100%,100%,100%,100%,100%,100%,100%,100%,100%
AffectsOwner=no
AffectsAllies=no
PreventScatter=yes
[MENDWH]
Verses=0%,0%,0%,0%,0%,0%,0%,100%,0%,0%,0%
Versus.steel.PassiveAcquire=yes
AffectsOwner=yes
AffectsAllies=yes
AffectsEnemies=no
PreventScatter=yes
[Clear]
Track=100%
Wheel=100%`));
    const graphics=art.clone().mergeWith(new IniFile("[ANCHOR]\nFoundation=1x1\n[REPAIRER]\nVoxel=yes\n[SUPPORTTARGET]\nVoxel=yes"));
    const map=new MapFile().fromString(`[Basic]
Name=Authored autonomous allied repair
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
1=30024
2=20019
[Structures]
0=Blue,DEPOT,256,24,18,0,None,0,0,1,Guard,0,0,0,0,0
1=Amber,DEPOT,256,30,26,0,None,0,0,1,Guard,0,0,0,0,0
2=Spawn3,ANCHOR,256,18,19,0,None,0,0,1,Guard,0,0,0,0,0
[Units]
0=Spawn3,REPAIRER,256,20,22,64,Guard,None,0,-1,0,0,0,-1,None,None,None,0
1=${c.hostile?"Amber":c.selfOwned?"Spawn3":"Blue"},SUPPORTTARGET,256,${c.near?21:25},22,64,Guard,None,0,-1,0,0,0,-1,None,None,None,0
2=${c.hostile?"Blue":"Amber"},VAN,256,28,20,64,Guard,None,0,-1,0,0,0,-1,None,None,None,0`);
    const terrain={getTileImage:()=>({terrainType:TerrainType.Clear,rampType:0,height:0}),isCliffTile:()=>false,isHighBridgeBoundaryTile:()=>false};
    const modes=new GameModes(new IniFile("[Battle]\n0=Battle,Allied repair,fixture.ini,standard,yes"),()=>defs);
    const aiPlayers=[{countryId:1,colorId:2,startPos:2,teamId:0,difficulty:AiDifficulty.Brutal}];
    const humans=[{name:"Blue",countryId:0,colorId:0,startPos:0,teamId:0},{name:"Amber",countryId:1,colorId:1,startPos:1,teamId:1}];
    const game=GameFactory.create(map as any,terrain,defs,graphics,new IniFile(),new IniFile(),[],71,1,
        {gameSpeed:5,gameMode:0,credits:1000,unitCount:0,maxSlots:3,shortGame:false,multiEngineer:true,cratesAppear:false,
            superWeapons:false,humanPlayers:humans,aiPlayers} as any,
        modes,true,{},undefined,new BoxedVar(false),new BoxedVar(-1),undefined,"legacy",c.stock?"none":"extended-169","none");
    const blue=game.getPlayerByName("Blue"),amber=game.getPlayerByName("Amber"),bot=game.getPlayerByName(game.getAiPlayerName(aiPlayers[0]));
    game.init(blue);game.start();
    const controllers=[blue,amber].map(p=>{
        const factory=new ActionFactory(),queue=new ActionQueue();new ActionFactoryReg().register(factory,game,p.name);
        const turns=new SoloPlayTurnManager(game,p,queue,undefined,{recordActions(){}});turns.init();
        return {p,turns,actions:new ActionsApi(game as any,factory,queue,p)};
    });
    const shooterOwner=c.hostile?blue:amber,source=controllers.find(x=>x.p===shooterOwner)!;
    const repairer=bot.getOwnedObjects().find(o=>o.name==="REPAIRER")!,
        target=(c.hostile?amber:c.selfOwned?bot:blue).getOwnedObjects().find(o=>o.name==="SUPPORTTARGET")!,
        gun=shooterOwner.getOwnedObjects().find(o=>o.name==="VAN")!;
    const trace:any[]=[],events:any[]=[],phases:any[]=[],commands:any[]=[];
    const hp=()=>target.healthTrait.getHitPoints();
    const cell=(o:any)=>[o.tile.rx,o.tile.ry];
    game.events.subscribe(EventType.WeaponFire,(e:any)=>{if(e.gameObject===repairer||e.gameObject===gun)events.push({kind:"fire",tick:game.currentTick,
        source:e.gameObject.id,owner:e.gameObject.owner.name,target:e.gameObject.attackTrait.captureState().currentTargetId,weapon:e.weapon.rules.name,hp:hp(),cell:cell(e.gameObject)});});
    game.events.subscribe(EventType.WarheadDetonate,(e:any)=>{if(e.sourceObject===repairer||e.sourceObject===gun)events.push({kind:"impact",tick:game.currentTick,
        source:e.sourceObject.id,owner:e.sourcePlayer?.name??null,warhead:e.target.rules.name,hp:hp(),cell:[e.centerTile.rx,e.centerTile.ry]});});
    const task=(o:any)=>o.unitOrderTrait.getCurrentTask()?.getDeterministicState()??null;
    const read=()=>({tick:game.currentTick,hash:game.getHash(),prng:game.prng.getHash(),hp:hp(),targetCell:cell(target),
        repairCell:cell(repairer),position:repairer.position.worldPosition.toArray(),repairHp:repairer.healthTrait.getHitPoints(),
        repairTarget:repairer.attackTrait?.captureState().currentTargetId??null,repairTask:task(repairer),
        guard:repairer.guardMode,guardCell:repairer.guardArea?.tile?[repairer.guardArea.tile.rx,repairer.guardArea.tile.ry]:null,
        targetTask:task(target),spawned:[repairer.isSpawned,target.isSpawned],
        memberships:[bot.getOwnedObjects(true).includes(repairer),target.owner.getOwnedObjects(true).includes(target)],credits:[blue,amber,bot].map(p=>p.credits),targetOwner:target.owner.name,repairOwner:repairer.owner.name,events:events.slice()});
    const step=(controller=controllers[0])=>{controller.turns.doGameTurn(game.currentTick*controller.turns.getTurnMillis());trace.push(read());};
    const until=(p:()=>boolean,label:string,controller=controllers[0],limit=300)=>{for(let i=0;i<limit&&!p();i++)step(controller);if(!p())throw Error(label+" "+JSON.stringify(read()));};
    const sample=(name:string)=>phases.push({name,...read()});
    try{
        sample("start");
        for(let i=0;i<8;i++)step();sample("healthy-before");
        if(!c.healthy){
            commands.push({kind:"attack",tick:game.currentTick,owner:shooterOwner.name,source:gun.id,target:target.id});
            source.actions.orderUnits([gun.id],OrderType.Attack,target.id);
            until(()=>events.some(e=>e.kind==="impact"&&e.source===gun.id),"Actual wound absent",source);
            commands.push({kind:"stop",tick:game.currentTick,owner:shooterOwner.name,source:gun.id});
            source.actions.orderUnits([gun.id],OrderType.Stop);step(source);
            sample("wounded");
        }
        while(game.currentTick<220)step();
        sample("settled");
        return {case:c.name,ids:{repairer:repairer.id,target:target.id,gun:gun.id},
            meta:{adapter:(game.botManager as any).bots.get(bot) instanceof BuiltInBotAdapter,isAi:bot.isAi,targetAi:target.owner.isAi,
                local:game.localPlayer?.name??null,repairNation:bot.country.name,targetNation:target.owner.country.name,
                allied:game.alliances.areAllied(bot,target.owner),friendly:game.areFriendly(repairer,target),
                teamRelations:[game.alliances.areAllied(bot,blue),game.alliances.areAllied(bot,amber)],
                passive:repairer.rules.canPassiveAquire,defaultGuard:repairer.rules.defaultToGuardArea,guardRange:repairer.rules.guardRange,
                weapon:repairer.primaryWeapon?.rules.name??null,damage:repairer.primaryWeapon?.rules.damage??null,
                range:repairer.primaryWeapon?.rules.range??null,threat:target.rules.threatPosed},
            phases,trace,events,commands};
    }finally{controllers.forEach(x=>x.turns.dispose());game.dispose();}
}
