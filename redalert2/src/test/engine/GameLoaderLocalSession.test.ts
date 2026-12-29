import {test,expect,spyOn} from "bun:test";
import * as THREE from "three";
import {IniFile} from "@/data/IniFile";
import {MapFile} from "@/data/MapFile";
import {MemArchive} from "@/data/vfs/MemArchive";
import {VirtualFile} from "@/data/vfs/VirtualFile";
import {BoxedVar} from "@/util/BoxedVar";
import {GameModes} from "@/game/ini/GameModes";
import {AiDifficulty} from "@/game/gameopts/GameOpts";
import {TerrainType} from "@/engine/type/TerrainType";
import {EngineType} from "@/engine/EngineType";
import {readCnCNetSessionFromVfs} from "@/network/cncnet/CnCNetSpawnIni";
import {replaySeedTimestamp} from "@/network/gamestate/ReplaySeedTimestamp";
import {isOfflineSoloCampaignReplayOpts} from "@/game/gameopts/CampaignReplayOpts";
import {canRecordOfflineSkirmishReplayOpts} from "@/game/gameopts/SkirmishReplayOpts";
import {resolveCampaignGeneralBriefing} from "@/campaign/CampaignLoadingBriefing";
import {CampaignCatalogService} from "@/campaign/CampaignService";
import {briefingCases,prepareBriefingFixture,briefingVfs,fixturePlayer} from "@/test/helpers/CampaignLoadingBriefingFixture";
import {rules,art,solidOverlayPack} from "@/test/helpers/AuthoredRelayContent";

