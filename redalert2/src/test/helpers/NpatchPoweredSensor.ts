import {IniFile} from "@/data/IniFile";
import {MapFile} from "@/data/MapFile";
import {ObjectType} from "@/engine/type/ObjectType";
import {EventType} from "@/game/event/EventType";
import {OrderType} from "@/game/order/OrderType";
import {ActionsApi} from "@/game/api/ActionsApi";
import {ActionFactory} from "@/game/action/ActionFactory";
import {ActionFactoryReg} from "@/game/action/ActionFactoryReg";
import {ActionQueue} from "@/game/action/ActionQueue";
import {SoloPlayTurnManager} from "@/network/gamestate/SoloPlayTurnManager";
import {QueueStatus,QueueType} from "@/game/player/production/ProductionQueue";
import {startAuthoredNpatchSkirmish} from "./AuthoredNpatchSkirmish";
import {rules,art,solidOverlayPack} from "./AuthoredRelayContent";
import {captureExtensionState,restoreExtensionState} from "@/game/state/ExtensionStateSnapshot";
import type {NpatchEdition} from "@/extensions/npatch/Edition";
export interface SensorOptions {
    edition?:NpatchEdition; powered?:boolean; array?:boolean;
    zeroDrain?:boolean;
}
export function startPoweredSensor({edition="extended-169",powered=true,array=true,zeroDrain=false}:SensorOptions={}){
    const cfg=rules.clone(),graphics=art.clone();
    cfg.mergeWith(new IniFile(`[General]
CloakDelay=0.025
BuildSpeed=0.01
RefundPercent=50%
[BuildingTypes]
1=SENSOR
2=POWERBOX
[DEPOT]
ConstructionYard=yes
Factory=BuildingType
BaseNormal=yes
Sight=12
Power=${zeroDrain?-100:0}
TechLevel=-1
[SENSOR]
Strength=200
Owner=Indigo,Ochre
Power=${zeroDrain?0:-100}
Powered=${powered?"yes":"no"}
SensorArray=${array?"yes":"no"}
SensorsSight=4
SensorArray.Warn=no
Sight=8
Cost=100
[POWERBOX]
Strength=200
Owner=Indigo,Ochre
Power=200
Cost=100
TechLevel=1
Adjacent=8
BuildCat=Power
BaseNormal=yes
[VAN]
Strength=100
Speed=8
ROT=8
Cloakable=yes
SpeedType=Track
Sight=5
[Clear]
Track=100%
Wheel=100%`));
    graphics.mergeWith(new IniFile("[SENSOR]\nFoundation=1x1\n[POWERBOX]\nFoundation=1x1"));
    const map=new MapFile().fromString(`[Basic]
Name=Authored powered array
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
0=Blue,DEPOT,256,20,19,0,None,0,0,1,Guard,0,0,0,0,0
1=Blue,SENSOR,256,23,23,0,None,0,0,1,Guard,0,0,0,0,0
2=Blue,POWERBOX,256,20,20,0,None,0,0,1,Guard,0,0,0,0,0
3=Amber,DEPOT,256,30,26,0,None,0,0,1,Guard,0,0,0,0,0
[Units]
0=Amber,VAN,256,29,24,0,Guard,None,0,0,0,0,0,0
1=Blue,VAN,256,22,25,0,Guard,None,0,0,0,0,0,0
`);
    const {game,local:blue,actions,turns}=startAuthoredNpatchSkirmish(cfg,map,edition,graphics);
    const amber=game.getPlayerByName("Amber"),af=new ActionFactory(),aq=new ActionQueue();
    new ActionFactoryReg().register(af,game,amber.name);
    const at=new SoloPlayTurnManager(game,amber,aq,undefined,{recordActions(){}});at.init();
    const aa=new ActionsApi(game as any,af,aq,amber);
    let active=turns;
    const sensor=blue.getOwnedObjects().find(o=>o.name==="SENSOR")!;
    const van=amber.getOwnedObjects().find(o=>o.name==="VAN")!,friend=blue.getOwnedObjects().find(o=>o.name==="VAN")!;
    const eventTrace:any[]=[];
    game.events.subscribe(EventType.ObjectCloakChange,(e:any)=>{
        if(e.target===van)eventTrace.push({tick:game.currentTick,cloaked:van.cloakableTrait.isCloaked(),at:[van.tile.rx,van.tile.ry]});
    });
    const tick=()=>active.doGameTurn(game.currentTick*active.getTurnMillis());
    const step=(n=1)=>{while(n-->0)tick();};
    const wait=(pred:()=>boolean,max=800)=>{for(let i=0;i<max&&!pred();i++)tick();if(!pred())throw Error("Sensor authored wait did not complete");};
    const read=()=>({tick:game.currentTick,at:[van.tile.rx,van.tile.ry],id:van.id,hp:van.healthTrait.getHitPoints(),cloaked:van.cloakableTrait.isCloaked(),
        friendly:friend.cloakableTrait.isCloaked(),low:blue.powerTrait.isLowPower(),power:blue.powerTrait.power,drain:blue.powerTrait.drain,
        detectorPowered: sensor.poweredTrait?.isPoweredOn(), credits:blue.credits,events:eventTrace.slice()});
    const move=(x:number,y:number)=>{
        active=at;aa.orderUnits([van.id],OrderType.Move,x,y);wait(()=>van.tile.rx===x&&van.tile.ry===y);step(50);
    };
    const losePower=()=>{
        active=turns;const source=blue.getOwnedObjects().find(o=>o.name==="POWERBOX")!;
        actions.sellBuilding(source.id);wait(()=>!game.world.hasObjectId(source.id));step(50);
    };
    const startRestorePower=()=>{
        active=turns;actions.queueForProduction(QueueType.Structures,ObjectType.Building,"POWERBOX",1);
        const q=blue.production.getQueue(QueueType.Structures);wait(()=>q.status===QueueStatus.Ready);
    };
    const placePower=()=>{
        active=turns;actions.placeBuilding("POWERBOX",20,20);
    };
    const reachLow=()=>{
        step(60);move(25,23);losePower();move(29,24);move(25,23);active=turns;
    };
    return {game,read,step,move,losePower,startRestorePower,placePower,reachLow,waitForPower:()=>wait(()=>!blue.powerTrait.isLowPower()),dispose(){at.dispose();turns.dispose();game.dispose();}};
}
export function runPoweredSensor(o:SensorOptions={}){
    const g=startPoweredSensor(o);
    try{
        g.step(60);const outside=g.read();
        g.move(25,23);const entry=g.read();
        g.losePower();const low=g.read();
        g.move(29,24);g.move(25,23);const lowReentry=g.read();
        g.startRestorePower();const ready=g.read();
        g.placePower();g.waitForPower();const restored=g.read();
        g.step(60);const recovered=g.read();
        g.move(29,24);const left=g.read();
        return {outside,entry,low,lowReentry,ready,restored,recovered,left};
    }finally{g.dispose();}
}

export function rebindPoweredSensor(zeroDrain=false){
    const a=startPoweredSensor({zeroDrain}),b=startPoweredSensor({zeroDrain});
    try {
        for(const g of [a,b])g.reachLow();
        const pre=a.read(),state=JSON.parse(JSON.stringify(captureExtensionState(a.game)));
        restoreExtensionState(b.game,state,{strict:true,superWeaponWorld:b.game});
        let equal=JSON.stringify(a.read())===JSON.stringify(b.read())&&a.game.getHash()===b.game.getHash(),compared=0;
        for(const g of [a,b])g.startRestorePower();
        for(const g of [a,b])g.placePower();
        for(let i=0;i<70;i++){
            a.step();b.step();compared++;
            if(a.game.getHash()!==b.game.getHash()||JSON.stringify(a.read())!==JSON.stringify(b.read()))equal=false;
        }
        return {pre,post:a.read(),equal,compared};
    }finally{a.dispose();b.dispose();}
}
