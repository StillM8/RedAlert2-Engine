import { IniFile } from "@/data/IniFile";
import { MapFile } from "@/data/MapFile";
import { TerrainType } from "@/engine/type/TerrainType";
import { PointerType } from "@/engine/type/PointerType";
import { GameFactory } from "@/game/GameFactory";
import { ActionFactory } from "@/game/action/ActionFactory";
import { ActionFactoryReg } from "@/game/action/ActionFactoryReg";
import { ActionQueue } from "@/game/action/ActionQueue";
import { ActionsApi } from "@/game/api/ActionsApi";
import { OrderType } from "@/game/order/OrderType";
import { GameModes } from "@/game/ini/GameModes";
import { SoloPlayTurnManager } from "@/network/gamestate/SoloPlayTurnManager";
import { BoxedVar } from "@/util/BoxedVar";
import { EventDispatcher } from "@/util/event";
import { SellMode } from "@/gui/screen/game/worldInteraction/SellMode";
import { rules, art, solidOverlayPack } from "./AuthoredRelayContent";
import type { PhobosEdition } from "@/extensions/phobos/MissionVariables";
import { SoundHandler } from "@/gui/screen/game/SoundHandler";
import { EventType } from "@/game/event/EventType";
import { Sound } from "@/engine/sound/Sound";
import { SoundKey } from "@/engine/sound/SoundKey";
import { ChannelType } from "@/engine/sound/ChannelType";

