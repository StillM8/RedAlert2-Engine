import * as THREE from "three";
import {IniFile} from "@/data/IniFile";
import {MapFile} from "@/data/MapFile";
import {Palette} from "@/data/Palette";
import {ShpFile} from "@/data/ShpFile";
import {ShpImage} from "@/data/ShpImage";
import {TerrainType} from "@/engine/type/TerrainType";
import {ObjectType} from "@/engine/type/ObjectType";
import {GameFactory} from "@/game/GameFactory";
import {GameModes} from "@/game/ini/GameModes";
import {ActionsApi} from "@/game/api/ActionsApi";
import {ActionFactory} from "@/game/action/ActionFactory";
import {ActionFactoryReg} from "@/game/action/ActionFactoryReg";
import {ActionQueue} from "@/game/action/ActionQueue";
import {SoloPlayTurnManager} from "@/network/gamestate/SoloPlayTurnManager";
import {EventType} from "@/game/event/EventType";
import {OrderType} from "@/game/order/OrderType";
import {FactoryType} from "@/game/rules/TechnoRules";
import {QueueType} from "@/game/player/production/ProductionQueue";
import {CombatantUi} from "@/gui/screen/game/CombatantUi";
import {CombatantSidebarModel} from "@/gui/screen/game/component/hud/viewmodel/CombatantSidebarModel";
import {SidebarCard} from "@/gui/screen/game/component/hud/SidebarCard";
import {UiObjectSprite} from "@/gui/UiObjectSprite";
import {BoxedVar} from "@/util/BoxedVar";
import {EventDispatcher} from "@/util/event";
import {CompositeDisposable} from "@/util/disposable/CompositeDisposable";
import {rules,art,solidOverlayPack} from "./AuthoredRelayContent";

