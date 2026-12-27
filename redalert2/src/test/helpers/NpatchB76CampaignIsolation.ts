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
import {BoxedVar} from "@/util/BoxedVar";
import {rules,art,solidOverlayPack} from "@/test/helpers/AuthoredRelayContent";
import {parseCampaignIni} from "@/campaign/CampaignIniParser";
import {CampaignSelectionScreen} from "@/gui/screen/mainMenu/campaign/CampaignSelectionScreen";
import {PreferredHostOpts} from "@/gui/screen/mainMenu/lobby/PreferredHostOpts";
import {ScreenType} from "@/gui/screen/ScreenType";
import type {NpatchEdition} from "@/extensions/npatch/Edition";

const catalog=parseCampaignIni({battle:[{fileName:"battlemd.ini",ini:new IniFile("[Battles]\n1=SAMPLE\n[SAMPLE]\nScenario=sample.map\nSide=0\n")}],battleClients:[],mission:[],mapSelection:[],ui:[]});
const terrain={getTileImage:()=>({terrainType:TerrainType.Clear,rampType:0,height:0}),isCliffTile:()=>false,isHighBridgeBoundaryTile:()=>false};
const config=rules.clone().mergeWith(new IniFile(`[BuildingTypes]
1=OBSERVATORY
2=SECONDARY
[OBSERVATORY]
Strength=200
Sight=1
Owner=Indigo,Ochre
SuperWeapon=SURVEY
[SECONDARY]
Strength=200
Sight=1
Owner=Indigo,Ochre
SuperWeapon=CONTROL
[SuperWeaponTypes]
0=SURVEY
1=CONTROL
[SURVEY]
Type=PsychicReveal
DisableableFromShell=yes
IsPowered=no
RechargeTime=0.02
SW.Range=2
[CONTROL]
Type=PsychicReveal
DisableableFromShell=no
IsPowered=no
RechargeTime=0.02
SW.Range=2`));
const graphics=art.clone().mergeWith(new IniFile("[OBSERVATORY]\nFoundation=1x1\n[SECONDARY]\nFoundation=1x1"));
function authoredMap(campaign:boolean){
    const friendly=campaign?"Lead":"Blue",enemy=campaign?"Guard":"Amber";
    return new MapFile().fromString(`[Basic]
Name=Survey tests
${campaign?"NewINIFormat=4\nPlayer=Lead\nHomeCell=99":"MultiplayerOnly=yes"}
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
99=19019
${campaign?"[Houses]\n0=Lead\n1=Guard\n[Lead]\nCountry=Indigo\nPlayerControl=yes\nCredits=10\nColor=Blue\n[Guard]\nCountry=Ochre\nColor=Red":""}
[Structures]
0=${friendly},OBSERVATORY,256,19,19,0,None,0,0,1,Guard,0,0,0,0,0
1=${friendly},SECONDARY,256,20,19,0,None,0,0,1,Guard,0,0,0,0,0
2=${enemy},DEPOT,256,26,26,0,None,0,0,1,Guard,0,0,0,0,0`);
}
function runWorld(campaign:boolean,opts:any,edition:NpatchEdition){
    const map=authoredMap(campaign),modes=new GameModes(new IniFile("[Battle]\n0=Battle,Authored survey,local.ini,standard,yes"),()=>config);
    const game=GameFactory.create(map,terrain,config,graphics,new IniFile(),new IniFile(),[],71,1,
        opts,modes,true,{},undefined,new BoxedVar(false),new BoxedVar(-1),undefined,"legacy",edition);
    const player=campaign?game.getPlayerByHouseName("Lead"):game.getPlayerByName("Blue");game.init(player);game.start();
    const factory=new ActionFactory(),queue=new ActionQueue();new ActionFactoryReg().register(factory,game,player.name);
    const turns=new SoloPlayTurnManager(game,player,queue,undefined,{recordActions(){}});turns.init();
    const api=new ActionsApi(game as any,factory,queue,player);
    try{
        const shroud=game.mapShroudTrait.getPlayerShroud(player),t1=game.map.tiles.getByMapCoords(33,30)!,t2=game.map.tiles.getByMapCoords(30,33)!;
        if(!t1||!t2)throw Error("Missing authored cells");
        const event:any[]=[];
        game.events.subscribe(EventType.SuperWeaponActivate,(e:any)=>event.push({name:e.rules?.name,at:[e.atTile.rx,e.atTile.ry],owner:e.owner.name}));
        const step=(n:number)=>{for(let i=0;i<n;i++)turns.doGameTurn(game.currentTick*turns.getTurnMillis());};
        const statuses=()=>Object.fromEntries(player.superWeaponsTrait.getAll().map((w:any)=>[w.name,w.status]));
        const pre={shroud:[shroud.isShrouded(t1,0),shroud.isShrouded(t2,0)],names:player.superWeaponsTrait.getAll().map((w:any)=>w.name).sort()};
        step(25);
        const ready=statuses();
        api.activateSuperWeapon("SURVEY",t1);step(4);
        const afterSurvey={shroud:[shroud.isShrouded(t1,0),shroud.isShrouded(t2,0)],state:statuses(),events:event.slice()};
        api.activateSuperWeapon("CONTROL",t2);step(4);
        const afterControl={shroud:[shroud.isShrouded(t1,0),shroud.isShrouded(t2,0)],state:statuses(),events:event.slice()};
        return {campaign:game.campaignMode,option:game.gameOpts.superWeapons,owner:player.name,pre,ready,afterSurvey,afterControl};
    }finally{turns.dispose();game.dispose();}
}

export async function runB76CampaignSequence(edition:NpatchEdition) {
    const preferred=new PreferredHostOpts().applyMpDialogSettings({superWeapons:false}),serialized=preferred.serialize();
    const restored=new PreferredHostOpts().unserialize(serialized);
    const preferenceBefore=restored.superWeapons;
    const skirmishOpts={gameMode:0,gameSpeed:5,credits:1000,unitCount:0,maxSlots:2,shortGame:false,multiEngineer:true,cratesAppear:false,
        superWeapons:restored.superWeapons,humanPlayers:["Blue","Amber"].map((name,i)=>({name,countryId:i,colorId:i,startPos:i,teamId:i})),aiPlayers:[]};
    const campaignCalls:any[]=[];
    const screen=new CampaignSelectionScreen({get:k=>k,has:()=>false},{render:()=>[{}]},{
        goToScreen(screenType,params){campaignCalls.push({screenType,params});}
    },undefined,{catalog});
    (screen as any).controller={toggleMainVideo(){},setMainComponent(){},setSidebarButtons(){},showSidebarButtons(){}};
    const off=runWorld(false,skirmishOpts,edition);
    await screen.onEnter({});
    const selected=screen.launchSelected();
    if(!selected||campaignCalls.length!==1||campaignCalls[0].screenType!==ScreenType.Game)throw Error("Invalid actual campaign screen handoff");
    const launch=campaignCalls[0].params.gameOpts;
    const played=runWorld(true,launch,edition);
    const preferenceAfter=restored.serialize();
    // Fresh skirmish remains governed by the restored preference; turning
    // it on explicitly is a separate positive gameplay control.
    const againOff=runWorld(false,{...skirmishOpts,superWeapons:restored.superWeapons},edition);
    const on=runWorld(false,{...skirmishOpts,superWeapons:true},edition);
    return {preferenceBefore,preferenceAfter,serialized,mapFile:selected.mapFile,launch:{superWeapons:launch.superWeapons,isCampaign:launch.isCampaign},
        off,played,againOff,on};
}
