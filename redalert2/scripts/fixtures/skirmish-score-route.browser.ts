import "../../src/setupThreeGlobal";
import {GameScreen} from "@/gui/screen/game/GameScreen";
import {SkirmishScreen} from "@/gui/screen/mainMenu/lobby/SkirmishScreen";
import {RootController} from "@/gui/screen/RootController";
import {MainMenuScreenType} from "@/gui/screen/ScreenType";
import {ScoreScreen} from "@/gui/screen/mainMenu/score/ScoreScreen";
import {Engine} from "@/engine/Engine";
import {MapSupport} from "@/engine/MapSupport";
import {VirtualFile} from "@/data/vfs/VirtualFile";
import {MapDigest} from "@/engine/MapDigest";
import {GameFactory} from "@/game/GameFactory";
import {GameModes} from "@/game/ini/GameModes";
import {TerrainType} from "@/engine/type/TerrainType";
import {AiDifficulty} from "@/game/gameopts/GameOpts";
import {IniFile} from "@/data/IniFile";
import {BoxedVar} from "@/util/BoxedVar";
import {CompositeDisposable} from "@/util/disposable/CompositeDisposable";
import {rules,art,solidOverlayPack} from "@/test/helpers/AuthoredRelayContent";
import {startBranchingCampaign,campaignCatalog} from "@/test/helpers/BranchingCampaign";
import {createCampaignLaunch} from "@/campaign/CampaignSession";
import {makeScoreRenderer} from "@/test/helpers/ScoreOutcomeBrowserView";

const noop=()=>{},strings={get:(s:string)=>s};
const labels:Record<string,string>={"gui:gameresultvictory":"Victory!","gui:gameresultdefeat":"Defeat!"};
async function showScore(params:any){
    const view=document.createElement("section"),nav=document.createElement("nav");document.body.replaceChildren(view,nav);
    let menu:any,root:any;
    const score=new ScoreScreen({get:(k:string)=>labels[k]??k},makeScoreRenderer(view),undefined,undefined,
        {goToScreen:(screenType,params)=>root={screenType,map:params.campaignLaunch?.mapFile}},{catalog:campaignCatalog});
    score.setController({toggleMainVideo:noop,setMainComponent:noop,showSidebarButtons:noop,hideSidebarButtons:noop,
        goToScreen:(screenType:any,params:any)=>menu={screenType,params},setSidebarButtons:(bs:any[])=>{
            nav.replaceChildren();for(const b of bs){const button=document.createElement("button");button.textContent=b.label;button.onclick=b.onClick;nav.append(button);}
        }});
    await score.onEnter(params);
    const buttons=[...nav.querySelectorAll("button")].map(b=>b.textContent);
    nav.querySelector("button")?.click();
    return {buttons,text:view.querySelector(".game-result")?.textContent,menu:menu??null,root:root??null,
        campaignState:params.campaignState ? {nextScenario:params.campaignState.nextScenario,
            result:params.campaignState.result?.outcome??null}:null,realCampaign:params.game.campaignMode};
}