const types=["LANDPLAIN","LANDRANK","SEAPLAIN","SEARANK"] as const;
export function runNavalCameoAfterSpy(stock=false,explicitNaval=false) {
    const cfg=rules.clone().mergeWith(new IniFile(`[General]
BuildSpeed=0.15
VeteranRatio=1
VeteranCap=2
[Indigo]
VeteranUnits=LANDRANK,SEARANK
[Ochre]
VeteranUnits=SEARANK
[BuildingTypes]
1=GARAGE
2=SHIPYARD
[DEPOT]
ConstructionYard=yes
Factory=BuildingType
BaseNormal=yes
Power=100
TechLevel=-1
[GARAGE]
Factory=UnitType
WeaponsFactory=yes
Spyable=yes
${explicitNaval?"SpyEffect.Custom=yes\nSpyEffect.VehicleVeterancy=yes\nSpyEffect.NavalVeterancy=yes":""}
Strength=300
Owner=Indigo,Ochre
Power=0
Sight=10
[SHIPYARD]
Factory=UnitType
Naval=yes
WaterBound=yes
Strength=300
Owner=Indigo,Ochre
Power=0
Sight=10
[VehicleTypes]
${types.map((n,i)=>`${i+1}=${n}`).join("\n")}
[InfantryTypes]
1=OPERATIVE
[OPERATIVE]
Owner=Indigo,Ochre
Strength=100
Cost=120
Speed=6
Sight=12
MovementZone=Infantry
Locomotor={4A582744-9839-11d1-B709-00A024DDAFD1}
Agent=yes
Infiltrate=yes
Selectable=yes
CanPassiveAquire=no
CanRetaliate=no
${types.map((name,i)=>`[${name}]
Owner=Indigo,Ochre
Strength=100
Cost=75
TechLevel=1
Prerequisite=${i<2?"GARAGE":"SHIPYARD"}
Speed=6
Sight=10
ROT=12
Trainable=yes
Naval=${i<2?"no":"yes"}
MovementZone=${i<2?"Normal":"Water"}
SpeedType=${i<2?"Track":"Float"}
Locomotor={4A582741-9839-11d1-B709-00A024DDAFD1}
CanPassiveAquire=no
CanRetaliate=no
Selectable=yes`).join("\n")}
[Clear]
Track=100%
Foot=100%
Float=0%
[Water]
Track=0%
Foot=0%
Float=100%`));
    const graphics=art.clone().mergeWith(new IniFile(`[GARAGE]
Foundation=1x1
[SHIPYARD]
Foundation=1x1
[OPERATIVE]
${types.map(n=>`[${n}]\nVoxel=yes\nCameo=${n}BASE\nAltCameo=${n}ALT`).join("\n")}`));
    const map=new MapFile().fromString(`[Basic]
Name=Authored separated factory cameos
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
1=26030
[Structures]
0=Blue,DEPOT,256,18,19,0,None,0,0,1,Guard,0,0,0,0,0
1=Blue,GARAGE,256,22,21,0,None,0,0,1,Guard,0,0,0,0,0
2=Blue,SHIPYARD,256,24,27,0,None,0,0,1,Guard,0,0,0,0,0
3=Amber,DEPOT,256,30,26,0,None,0,0,1,Guard,0,0,0,0,0
4=Amber,GARAGE,256,29,24,0,None,0,0,1,Guard,0,0,0,0,0
5=Amber,SHIPYARD,256,29,28,0,None,0,0,1,Guard,0,0,0,0,0
[Infantry]
0=Blue,OPERATIVE,256,28,24,1,Guard,0,None,0,0,0,0,0
`);
    for(const t of map.tiles)if(t&&t.ry>=27)t.tileNum=1;
    const terrain={getTileImage:(n:number)=>({terrainType:n===1?TerrainType.Water:TerrainType.Clear,rampType:0,height:0}),
        isCliffTile:()=>false,isHighBridgeBoundaryTile:()=>false};
    const modes=new GameModes(new IniFile("[Battle]\n0=Battle,Authored cameo,fixture.ini,standard,yes"),()=>cfg);
    const game=GameFactory.create(map as any,terrain,cfg,graphics,new IniFile(),new IniFile(),[],71,1,
        {gameSpeed:5,gameMode:0,credits:2000,unitCount:0,maxSlots:2,shortGame:false,multiEngineer:true,cratesAppear:false,superWeapons:false,
            humanPlayers:["Blue","Amber"].map((name,i)=>({name,countryId:i,colorId:i,startPos:i,teamId:i})),aiPlayers:[]} as any,
        modes,true,{},undefined,new BoxedVar(false),new BoxedVar(-1),undefined,"ares-authored",stock?"none":"extended-169");
    const local=game.getPlayerByName("Blue"),enemy=game.getPlayerByName("Amber");
    game.init(local);game.start();
    const factory=new ActionFactory(),queue=new ActionQueue();
    new ActionFactoryReg().register(factory,game,local.name);
    const turns=new SoloPlayTurnManager(game,local,queue,undefined,{recordActions(){}});turns.init();
    const actions=new ActionsApi(game as any,factory,queue,local);
    const model=new CombatantSidebarModel(local,game),enemyModel=new CombatantSidebarModel(enemy,game);
    const createUi=(player:any,sidebarModel:CombatantSidebarModel)=>{
        // Initialize the real UI's production/infiltration subscriptions.
        // Only unrelated renderer and sound ports are inert; no audio invocation.
        const ui=Object.assign(Object.create(CombatantUi.prototype),{player,game,sidebarModel,
            disposables:new CompositeDisposable(),renderer:{onFrame:new EventDispatcher()},soundHandler:{}});
        ui.initGameEventListeners();return ui as CombatantUi;
    };
    const ui=createUi(local,model),enemyUi=createUi(enemy,enemyModel);
    const shp=new ShpFile(),palette=new Palette(new Uint8Array(768).map((_,i)=>(i*11+13)%64));
    shp.width=60;shp.height=48;shp.filename="authored-naval-cameo-frames.shp";
    const frames=types.flatMap(n=>[n.toLowerCase()+"base.shp",n.toLowerCase()+"alt.shp"]);
    for(let i=0;i<frames.length;i++)shp.images.push(new ShpImage(new Uint8Array(60*48).fill(i+1),60,48));
    shp.numImages=shp.images.length;
    const card=Object.create(SidebarCard.prototype) as SidebarCard;
    (card as any).props={cameoNameToIdMap:new Map(frames.map((n,i)=>[n,i])),cameoPalettes:new Map([["cameo.pal",palette]]),cameoPalette:palette};
    const sprite=UiObjectSprite.fromShpFile(shp,palette,new THREE.OrthographicCamera(-60,60,48,-48,.01,100),false);
    const browser=typeof document!=="undefined";
    if(browser)sprite.create3DObject();
    const read=(player:any,sidebar:CombatantSidebarModel)=>{
        const hash=game.getHash();
        const images=types.map((name,i)=>{
            const item=sidebar.tabs.flatMap(tab=>tab.items).find(it=>it.target.rules.name===name);
            if(!item)throw Error("Missing real available item "+name);
            card.updateCameo(item,sprite);
            const frame=sprite.getFrame();
            return {name,cameo:item.cameo,queue:player.production.getQueueForObject(item.target.rules).type,frame,
                pixel:shp.getImage(frame).imageData[0],alternate:frame===2*i+1,mesh:browser&&!!sprite.get3DObject(),visible:sprite.isVisible()};
        });
        if(game.getHash()!==hash)throw Error("Reading cameo changed world");
        return {images,flags:[FactoryType.UnitType,FactoryType.NavalUnitType].map(t=>player.production.hasVeteranType(t)),
            country:player.country.cameoSelection.veteranUnits};
    };
    const readBoth=()=>({local:read(local,model),enemy:read(enemy,enemyModel)});
    const step=(n=1)=>{
        while(n-->0){
            const count=births.length;
            turns.doGameTurn(game.currentTick*turns.getTurnMillis());
            for(const birth of births.slice(count)){
                const actual=[...local.buildings].find(f=>f.factoryTrait?.deliveringUnit?.id===birth.id);
                birth.deliveringFactoryId=actual?.id??null;
            }
        }
    };
    const wait=(p:()=>boolean)=>{for(let i=0;i<1800&&!p();i++)step();if(!p())throw Error("Actual action timeout "+JSON.stringify(births));};
    const births:{name:string;id:number;rank:number;value:number;terrain:TerrainType;factoryId:number;deliveringFactoryId:number|null;owner:string;paid:boolean}[]=[];
    game.events.subscribe(EventType.FactoryProduceUnit,(e:any)=>{
        if(e.target.owner!==local||!types.includes(e.target.name))return;
        const category=local.production.getFactoryTypeForQueueType(local.production.getQueueTypeForObject(e.target.rules));
        births.push({name:e.target.name,id:e.target.id,rank:e.target.veteranLevel,value:e.target.purchaseValue,
            terrain:e.target.tile.terrainType,factoryId:local.production.getPrimaryFactory(category).id,deliveringFactoryId:null,owner:e.target.owner.name,paid:e.paid});
    });
    const own=(name:string)=>local.getOwnedObjects().find(o=>o.name===name)!;
    const spy=own("OPERATIVE"),target=enemy.getOwnedObjects().find(o=>o.name==="GARAGE")!;
    let notice:any=null,noticeCount=0;
    // Subscribe AFTER actual UI listeners; read the refreshed model, without
    // invoking updateAvailableObjects manually.
    game.events.subscribe(EventType.BuildingInfiltration,(e:any)=>{
        if(e.source===spy&&e.target===target){noticeCount++;notice={tick:game.currentTick,source:e.source.id,target:e.target.id,
            sourceOwner:e.source.owner.name,targetOwner:e.target.owner.name,read:readBoth()};}
    });
    const buy=(phase:number)=>{
        const start=births.length;
        for(const [i,name] of types.entries()){
            const naval=i>=2,queue=naval?QueueType.Ships:QueueType.Vehicles;
            actions.queueForProduction(queue,ObjectType.Vehicle,name,1);
            const host=own(naval?"SHIPYARD":"GARAGE");
            wait(()=>births.length>start+i&&!host.factoryTrait.deliveringUnit);
            const unit=local.getOwnedObjects().find(o=>o.id===births[start+i].id)!;
            const [x,y]=naval?[25+i+phase*2,29]:[24+i+phase*2,22];
            actions.orderUnits([unit.id],OrderType.Move,x,y);
            wait(()=>unit.tile.rx===x&&unit.tile.ry===y);
        }
        return births.slice(start);
    };
    try{
        step(45);
        const initial=readBoth(),creditStart=local.credits,pre=buy(0),beforeSpy=readBoth();
        const factoryIds=[own("GARAGE").id,own("SHIPYARD").id];
        actions.orderUnits([spy.id],OrderType.Occupy,target.id);
        wait(()=>!spy.isSpawned&&!!notice);
        const afterSpy=readBoth(),post=buy(1),final=readBoth();
        return {stock,explicitNaval,browser,initial,beforeSpy,notice,noticeCount,afterSpy,final,pre,post,paid:creditStart-local.credits,
            factoryIds,spyId:spy.id,targetId:target.id,targetOwner:target.owner.name,targetAlive:!target.isDestroyed,
            hash:game.getHash()};
    }finally{sprite.destroy();ui.dispose();enemyUi.dispose();turns.dispose();game.dispose();}
}
