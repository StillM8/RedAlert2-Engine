import { IniFile } from "@/data/IniFile";
import { MapFile } from "@/data/MapFile";
import { OrderType } from "@/game/order/OrderType";
import { EventType } from "@/game/event/EventType";
import { ActionFactory } from "@/game/action/ActionFactory";
import { ActionFactoryReg } from "@/game/action/ActionFactoryReg";
import { ActionQueue } from "@/game/action/ActionQueue";
import { ActionsApi } from "@/game/api/ActionsApi";
import { SoloPlayTurnManager } from "@/network/gamestate/SoloPlayTurnManager";
import { art,rules,solidOverlayPack } from "./AuthoredRelayContent";
import { startAuthoredNpatchSkirmish } from "./AuthoredNpatchSkirmish";

export const spotlightDistanceCases=["default-edge35","default-far35","default-edge66","default-far66","explicit-768","explicit-767","explicit-1023","short-5","negative","zero","behind","stock","off","reentry","fractional-reentry"] as const;
type Mode=typeof spotlightDistanceCases[number];
export function spotlightDistanceSkirmish(mode:Mode) {
    const cfg=rules.clone(),graphics=art.clone();
    const distance=mode==="fractional-reentry"?1100:mode==="explicit-768"?768:mode==="explicit-767"?767:mode==="explicit-1023"?1023:mode==="short-5"?5:mode==="negative"?-1:mode==="zero"?0:undefined;
    const markY=mode.includes("far")||mode.endsWith("reentry")?23:mode==="explicit-768"||mode==="explicit-767"?25:mode==="short-5"||mode==="negative"||mode==="zero"?27:mode==="behind"?30:24;
    const event=mode.endsWith("66")?66:35;
    cfg.mergeWith(new IniFile(`[VehicleTypes]
1=LIGHT
2=MARK
[LIGHT]
Strength=100
Cost=100
Owner=Indigo,Ochre
Sight=1
Speed=5
ROT=15
MovementZone=Normal
SpeedType=Track
Locomotor={4A582741-9839-11d1-B709-00A024DDAFD1}
${mode==="stock"?"":`HasSpotlight=${mode==="off"?"no":"yes"}\nSpotlight.AttachedTo=body`}
${distance===undefined?"":`Spotlight.Distance=${distance}`}
[MARK]
Strength=100
Cost=100
Owner=Indigo,Ochre
Sight=1
Speed=5
ROT=15
MovementZone=Normal
SpeedType=Track
Locomotor={4A582741-9839-11d1-B709-00A024DDAFD1}
[Clear]
Track=100%
Wheel=100%`));
    graphics.mergeWith(new IniFile("[LIGHT]\nVoxel=yes\n[MARK]\nVoxel=yes"));
    const map=new MapFile().fromString(`[Basic]
Name=Authored spotlight lepton reach
MultiplayerOnly=yes
[Map]
Size=0,0,36,36
LocalSize=2,3,31,30
Theater=SNOW
[IsoMapPack5]
[OverlayPack]
1=${solidOverlayPack(255)}
[OverlayDataPack]
1=${solidOverlayPack(0)}
[Waypoints]
0=25017
1=38037
[Structures]
0=Blue,DEPOT,256,19,30,0,None,0,0,1,Guard,0,0,0,0,0
1=Amber,DEPOT,256,36,32,0,None,0,0,1,Guard,0,0,0,0,0
[Units]
0=Blue,LIGHT,256,26,28,0,Guard,SPOTTAG,0,0,0,0,0,0
1=Amber,MARK,256,26,${markY},0,Guard,None,0,0,0,0,0,0
[VariableNames]
77=Found target,0
[Tags]
SPOTTAG=0,Spotlight event,SPOT
[Triggers]
SPOT=Blue,<none>,Spotlight event,0,1,1,1,0
[Events]
SPOT=1,${event},0,0
[Actions]
SPOT=1,56,0,77,0,0,0,0,0`);
    const {game,local:blue,turns:blueTurns}=startAuthoredNpatchSkirmish(cfg,map,"none",graphics);
    const amber=game.getPlayerByName("Amber"),light=blue.getOwnedObjects().find(o=>o.name==="LIGHT") as any,mark=amber.getOwnedObjects().find(o=>o.name==="MARK") as any;
    const factory=new ActionFactory(),queue=new ActionQueue();new ActionFactoryReg().register(factory,game,amber.name);
    const amberTurns=new SoloPlayTurnManager(game,amber,queue,undefined,{recordActions(){}});amberTurns.init();
    const amberApi=new ActionsApi(game as any,factory,queue,amber);
    const finds:Array<{tick:number;source:number;enemy:number;distance:number}>=[];
    const distanceNow=()=>Math.hypot(light.position.worldPosition.x-mark.position.worldPosition.x,light.position.worldPosition.z-mark.position.worldPosition.z);
    const unsub=game.events.subscribe(EventType.AresSpotlightDiscovery,(e:any)=>{
        if(e.target===light&&e.enemy===mark)finds.push({tick:game.currentTick,source:e.target.id,enemy:e.enemy.id,distance:distanceNow()});
    });
    const tick=(other=false)=>{const turns=other?amberTurns:blueTurns;turns.doGameTurn(game.currentTick*turns.getTurnMillis());};
    const step=(n:number,other=false)=>{while(n-->0)tick(other);};
    const read=()=>({tick:game.currentTick,tile:[mark.tile.rx,mark.tile.ry],distance:distanceNow(),facing:light.direction,
        trait:!!light.aresSpotlightTrait,configured:light.rules.aresSpotlight?.distance??null,
        found:light.aresSpotlightTrait?.captureState().found.includes(mark.id)??false,
        discoveries:finds.length,trigger:game.triggers.getLocalVariable("77"),
        shrouded:game.mapShroudTrait.getPlayerShroud(blue).isShrouded(mark.tile)});
    const move=(y:number)=>{amberApi.orderUnits([mark.id],OrderType.Move,26,y);step(90,true);return read();};
    try{
        const initial=read();step(15);const stationary=read();
        const result:any={initial,stationary,finds,event};
        if(mode.endsWith("reentry")){
            result.entered=move(24);result.still=move(24);result.exited=move(22);result.reentered=move(24);
        }
        return result;
    }finally{unsub();amberTurns.dispose();blueTurns.dispose();game.dispose();}
}
