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
import {AiDifficulty} from "@/game/gameopts/GameOpts";
import {BoxedVar} from "@/util/BoxedVar";
import {OrderType} from "@/game/order/OrderType";
import {rules,art,solidOverlayPack} from "./AuthoredRelayContent";

import type {DefenseCase} from "./NpatchAiIronCurtainDefenseCases";
export {defenseCases} from "./NpatchAiIronCurtainDefenseCases";

export function aiIronCurtainDefense(c:DefenseCase){
    const cfg=rules.clone(),graphics=art.clone();
    cfg.mergeWith(new IniFile(`[General]
IronCurtainDuration=${c.retreat?150:35}
NormalTargetingDelay=1
GuardAreaTargetingDelay=1
[CombatDamage]
IronCurtainDuration=${c.retreat?150:35}
[BuildingTypes]
1=SUPPORT
2=WATCH
[DEPOT]
Strength=4000
Cost=400
TechLevel=-1
ConstructionYard=yes
Factory=BuildingType
Sight=15
[SUPPORT]
Strength=4000
Armor=steel
Owner=Indigo,Ochre
TechLevel=-1
Sight=12
SuperWeapon=IRON
Powered=no
[WATCH]
Strength=12000
Armor=steel
Owner=Indigo,Ochre
TechLevel=-1
Primary=GUARDHIT
Sight=9
IsBaseDefense=yes
Turret=no
Powered=no
CanPassiveAquire=${c.retaliateOnly?"no":"yes"}
CanRetaliate=yes
[VehicleTypes]
1=DECOY
[VAN]
Strength=700
Armor=steel
Owner=Indigo,Ochre
Organic=no
TechLevel=-1
Cost=400
Primary=CHALLENGE
Speed=${c.retreat?12:6}
ROT=15
Sight=9
ThreatPosed=10
CanPassiveAquire=no
CanRetaliate=no
[DECOY]
Strength=${c.retreat?(c.lastingAlternate?4000:1200):440}
Armor=steel
Owner=Indigo,Ochre
TechLevel=-1
Cost=400
Organic=no
Primary=CHALLENGE
Speed=6
ROT=15
Sight=9
ThreatPosed=40
Locomotor={4A582741-9839-11d1-B709-00A024DDAFD1}
CanPassiveAquire=no
CanRetaliate=no
[GUARDHIT]
Damage=40
ROF=4
Range=6
Speed=100
Projectile=FLASH
Warhead=HITWH
[CHALLENGE]
Damage=15
ROF=12
Range=6
Speed=100
Projectile=FLASH
Warhead=HITWH
[FLASH]
Inviso=yes
AG=yes
[Warheads]
1=HITWH
[HITWH]
Verses=100%,100%,100%,100%,100%,100%,100%,100%,100%,100%,100%
AffectsOwner=no
AffectsAllies=no
PreventScatter=yes
[SuperWeaponTypes]
1=IRON
[IRON]
Type=IronCurtain
Action=IronCurtain
IsPowered=no
RechargeTime=0.001
SW.InitialReady=yes
DisableableFromShell=no
[Clear]
Foot=100%
Track=100%
Wheel=100%`));
    graphics.mergeWith(new IniFile("[SUPPORT]\nFoundation=1x1\n[WATCH]\nFoundation=1x1\n[DECOY]\nVoxel=yes"));
    const map=new MapFile().fromString(`[Basic]
Name=Authored AI defense after temporary protection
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
0=Blue,DEPOT,256,19,19,0,None,0,0,1,Guard,0,0,0,0,0
1=Blue,SUPPORT,256,18,18,0,None,0,0,1,Guard,0,0,0,0,0
2=Spawn2,DEPOT,256,29,26,0,None,0,0,1,Guard,0,0,0,0,0
3=Spawn2,WATCH,256,25,24,0,None,0,0,1,Guard,0,0,0,0,0
[Units]
0=Blue,VAN,256,21,24,64,Guard,None,0,0,0,0,0,0
${c.alternate?"1=Blue,DECOY,256,24,24,64,Guard,None,0,0,0,0,0,0":""}`);
    const terrain={getTileImage:()=>({terrainType:TerrainType.Clear,rampType:0,height:0}),isCliffTile:()=>false,isHighBridgeBoundaryTile:()=>false};
    const modes=new GameModes(new IniFile("[Battle]\n0=Battle,Defense fixture,fixture.ini,standard,yes"),()=>cfg);
    const aiPlayers=[{countryId:1,colorId:1,startPos:1,teamId:1,difficulty:AiDifficulty.Brutal}];
    const game=GameFactory.create(map as any,terrain,cfg,graphics,new IniFile(),new IniFile(),[],71,1,
        {gameSpeed:5,gameMode:0,credits:0,unitCount:0,maxSlots:2,shortGame:false,multiEngineer:true,cratesAppear:false,
            superWeapons:true,humanPlayers:[{name:"Blue",countryId:0,colorId:0,startPos:0,teamId:0}],aiPlayers} as any,
        modes,true,{},undefined,new BoxedVar(false),new BoxedVar(-1),undefined,"legacy",c.stock?"none":"extended-169","none");
    const local=game.getPlayerByName("Blue"),bot=game.getPlayerByName(game.getAiPlayerName(aiPlayers[0]));
    game.init(local);game.start();
    const factory=new ActionFactory(),queue=new ActionQueue();new ActionFactoryReg().register(factory,game,local.name);
    const turns=new SoloPlayTurnManager(game,local,queue,undefined,{recordActions(){}});turns.init();
    const actions=new ActionsApi(game as any,factory,queue,local);
    const attacker=local.getOwnedObjects().find(o=>o.name==="VAN")!,alternate=local.getOwnedObjects().find(o=>o.name==="DECOY"),
        defender=bot.getOwnedObjects().find(o=>o.name==="WATCH")!;
    const trace:any[]=[],events:any[]=[];
    const id=(o:any)=>o?.id??null;
    const hp=(o:any)=>o?.healthTrait.getHitPoints()??null;
    const active=()=>attacker.invulnerableTrait.isIronCurtained();
    game.events.subscribe(EventType.SuperWeaponActivate,(e:any)=>{if(e.owner===local)events.push({kind:"activate",tick:game.currentTick,name:e.rules?.name,cell:[e.atTile.rx,e.atTile.ry]});});
    game.events.subscribe(EventType.WeaponFire,(e:any)=>{if(e.gameObject&&[attacker,alternate,defender].includes(e.gameObject))
        events.push({kind:"fire",tick:game.currentTick,source:e.gameObject.id,target:e.gameObject.attackTrait.captureState().currentTargetId,weapon:e.weapon.rules.name,protected:active()});});
    game.events.subscribe(EventType.WarheadDetonate,(e:any)=>{if(e.sourceObject&&[attacker,alternate,defender].includes(e.sourceObject))
        events.push({kind:"impact",tick:game.currentTick,source:e.sourceObject.id,cell:[e.centerTile.rx,e.centerTile.ry],protected:active()});});
    game.events.subscribe(EventType.ObjectDestroy,(e:any)=>{if(e.target&&[attacker,alternate,defender].includes(e.target))
        events.push({kind:"destroy",tick:game.currentTick,source:e.target.id,killer:e.attackerInfo?.obj?.id??null});});
    const read=()=>({tick:game.currentTick,hash:game.getHash(),prng:game.prng.getHash(),
        active:active(),protection:attacker.invulnerableTrait.captureState(),hp:[hp(attacker),hp(alternate),hp(defender)],
        spawned:[attacker.isSpawned,alternate?.isSpawned??null,defender.isSpawned],
        cells:[[attacker.tile.rx,attacker.tile.ry],alternate?[alternate.tile.rx,alternate.tile.ry]:null,[defender.tile.rx,defender.tile.ry]],
        target:defender.attackTrait.captureState().currentTargetId,retaliate:defender.attackTrait.captureState().retaliateTargetId,
        tasks:defender.unitOrderTrait.getTasks().map((t:any)=>t.constructor.name),events:events.slice()});
    const step=()=>{turns.doGameTurn(game.currentTick*turns.getTurnMillis());trace.push(read());};
    try{
        const actionWitness:any[]=[];
        const activate=()=>{actionWitness.push({kind:"activate",tick:game.currentTick});actions.activateSuperWeapon("IRON",{rx:attacker.tile.rx,ry:attacker.tile.ry});};
        const challenge=(u:any)=>{actionWitness.push({kind:"attack",tick:game.currentTick,id:u.id});actions.orderUnits([u.id],OrderType.Attack,defender.id);};
        const until=(predicate:()=>boolean,label:string,max=180)=>{
            for(let i=0;i<max&&!predicate();i++)step();
            if(!predicate())throw Error(label+" "+JSON.stringify(read()));
        };
        if(c.protect&&!c.retreat)activate();
        step();
        const first=read();
        challenge(attacker);
        if(c.retreat){
            until(()=>defender.attackTrait.captureState().currentTargetId===attacker.id&&events.some(e=>e.kind==="impact"&&e.source===defender.id),"No initial attacker acquisition");
            if(c.protect)activate();
            actionWitness.push({kind:"retreat",tick:game.currentTick,id:attacker.id,cell:[17,24]});
            actions.orderUnits([attacker.id],OrderType.Move,17,24);
            challenge(alternate);
            until(()=>defender.attackTrait.captureState().currentTargetId===alternate.id,"No genuine alternate acquisition");
            until(()=>attacker.tile.rx===17&&attacker.tile.ry===24,"No genuine retreat");
            challenge(attacker);
            while(game.currentTick<210)step();
        }else{
            if(alternate)challenge(alternate);
            while(game.currentTick<90)step();
        }
        return {case:c.name,ids:{attacker:id(attacker),alternate:id(alternate),defender:id(defender)},
            owners:{attacker:attacker.owner.name,defender:defender.owner.name,ai:defender.owner.isAi,human:!attacker.owner.isAi},
            first,trace,events,actionWitness,end:read()};
    }finally{turns.dispose();game.dispose();}
}
