import {Replay} from "@/network/gamestate/Replay";
import {captureWorldState} from "@/game/state/WorldStateSnapshot";
import {captureExtensionState} from "@/game/state/ExtensionStateSnapshot";
import {MapFile} from "@/data/MapFile";
import {TerrainType} from "@/engine/type/TerrainType";
import {GameFactory} from "@/game/GameFactory";
import {GameModes} from "@/game/ini/GameModes";
import {ActionFactory} from "@/game/action/ActionFactory";
import {ActionFactoryReg} from "@/game/action/ActionFactoryReg";
import {ActionQueue} from "@/game/action/ActionQueue";
import {ActionsApi} from "@/game/api/ActionsApi";
import {SoloPlayTurnManager} from "@/network/gamestate/SoloPlayTurnManager";
import {BoxedVar} from "@/util/BoxedVar";
import {rules,art,solidOverlayPack} from "./AuthoredRelayContent";
import {IniFile} from "@/data/IniFile";
import {ObjectType} from "@/engine/type/ObjectType";
import {PointerType} from "@/engine/type/PointerType";
import {OrderType} from "@/game/order/OrderType";
import {MoveOrder} from "@/game/order/MoveOrder";
import {QueueType} from "@/game/player/production/ProductionQueue";
import {BuildStatus} from "@/game/gameobject/Building";
import {EventType} from "@/game/event/EventType";
import {campaignLaunchToGameScreenParams} from "@/campaign/CampaignLaunch";
import {createCampaignLaunch} from "@/campaign/CampaignSession";
import {startBranchingCampaign,campaignCatalog} from "./BranchingCampaign";