(window as any).runScoreRoute=async(lose:boolean,campaign:boolean)=>{
    // Adapt proprietary terrain/presentation loading only; the map parser,
    // game construction, real terminal simulation and UI routing stay active.
    (Engine as any).prepareMatchContent=async()=>{};
    (Engine as any).unloadTheater=noop;(MapSupport as any).check=noop;
    const screen:any=Object.create(GameScreen.prototype);let route:any,end:Promise<void>|undefined;
    const errors:string[]=[];
    Object.assign(screen,{localPrefs:{getItem:noop,removeItem:noop},gameAnimationLoop:{stop:noop},
        controller:{goToScreen:(_s:any,params:any)=>route=params.route},disposables:new CompositeDisposable(),
        config:{devMode:false},runtimeVars:{cheatsEnabled:new BoxedVar(false)},pointer:{lock:noop,setVisible:noop},
        strings,engineVersion:"fixture",engineModHash:"fixture",loadingScreenApiFactory:{create:()=>({dispose:noop})},
        errorHandler:{handle:(e:any,msg:string)=>errors.push(String(e)+" "+msg)},loadUi:()=>({})});
    const expectedReturn={screenType:MainMenuScreenType.Skirmish,params:{}};
    if(campaign){
        // Existing public beta fixture actually executes authored campaign
        // triggers. Its terminal event is wired to shipping GameScreen.
        const m=startBranchingCampaign(undefined,undefined,lose?2:1);
        Object.assign(screen,{isSinglePlayer:true,isLanGame:false,returnTo:expectedReturn,
            campaignLaunch:createCampaignLaunch(campaignCatalog.campaigns[0],{difficulty:"hard"})});
        const onEnd=()=>{end=screen.onGameEnd(m.game,m.local,undefined,undefined);};
        m.game.onEnd.subscribe(onEnd);
        try{m.step(23);m.select("alternate");m.step(100);if(!end)throw Error("Campaign did not finish");await end;
            return {...await showScore(route.params),expectedReturn,errors};
        }finally{m.game.onEnd.unsubscribe(onEnd);m.dispose();}
    }
    const map=`[Basic]
Name=Stock score route
NewINIFormat=4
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
0=Blue,DEPOT,256,20,20,0,None,0,0,1,Guard,0,0,0,0,0
1=@@AI1@@,DEPOT,256,25,25,0,None,0,0,1,Guard,0,0,0,0,0
`;
    const raw=VirtualFile.fromBytes(new TextEncoder().encode(map),"score.map"),
        terrain={getTileImage:()=>({terrainType:TerrainType.Clear,rampType:0,height:0}),isCliffTile:()=>false,isHighBridgeBoundaryTile:()=>false};
    const options={gameSpeed:5,gameMode:0,credits:1000,unitCount:0,maxSlots:2,shortGame:false,cratesAppear:false,superWeapons:false,
        mapName:"score.map",mapTitle:"Score fixture",mapDigest:MapDigest.compute(raw),mapOfficial:false,
        humanPlayers:[{name:"Blue",countryId:0,colorId:0,startPos:0,teamId:0}],
        aiPlayers:[{difficulty:AiDifficulty.Medium,countryId:1,colorId:1,startPos:1,teamId:1}]};
    Object.assign(screen,{mapFileLoader:{load:async()=>raw},gameLoader:{clearStaticCaches:noop,
        load:async(id:string,timestamp:number,opts:any,map:any,name:string,solo:boolean)=>{
            const cfg=rules.clone(),modes=new GameModes(new IniFile("[Battle]\n0=Battle,Score fixture,fixture.ini,standard,yes"),()=>cfg);
            const game=GameFactory.create(map,terrain,cfg,art.clone(),new IniFile(),new IniFile(),[],id,timestamp,opts,modes,solo,{},undefined,new BoxedVar(false),new BoxedVar(-1));
            game.init(game.getPlayerByName(name));return {game,theater:{type:map.theaterType},hudSide:0,cameoFilenames:[]};
        }},onGameStart:(_local:any,g:any)=>{
            const handler=()=>{end=screen.onGameEnd(g,g.localPlayer,undefined,undefined);};
            g.onEnd.subscribe(handler);screen.disposables.add(()=>g.onEnd.unsubscribe(handler));g.start();
        }});
    let launch:any;
    const root=new RootController({});root.goToScreen=(_s,p)=>{launch=p;};
    const lobby:any=Object.create(SkirmishScreen.prototype);
    Object.assign(lobby,{playerName:"Blue",pregameController:{getGameOpts:()=>options,meetsMinimumTeams:()=>true},rootController:root});
    lobby.handleStartGame();if(!launch)throw Error("Stock lobby did not launch");
    await screen.onEnter(launch);
    if(!screen.game)throw Error("GameScreen failed: "+errors.join(";"));
    const initialCampaignState=screen.campaignState??null;
    try{
        // Exercise the stock engine's actual destruction/defeat path with
        // an explicit real opponent, not the older scripted-destruction
        // adapter (whose attacker record is incompatible with the AI event API).
        screen.gameTurnMgr.doGameTurn(0);
        const combatants=screen.game.getCombatants(),victim=combatants[lose?0:1],attacker=combatants[lose?1:0];
        for(const object of victim.getOwnedObjects(true))screen.game.destroyObject(object,{player:attacker},true);
        for(let i=0;i<100&&screen.game.status!==2;i++)screen.gameTurnMgr.doGameTurn(0);
        if(!end)throw Error("Skirmish did not end: "+JSON.stringify(screen.game.getCombatants().map((p:any)=>[p.name,p.defeated,p.getOwnedObjects().map((o:any)=>o.name)])));await end;
        return {...await showScore(route.params),initialCampaignState,expectedReturn,errors};
    }finally{screen.gameTurnMgr.dispose();screen.disposables.dispose();}
};