function runDockSale(depotTags="",unitTags="",generalTags="",forceOrder=false, presentation?: { edition: PhobosEdition; building?:boolean; globalSound?:string }) {
    const cfg=rules.clone(), ar=art.clone();
    cfg.mergeWith(new IniFile(`[General]
RefundPercent=50%
RepairRate=1
RepairStep=1
${generalTags}
[AudioVisual]
${presentation?.globalSound?"SellSound="+presentation.globalSound:""}
[DEPOT]
UnitRepair=yes
NumberOfDocks=1
Cost=750
${depotTags}
[VehicleTypes]
1=MAINTVAN
[MAINTVAN]
Strength=300
Cost=240
TechLevel=1
Owner=Indigo,Ochre
Speed=10
ROT=8
Dock=DEPOT
SpeedType=Track
MovementZone=Normal
Locomotor={4A582741-9839-11d1-B709-00A024DDAFD1}
${unitTags}
[Clear]
Track=100%`));
    ar.mergeWith(new IniFile("[MAINTVAN]\nVoxel=yes\n[DEPOT]\nFoundation=4x3\nDockingOffset0=-768,0,0"));
    const map=new MapFile().fromString(`[Basic]
Name=Depot sale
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
0=Blue,DEPOT,256,21,22,0,None,0,0,1,Guard,0,0,0,0,0
[Units]
0=Blue,MAINTVAN,128,19,23,0,Guard,None,0,0,0,0,0,0`);
    const terrain={getTileImage:()=>({terrainType:TerrainType.Clear,rampType:0,height:0}),isCliffTile:()=>false,isHighBridgeBoundaryTile:()=>false};
    const modes=new GameModes(new IniFile("[Battle]\n0=Battle,Repair stop,fixture.ini,standard,yes"),()=>cfg);
    const players=["Blue","Amber"].map((name,i)=>({name,countryId:i,colorId:i,startPos:i,teamId:i}));
    const game=GameFactory.create(map as any,terrain,cfg,ar,new IniFile(),new IniFile(),[],11,1,
        {gameSpeed:5,gameMode:0,credits:1000,unitCount:0,maxSlots:2,shortGame:false,multiEngineer:true,cratesAppear:false,superWeapons:false,humanPlayers:players,aiPlayers:[]} as any,modes,true,{},undefined,new BoxedVar(false),new BoxedVar(-1),undefined,"legacy","none",presentation?.edition??"none");
    const blue=game.getPlayerByName("Blue");game.init(blue);game.start();
    const van=blue.getOwnedObjects().find(o=>o.name==="MAINTVAN") as any, depot=blue.getOwnedObjects().find(o=>o.name==="DEPOT") as any;
    const factory=new ActionFactory(),queue=new ActionQueue();
    new ActionFactoryReg().register(factory,game,blue.name);
    const turns=new SoloPlayTurnManager(game,blue,queue,undefined,{recordActions(){}});
    turns.init();
    const api=new ActionsApi(game as any,factory,queue,blue);
    const tick=()=>turns.doGameTurn(game.currentTick*turns.getTurnMillis());
    const voices:{owner:string;name:string;channel:string}[]=[];
    const sales:{owner:string;name:string;tick:number}[]=[];
    const handlers:SoundHandler[]=[];
    if(presentation){
        for(const listener of [blue,game.getPlayerByName("Amber")]){
            // Real Sound key resolution, stopping at the symbolic SoundSpec.
            // No files, device, PCM or playback are touched.
            const resolver=new Sound(undefined as any,undefined as any,
                {getSpec:(name:string)=>({name})} as any,game.rules.audioVisual as any,undefined as any);
            const sink={play:(id:string|SoundKey,channel:ChannelType)=>voices.push({
                owner:listener.name,name:resolver.getSoundSpec(id)!.name,channel:ChannelType[channel]})};
            const handler=new SoundHandler(game,{playEffect(){}},{play:(id:string)=>voices.push({owner:listener.name,name:id,channel:"EVA"})},sink,game.events,{}, {},listener);
            handler.init();handlers.push(handler);
        }
        game.events.subscribe(EventType.ObjectSell,(e:any)=>sales.push({owner:e.target.owner.name,name:e.target.name,tick:game.currentTick}));
    }
    const qualify=()=>({voices:voices.slice(),sales:sales.slice(),hash:game.getHash(),tick:game.currentTick});

    const frames=new EventDispatcher<null,number>(); let pointer:PointerType;
    const ui=new SellMode(game,blue,{}, {setPointerType:(p:PointerType)=>{pointer=p;}},{onFrame:frames.asEvent()});
    ui.onExecute.subscribe((object:any)=>api.sellObject(object.id));
    ui.enter();
    const hover=()=>{const h={tile:van.tile,gameObject:van};ui.hover(h,false); frames.dispatch(null,game.currentTick*100); return h;};
    try {
        if(presentation?.building){
            for(let i=0;i<30;i++)tick();
            const credits=blue.credits;
            api.sellObject(depot.id);
            for(let i=0;i<200&&game.world.hasObjectId(depot.id);i++)tick();
            for(let i=0;i<12;i++)tick();
            return {buildingSold:!game.world.hasObjectId(depot.id),refund:blue.credits-credits,...qualify()};
        }
        const beforeUI=hover(); const beforePointer=pointer; ui.execute(beforeUI,false); tick();
        if(!game.world.hasObjectId(van.id))throw Error("Sold before docking");
        api.orderUnits([van.id],OrderType.Dock,depot.id);
        for(let i=0;i<800 && !depot.dockTrait.isDocked(van);i++)tick();
        if(!depot.dockTrait.isDocked(van))throw Error("Ordinary docking order failed: "+JSON.stringify({tile:[van.tile.rx,van.tile.ry],dock:[depot.dockTrait.getDockTile(0).rx,depot.dockTrait.getDockTile(0).ry],hp:van.healthTrait.health}));
        const dockTile=depot.dockTrait.getDockTile(0), atRealDock=van.tile===dockTile;
        const h=hover(), afterPointer=pointer, credits=blue.credits;
        if(forceOrder) api.sellObject(van.id); else ui.execute(h,false);
        for(let i=0;i<12;i++)tick();
        return {beforeDenied:beforePointer===PointerType.NoSell,afterAllowed:afterPointer===PointerType.SellMini,
            sold:!game.world.hasObjectId(van.id),refund:blue.credits-credits,depotRemains:game.world.hasObjectId(depot.id),
            slotFreed:!depot.dockTrait.isDocked(van),atRealDock,...(presentation?qualify():{})};
    } finally {for(const handler of handlers)handler.dispose();ui.cancel();ui.dispose();turns.dispose();game.dispose();}
}

export function dockSaleSkirmish(depotTags="",unitTags="",generalTags="",forceOrder=false) {
    return runDockSale(depotTags,unitTags,generalTags,forceOrder) as {
        beforeDenied:boolean;afterAllowed:boolean;sold:boolean;refund:number;depotRemains:boolean;slotFreed:boolean;atRealDock:boolean;
    };
}
export const phobosSaleCases=["building","vehicle","default-building","default-vehicle","blocked","stock","stock-building"] as const;
export type PhobosSaleCase=typeof phobosSaleCases[number];
export function phobosSaleSkirmish(mode:PhobosSaleCase) {
    const building=mode.endsWith("building"),custom=!mode.startsWith("default"),
        tags=custom?"EVA.Sold=EVA_AuthoredSale\nSellSound=AuthoredSaleSound":"";
    return runDockSale((building?tags:"")+(mode==="blocked"?"\nUnitSell=no":""),building?"":tags,"",false,
        {edition:mode.startsWith("stock")?"none":"0.4.0.2",building,globalSound:"AuthoredDefaultSale"});
}