export interface RedeployConfig {mixedExit?:boolean;stock?:boolean;npatch?:boolean;mapFlag?:string;rulesFlag?:string;legacy?:boolean;action?:number|string;actionOwner?:"Lead"|"Guard";actionDelay?:number;ordinaryOnly?:boolean;secondAction?:number|string;secondDelay?:number;secondOwner?:"Lead"|"Guard";event510?:boolean;skirmish?:boolean;damage?:boolean;}
export function campaignRedeployBattle(cfg:RedeployConfig={},resume?:Replay){
    const overlay=new IniFile(`${cfg.rulesFlag===undefined?"":"[Basic]\nMCVRedeploys="+cfg.rulesFlag+"\n"}
${cfg.event510?"[VariableNames]\n4=GlobalTestCounter,5":""}
[General]
BuildSpeed=${cfg.mixedExit?"0.01":"0.15"}
MaximumQueuedObjects=5
[BuildingTypes]
1=FIELD
2=HUB
[DEPOT]
Strength=3000
[FIELD]
Factory=UnitType
WeaponsFactory=yes
Strength=300
Cost=100
Owner=Indigo,Ochre
Power=100
Sight=12
[HUB]
ConstructionYard=yes
Factory=BuildingType
UndeploysInto=PACKER
Strength=500
Cost=500
Power=100
Owner=Indigo,Ochre
Sight=12
TechLevel=1
[VehicleTypes]
1=PACKER
${cfg.mixedExit?"2=COURIER\n[COURIER]\nStrength=100\nCost=75\nSpeed=7\nROT=8\nTechLevel=1\nOwner=Indigo,Ochre\nPrerequisite=FIELD\nSpeedType=Track\nMovementZone=Normal\nLocomotor={4A582741-9839-11d1-B709-00A024DDAFD1}\nCanPassiveAquire=no":""}
[PACKER]
Strength=500
Cost=500
TechLevel=1
Owner=Indigo,Ochre
Speed=8
ROT=8
Sight=10
Deployer=yes
DeploysInto=HUB
MovementZone=Normal
SpeedType=Track
Locomotor={4A582741-9839-11d1-B709-00A024DDAFD1}
CanPassiveAquire=no
CanRetaliate=no
MoveToShroud=yes
[VAN]
Strength=1000
Primary=Probe
Armor=steel
Sight=12
ROT=15
CanPassiveAquire=no
CanRetaliate=no
[Probe]
Damage=100
ROF=300
Range=12
Projectile=Flash
Warhead=ProbeWH
FireOnce=yes
[Flash]
Inviso=yes
AG=yes
[Warheads]
80=ProbeWH
[ProbeWH]
Verses=100%,100%,100%,100%,100%,100%,100%,100%,100%,100%,100%
AffectsOwner=yes
AffectsAllies=yes
PreventScatter=yes
[Clear]
Track=100%
Wheel=100%`);
    const opts={...campaignLaunchToGameScreenParams(createCampaignLaunch(campaignCatalog.campaigns[0],{difficulty:"hard"})!).gameOpts,mcvRepacks:!!cfg.legacy};
    const graphics=new IniFile((cfg.mixedExit?"[COURIER]\nVoxel=yes\n":"")+"[FIELD]\nFoundation="+(cfg.mixedExit?"1x1":"3x2")+"\n[HUB]\nFoundation=2x2\n[PACKER]\nVoxel=yes");
    function skirmish(){
        const ruleIni=rules.clone().mergeWith(overlay),gameArt=art.clone().mergeWith(graphics);
        const map=new MapFile().fromString(`[Basic]
Name=Authored redeploy skirmish
MultiplayerOnly=yes
${cfg.mapFlag===undefined?"":"MCVRedeploys="+cfg.mapFlag}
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
0=Blue,FIELD,256,23,18,0,None,0,0,1,Guard,0,0,0,0,0
1=Amber,DEPOT,256,29,27,0,None,0,0,1,Guard,0,0,0,0,0
${cfg.damage?"[Units]\n0=Blue,VAN,256,18,22,64,Guard,None,0,-1,0,0,0,-1,None,None,None,0":""}
${cfg.action===undefined?"":"[VariableNames]\n9=RedeployActionFlag,0\n[Tags]\nREDTAG=0,Repack permission,REDEPLOY\n[Triggers]\nREDEPLOY=Blue,<none>,Repack permission,0,1,1,1,0\n[Events]\nREDEPLOY=1,13,0,"+(cfg.actionDelay??20)+"\n[Actions]\nREDEPLOY=2,510,0,0,"+cfg.action+",0,0,0,0,56,0,9,0,0,0,0,0"}
`);
        const terrain={getTileImage:()=>({terrainType:TerrainType.Clear,rampType:0,height:0}),isCliffTile:()=>false,isHighBridgeBoundaryTile:()=>false};
        const modes=new GameModes(new IniFile("[Battle]\n0=Battle,Redeploy,local.ini,standard,yes"),()=>ruleIni);
        const humanPlayers=["Blue","Amber"].map((name,i)=>({name,countryId:i,colorId:i,startPos:i,teamId:i}));
        const game=GameFactory.create(map as any,terrain,ruleIni,gameArt,new IniFile(),new IniFile(),[],71,1,
            {gameSpeed:5,gameMode:0,credits:1000,unitCount:0,maxSlots:2,shortGame:false,cratesAppear:false,superWeapons:false,mcvRepacks:!!cfg.legacy,humanPlayers,aiPlayers:[]} as any,
            modes,true,{},undefined,new BoxedVar(false),new BoxedVar(-1),undefined,"legacy",cfg.npatch?"extended-169":"none",cfg.stock?"none":"0.4.0.2");
        const local=game.getPlayerByName("Blue");game.init(local);game.start();
        const factory=new ActionFactory(),queue=new ActionQueue();new ActionFactoryReg().register(factory,game,local.name);
        const turns=new SoloPlayTurnManager(game,local,queue,undefined,{recordActions(){}});turns.init();
        return {game,local,actions:new ActionsApi(game as any,factory,queue,local),step(n=1){for(let i=0;i<n;i++)turns.doGameTurn(game.currentTick*turns.getTurnMillis());},dispose(){turns.dispose();game.dispose();}};
    }
    const b=cfg.skirmish?skirmish():startBranchingCampaign(resume,opts,1,s=>s.replace("[Basic]","[Basic]"+(cfg.mapFlag===undefined?"":"\nMCVRedeploys="+cfg.mapFlag))
        .replace("Credits=10","Credits=1000\nTechLevel=10")
        .replace("0=Guard,DEPOT,256,22,22","0=Guard,DEPOT,256,29,27")
        .replace("[Tags]","[Tags]\nPRODTAG=0,Start production,PROD"+(cfg.action===undefined?"":"\nREDEPLOYTAG=0,Change repack permission,REDEPLOY")+(cfg.secondAction===undefined?"":"\nSECOND_TAG=0,Second repack change,SECOND")+(cfg.event510?"\nEVENT_TAG=0,Global compare check,EVENT510":""))
        .replace("[Triggers]","[Triggers]\nPROD=Lead,<none>,Start production,0,1,1,1,0"+(cfg.action===undefined?"":"\nREDEPLOY="+(cfg.actionOwner??"Lead")+",<none>,Change repack permission,0,1,1,1,0")+(cfg.secondAction===undefined?"":"\nSECOND="+(cfg.secondOwner??"Lead")+",<none>,Second repack change,0,1,1,1,0")+(cfg.event510?"\nEVENT510=Lead,<none>,Global compare check,0,1,1,1,0":""))
        .replace("[Events]","[Events]\nPROD=1,8,0,0"+(cfg.action===undefined?"":"\nREDEPLOY=1,13,0,"+(cfg.actionDelay??1))+(cfg.secondAction===undefined?"":"\nSECOND=1,13,0,"+(cfg.secondDelay??40))+(cfg.event510?"\nEVENT510=1,510,2,4,5":""))
        .replace("[Actions]","[Actions]\nPROD=1,3,0,Lead,0,0,0,0,0"+(cfg.action===undefined?"":"\nREDEPLOY="+(cfg.ordinaryOnly?"1,56,0,9,0,0,0,0,0":"2,510,0,0,"+cfg.action+",0,0,0,0,56,0,9,0,0,0,0,0"))+(cfg.secondAction===undefined?"":"\nSECOND=2,510,0,0,"+cfg.secondAction+",0,0,0,0,56,0,10,0,0,0,0,0")+(cfg.event510?"\nEVENT510=1,56,0,11,0,0,0,0,0":""))
        .replace("[Structures]","[Structures]\n1=Lead,FIELD,256,23,18,0,None,0,0,1,Guard,0,0,0,0,0")
        .replace("[VariableNames]","[VariableNames]\n9=RedeployActionFlag,0\n10=SecondRedeployFlag,0\n11=Event510Flag,0")
        +(cfg.damage?"\n[Units]\n0=Lead,VAN,256,18,22,64,Guard,None,0,-1,0,0,0,-1,None,None,None,0":""),{
        edition:cfg.stock?"none":"0.4.0.2",npatchEdition:cfg.npatch?"extended-169":"none",rulesOverlay:overlay,
        artOverlay:graphics});
    if(resume&&"replay" in b)b.replay.actionRecords=resume.actionRecords.map(r=>({...r}));
    const owned=(name:string)=>(b.game.world.getAllObjects() as any[]).find(o=>o.name===name&&o.owner===b.local);
    const form=()=>owned("PACKER")??owned("HUB");
    const morphs:{tick:number;from:string;to:string;paid:number;health:number}[]=[];
    b.game.events.subscribe(EventType.ObjectMorph,e=>morphs.push({tick:b.game.currentTick,from:e.from.name,to:e.to.name,paid:e.to.purchaseValue,health:e.to.healthTrait.getHitPoints()}));
    const read=()=>({tick:b.game.currentTick,hash:b.game.getHash(),wallet:b.local.credits,
        repacks:b.game.phobosCampaignRedeploy?.enabled??b.game.gameOpts.mcvRepacks,launchRepacks:b.game.gameOpts.mcvRepacks,campaign:b.game.campaignMode,actionFlag:b.game.triggers.getLocalVariable("9"),secondFlag:b.game.triggers.getLocalVariable("10"),eventFlag:b.game.triggers.getLocalVariable("11"),
        form:form()?.name??null,id:form()?.id??null,paid:form()?.purchaseValue??null,health:form()?.healthTrait.getHitPoints()??null,
        cell:form()?[form().tile.rx,form().tile.ry]:null,morphs:[...morphs]});
    const wait=(p:()=>boolean,max=600)=>{for(let i=0;i<max&&!p();i++)b.step();if(!p())throw Error("Authored repack condition failed "+JSON.stringify(read()));};
    const move=(x:number,y:number)=>b.actions.orderUnits([form().id],OrderType.Move,x,y);
    const deploy=()=>b.actions.orderUnits([form().id],OrderType.Deploy,form().id);
    const place=()=>{deploy();wait(()=>!!owned("HUB")&&owned("HUB").buildStatus===BuildStatus.Ready);return read();};
    return {...b,read,wait,
        buy(){b.actions.queueForProduction(QueueType.Vehicles,ObjectType.Vehicle,"PACKER",1);wait(()=>!!form()&&!owned("FIELD").factoryTrait.deliveringUnit);return read();},
        damage(){b.actions.orderUnits([owned("VAN").id],OrderType.ForceAttack,form().id);wait(()=>form().healthTrait.getHitPoints()===400);return read();},
        setup(){move(20,18);wait(()=>form().tile.rx===20&&form().tile.ry===18);b.step(4);return place();},
        cursor(x=24,y=23){const tile=b.game.map.tiles.getByMapCoords(x,y);const order=new MoveOrder(b.game,b.game.map,b.game.getUnitSelection());order.set(form(),b.game.createTarget(undefined,tile));return {valid:order.isValid(),allowed:order.isAllowed(),pointer:PointerType[order.getPointerType(false)]};},
        orderMove(x=24,y=23){move(x,y);},
        orderDeploy(){deploy();},
        moveOut(x=24,y=23){move(x,y);b.step(260);return read();},
        snapshot(){
            if(!("replay" in b))throw Error("Only settled campaign checkpoint");
            const r=new Replay();Object.assign(r,{gameOpts:b.replay.gameOpts,actionRecords:b.replay.actionRecords.map(a=>({...a})),
                worldState:captureWorldState(b.game),extensionState:captureExtensionState(b.game)});r.finish(b.game.currentTick);return r.serialize();
        },
        deployAgain(){return place();},
    };
}