// An actual leftover launch-file shape in an authored VFS, not the player's
// native files, identity, endpoint, or traffic. No transport is constructed.
const staleIni=`[Settings]
GameID=4242
Host=yes
Port=4111
Protocol=2
FrameSendRate=3
MaxAhead=15
[Tunnel]
Ip=127.0.0.1
Port=4112`;
const stale={gameId:4242,isHost:true,port:4111,protocol:2,frameSendRate:3,maxAhead:15,tunnel:{ip:"127.0.0.1",port:4112}};
const explicit={gameId:9090,isHost:false,port:5111,protocol:0,frameSendRate:2,maxAhead:12,tunnel:{ip:"127.0.0.1",port:5112}};
const theaterIni=new IniFile(`[General]
BridgeSet=999
WoodBridgeSet=998
CliffSet=997
WaterCliffs=996
DestroyableCliffs=995
[TileSet0000]
FileName=flat
SetName=Flat Ground
TilesInSet=1`);
const cfg=rules.clone().mergeWith(new IniFile("[Clear]\nTrack=100%\nWheel=100%"));
const modes=new GameModes(new IniFile("[Battle]\n0=Battle,Fixture Battle,fixture-mode.ini,standard,yes"),()=>new IniFile());
function makeMap(campaign:boolean){
    return new MapFile().fromString(`[Basic]
Name=Authored local session isolation
NewINIFormat=4
${campaign?"Player=Lead\nHomeCell=99":"MultiplayerOnly=yes"}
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
1=27026
99=19019
${campaign?"[Houses]\n0=Lead\n1=Guard\n[Lead]\nCountry=Indigo\nPlayerControl=yes\nCredits=10\nColor=Blue\nIQ=0\n[Guard]\nCountry=Ochre\nColor=Red\nIQ=0":""}
[Structures]
0=${campaign?"Lead":"Blue"},DEPOT,256,20,22,0,None,0,0,1,Guard,0,0,0,0,0
1=${campaign?"Guard":"Amber"},DEPOT,256,27,23,0,None,0,0,1,Guard,0,0,0,0,0
[Units]
0=${campaign?"Lead":"Blue"},VAN,256,21,23,0,Guard,None,0,0,0,0,0,0
1=${campaign?"Guard":"Amber"},VAN,256,26,23,0,Guard,None,0,0,0,0,0,0`);
}
test("actual GameLoader builds ordinary local campaign/skirmish/LAN without importing a stale VFS launch; explicit metadata and parser remain usable",async()=>{
    const globals=globalThis as any,previousWindow=globals.window,previousThree=globals.THREE;
    globals.THREE=THREE;
    globals.window=globalThis;
    const {Engine}=await import("@/engine/Engine");
    const {GameLoader}=await import("@/gui/screen/game/GameLoader");
    const vfs=briefingVfs();
    const archive=new MemArchive();
    archive.addFile(VirtualFile.fromBytes(new TextEncoder().encode(staleIni),"spawn.ini"));
    vfs.addArchive(archive,"authored-stale-launch");
    const parsed=await readCnCNetSessionFromVfs(vfs);
    expect(parsed).toEqual(stale);
    const previousVfs=Engine.vfs;
    Engine.vfs=vfs;
    const logOpen=spyOn(vfs,"openFile");
    // Only presentation resource loading is supplied with the authored flat
    // tile descriptor and INIs. GameLoader.createGame, real TileSets,
    // GameFactory, MapFile, VFS and actual game state/option paths execute.
    const stubs=[
        spyOn(Engine,"loadTheater").mockImplementation(async()=>({settings:{newTheaterChar:"A",extension:".sno"}} as any)),
        spyOn(Engine,"getActiveEngine").mockImplementation(()=>EngineType.RedAlert2),
        spyOn(Engine,"getTheaterSettings").mockImplementation(()=>({newTheaterChar:"A",extension:".sno"} as any)),
        spyOn(Engine,"getTheaterIni").mockImplementation(()=>theaterIni),
        spyOn(Engine,"getTileData").mockImplementation(()=>({get:(name:string)=>name==="flat01.sno"?{images:[{terrainType:TerrainType.Clear,rampType:0,height:0}]}:undefined} as any)),
        spyOn(Engine,"getRules").mockImplementation(()=>cfg.clone()),
        spyOn(Engine,"getArt").mockImplementation(()=>art.clone()),
        spyOn(Engine,"getAi").mockImplementation(()=>new IniFile()),
        spyOn(Engine,"getIni").mockImplementation(()=>new IniFile()),
        spyOn(Engine,"getMultiEngineerPolicy").mockImplementation(()=>"legacy"),
        spyOn(Engine,"getNpatchEdition").mockImplementation(()=>"none"),
        spyOn(Engine,"getPhobosEdition").mockImplementation(()=>"none"),
    ];
    const games:any[]=[],results:any[]=[];
    const loader={gameModes:modes,speedCheat:new BoxedVar(false),debugBotIndex:new BoxedVar(-1)};
    try{
        const first=prepareBriefingFixture(briefingCases.find(c=>c.name==="first")!);
        const base={gameSpeed:5,gameMode:0,credits:1000,unitCount:0,maxSlots:2,shortGame:false,multiEngineer:false,cratesAppear:false,superWeapons:false,
            mapName:"first.map",mapTitle:"Authored local fixture",mapDigest:"local-v1"};
        const soloPlayers=[{...fixturePlayer,name:"Blue",countryId:0,teamId:0,startPos:0}];
        const ai=[{countryId:1,colorId:1,startPos:1,teamId:1,difficulty:AiDifficulty.Easy}];
        const explicitCampaign={...first.opts,...base,humanPlayers:soloPlayers,aiPlayers:[],cncNetSession:explicit};
        for(const mode of [
            {name:"campaign",campaign:true,single:true,opts:{...first.opts,...base,humanPlayers:soloPlayers,aiPlayers:[]}},
            {name:"solo",campaign:false,single:true,opts:{...base,humanPlayers:soloPlayers,aiPlayers:ai}},
            {name:"lan",campaign:false,single:false,opts:{...base,humanPlayers:[...soloPlayers,{name:"Amber",countryId:1,colorId:1,startPos:1,teamId:1}],aiPlayers:[]}},
            {name:"explicit-campaign",campaign:true,single:true,opts:explicitCampaign},
            {name:"explicit-solo",campaign:false,single:true,opts:{...base,humanPlayers:soloPlayers,aiPlayers:ai,cncNetSession:explicit}},
        ]){
            const {game}=await (GameLoader.prototype as any).createGame.call(loader,"0",1000,mode.opts,makeMap(mode.campaign),mode.single,{});
            games.push(game);
            const local=mode.campaign?game.getPlayerByHouseName("Lead"):game.getPlayerByName("Blue");
            game.init(local);
            const briefing=resolveCampaignGeneralBriefing(game,local,mode.single,key=>new CampaignCatalogService(vfs,"ra2").getGeneralMission(key));
            results.push({name:mode.name,campaign:game.campaignMode,session:game.gameOpts.cncNetSession,
                optsOriginalSession:mode.opts.cncNetSession,briefing,
                soloCampaign:isOfflineSoloCampaignReplayOpts(game.gameOpts),
                soloSkirmish:canRecordOfflineSkirmishReplayOpts(game.gameOpts),
                replaySeed:replaySeedTimestamp("0",7,game.gameOpts),
                objects:game.world.getAllObjects().length,owner:local?.name});
        }
        console.log("authored local loader outcomes",JSON.stringify(results));
        expect(results.every(x=>x.objects>0&&x.owner)).toBe(true);
        expect(results.map(x=>x.campaign)).toEqual([true,false,false,true,false]);
        // Ordinary starts must never open the incidental launch file.
        expect(logOpen.mock.calls.filter(([name])=>String(name).toLowerCase()==="spawn.ini")).toHaveLength(0);
        expect(results.map(x=>x.session)).toEqual([undefined,undefined,undefined,explicit,explicit]);
        expect(results.map(x=>x.optsOriginalSession)).toEqual([undefined,undefined,undefined,explicit,explicit]);
        expect(results[0].briefing).toBe("General mission briefing text, not the load brief.");
        expect(results[3].briefing).toBeUndefined();
        expect(results.map(x=>x.soloCampaign)).toEqual([true,false,false,false,false]);
        expect(results.map(x=>x.soloSkirmish)).toEqual([false,true,false,false,false]);
        expect(results.map(x=>x.replaySeed)).toEqual([7,7000,7,7,7]);
        // The read-only parser is still available if explicitly asked for.
        expect(await readCnCNetSessionFromVfs(vfs)).toEqual(stale);
        expect(logOpen.mock.calls.filter(([name])=>String(name).toLowerCase()==="spawn.ini")).toHaveLength(1);
    }finally{
        games.forEach(g=>g.dispose());
        for(const spy of stubs.reverse())spy.mockRestore();
        logOpen.mockRestore();Engine.vfs=previousVfs;
        if(previousWindow===undefined)delete globals.window;else globals.window=previousWindow;
        if(previousThree===undefined)delete globals.THREE;else globals.THREE=previousThree;
    }
});
