import { IniFile } from "@/data/IniFile";
import { MapFile } from "@/data/MapFile";
import { TerrainType } from "@/engine/type/TerrainType";
import { GameFactory } from "@/game/GameFactory";
import { GameModes } from "@/game/ini/GameModes";
import { OrderType } from "@/game/order/OrderType";
import { EventType } from "@/game/event/EventType";
import { ActionFactory } from "@/game/action/ActionFactory";
import { ActionFactoryReg } from "@/game/action/ActionFactoryReg";
import { ActionQueue } from "@/game/action/ActionQueue";
import { ActionsApi } from "@/game/api/ActionsApi";
import { SoloPlayTurnManager } from "@/network/gamestate/SoloPlayTurnManager";
import { BoxedVar } from "@/util/BoxedVar";
import type { NpatchEdition } from "@/extensions/npatch/Edition";
import { rules, art, solidOverlayPack } from "./AuthoredRelayContent";

export type PrismCase = "retained-base"|"retained-mod"|"late-override"|"map-override"|"explicit-zero"|"unset"|"no-provider"|"ares-override"|"boundary"|"out-of-range";
export type PrismInput = { edition:NpatchEdition, kind:PrismCase };

// Author independent General sections. GameFactory, not this fixture, overlays
// mod, additional files (in order), then map on the base game rules.
export function runPrismPercentage({ edition, kind }:PrismInput) {
    const key=(value?:number)=>value===undefined?"":`PrismSupportModifier=${value}%`;
    const providerX=kind==="boundary"?18:kind==="out-of-range"?17:21;
    const base=rules.clone().mergeWith(new IniFile(`[General]
PrismType=BEACON
PrismSupportMax=3
PrismSupportDelay=20
PrismSupportDuration=6
${key(kind==="unset"?undefined:150)}
[BuildingTypes]
1=BEACON
2=GAUGE
[BEACON]
Strength=300
Cost=100
Armor=steel
Sight=10
Owner=Indigo,Ochre
Primary=SampleRay
CanPassiveAquire=no
CanRetaliate=no
${kind==="ares-override"?"PrismForwarding.SupportModifier=60%":""}
[GAUGE]
Strength=1000
Armor=steel
Sight=1
Owner=Indigo,Ochre
Cost=0
[SampleRay]
Damage=40
ROF=80
Range=3
Speed=100
Projectile=SampleInstant
Warhead=DAMAGE
[SampleInstant]
Inviso=yes
AG=yes
AA=no`));
    const mod=new IniFile(`[General]\nPrismSupportDelay=25\n${key(kind==="retained-mod"||kind==="late-override"||kind==="map-override"?125:undefined)}`);
    const modeLayer=new IniFile("[General]\nPrismSupportHeight=37");
    const scenarioLayer=new IniFile(`[General]\nPrismSupportDelay=31\n${key(kind==="late-override"||kind==="map-override"?75:kind==="explicit-zero"?0:undefined)}`);
    const map=new MapFile().fromString(`[Basic]
Name=Authored three-layer prism measurement
MultiplayerOnly=yes
[Map]
Size=0,0,24,24
LocalSize=2,3,19,18
Theater=SNOW
[General]
PrismSupportDuration=9
${key(kind==="map-override"?200:undefined)}
[IsoMapPack5]
[OverlayPack]
1=${solidOverlayPack(255)}
[OverlayDataPack]
1=${solidOverlayPack(0)}
[Waypoints]
0=19019
1=26026
[Structures]
0=Blue,BEACON,256,22,22,0,None,0,0,1,Guard,0,0,0,0,0
1=Amber,GAUGE,256,25,22,0,None,0,0,1,Guard,0,0,0,0,0
${kind==="no-provider"?"":`2=Blue,BEACON,256,${providerX},22,0,None,0,0,1,Guard,0,0,0,0,0`}`);
    const graphics=art.clone().mergeWith(new IniFile("[BEACON]\nFoundation=1x1\n[GAUGE]\nFoundation=1x1"));
    const terrain={getTileImage:()=>({terrainType:TerrainType.Clear,rampType:0,height:0}),isCliffTile:()=>false,isHighBridgeBoundaryTile:()=>false};
    const registry=new GameModes(new IniFile("[Battle]\n0=Battle,Layered Prism,local.ini,standard,yes"),()=>base);
    const humanPlayers=["Blue","Amber"].map((name,i)=>({name,countryId:i,colorId:i,startPos:i,teamId:i}));
    const game=GameFactory.create(map,terrain,base,graphics,new IniFile(),mod,[modeLayer,scenarioLayer],71,1,
        {gameSpeed:5,gameMode:0,credits:1000,unitCount:0,maxSlots:2,shortGame:false,multiEngineer:true,cratesAppear:false,superWeapons:false,humanPlayers,aiPlayers:[]} as any,
        registry,true,{},undefined,new BoxedVar(false),new BoxedVar(-1),undefined,"legacy",edition);
    const player=game.getPlayerByName("Blue");game.init(player);game.start();
    const factory=new ActionFactory(),queue=new ActionQueue();new ActionFactoryReg().register(factory,game,player.name);
    const turns=new SoloPlayTurnManager(game,player,queue,undefined,{recordActions(){}});turns.init();
    const api=new ActionsApi(game as any,factory,queue,player);
    try {
        const subjects=game.world.getAllObjects();
        const at=(x:number)=>subjects.find(o=>o.tile.rx===x&&o.tile.ry===22) as any;
        const master=at(22),provider=at(providerX),target=at(25);
        const prism=game.rules.general.prism;
        const beams:Array<{tick:number,source:number,target:number,rof:number}>=[];
        game.events.subscribe(EventType.PrismSupportBeam,(event:any)=>beams.push({tick:game.currentTick,source:event.source.id,target:event.target.id,rof:event.profile.rof}));
        const step=()=>turns.doGameTurn(game.currentTick*turns.getTurnMillis());
        const initial=target.healthTrait.getHitPoints();
        for(let i=0;i<12;i++)step();
        const pre={hp:target.healthTrait.getHitPoints(),beams:beams.length,tick:game.currentTick};
        api.orderUnits([master.id],OrderType.Attack,target.id);
        for(let i=0;i<120 && target.healthTrait.getHitPoints()===initial;i++)step();
        const first={hp:target.healthTrait.getHitPoints(),tick:game.currentTick};
        api.orderUnits([master.id],OrderType.Stop);
        for(let i=0;i<90;i++)step();
        return {initial,pre,first,settled:target.healthTrait.getHitPoints(),master:master.id,provider:provider?.id??null,target:target.id,
            edgeModifier:provider?.rules.prismForwarding.supportModifier??null,
            baseDamage:master.primaryWeapon.rules.damage,modifier:prism.supportModifier,height:prism.supportHeight,
            duration:prism.supportDuration,delay:prism.supportDelay,beams};
    } finally {turns.dispose();game.dispose();}
}
