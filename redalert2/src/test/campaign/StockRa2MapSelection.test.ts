import { expect, test } from "bun:test";
import { Engine, EngineType } from "@/engine/Engine";
import { GAME_PROFILES } from "@/engine/GameProfile";
import { GameResSource } from "@/engine/gameRes/GameResSource";
import { IniSourceLoader } from "@/engine/IniSourceLoader";
import { IniFile } from "@/data/IniFile";
import { VirtualFile } from "@/data/vfs/VirtualFile";
import { VirtualFileSystem } from "@/data/vfs/VirtualFileSystem";
import { MemArchive } from "@/data/vfs/MemArchive";
import { ResourceLayer } from "@/data/vfs/ResourceLayer";
import { MapDigest } from "@/engine/MapDigest";
import { resolveMountedStockRa2CampaignNext, resolveStockRa2MapSelectionStage } from "@/campaign/StockRa2MapSelection";
import { mapText, campaignCatalog, startBranchingCampaign } from "@/test/helpers/BranchingCampaign";
import { createCampaignLaunch } from "@/campaign/CampaignSession";
import { campaignLaunchToGameScreenParams, resolveNextCampaignLaunch } from "@/campaign/CampaignLaunch";
import { parseCampaignIni } from "@/campaign/CampaignIniParser";

const native = `[GDI]
1=Intro
2=Earlier
3=Destination
[Intro]
Scenario=beacon.map
MapVQ=presentation
7=Destination
[Earlier]
Scenario=earlier.map
[Destination]
Scenario=destination.map
[Nod]
1=Other
2=OtherNext
[Other]
Scenario=other.map
MapVQ=presentation
2=OtherNext
[OtherNext]
Scenario=othernext.map
`;
const base = (source: string) => source.replace("[Basic]", "[Basic]\nSkipMapSelect=no\nEndOfGame=no\nOneTimeOnly=no");
const fixtureFile = (name:string,source:string) => VirtualFile.fromBytes(new TextEncoder().encode(source), name);
function mounted(map: string, graph = native, options: {source?: "game"|"map"; includeTarget?: boolean; archive?: string; mapOverride?: boolean; nestedCampaign?: boolean; foreignProfile?: boolean; wrongMapLayer?: boolean; targetOverride?: boolean} = {}) {
    const vfs = new VirtualFileSystem(undefined, console);
    const routes = new MemArchive();
    routes.addFile(fixtureFile("mapsel.ini",graph));
    vfs.addArchive(routes, options.archive ?? "local.mix",{source:options.source ?? "game",layer:ResourceLayer.BaseGame});
    const maps = new MemArchive();
    maps.addFile(fixtureFile("beacon.map",map));
    maps.addFile(fixtureFile("earlier.map",mapText()));
    if (options.includeTarget !== false) maps.addFile(fixtureFile("destination.map",mapText(2)));
    // Actual loadCampaignArchive labels the installed stock maps as "mod".
    vfs.addArchive(maps,"maps01.mix",{source:options.wrongMapLayer?"game":"mod",
        layer:options.wrongMapLayer?ResourceLayer.BaseGame:ResourceLayer.ModPatch,
        profile:options.foreignProfile?"yr":"ra2",
        provenance:options.nestedCampaign?["foreign/maps01.mix"]:["maps01.mix"]});
    if (options.mapOverride || options.targetOverride) {
        const override = new MemArchive();
        override.addFile(fixtureFile(options.targetOverride?"destination.map":"beacon.map",map));
        vfs.addArchive(override,"override.mix",{source:"map",layer:ResourceLayer.MapOverride});
    }
    return vfs;
}
test("native lone numbered stage selects actual destination, not consecutive roster ordinal, and correct side",()=>{
    const ini = new IniFile(native);
    expect(resolveStockRa2MapSelectionStage(ini,"GDI","BEACON.MAP")).toBe("destination.map");
    expect(resolveStockRa2MapSelectionStage(ini,"Nod","other.map")).toBe("othernext.map");
    expect(resolveStockRa2MapSelectionStage(ini,"Nod","beacon.map")).toBeUndefined();
    for (const graph of [
        native.replace("7=Destination","7=Destination\n8=Earlier"),
        native.replace("7=Destination","07=Destination"),
        native.replace("7=Destination","256=Destination"),
        native.replace("7=Destination","7=OtherNext"),
        native.replace("7=Destination","7=Intro"),
        native.replace("7=Destination","7=missing"),
        native.replace("MapVQ=presentation","MapVQ="),
        native.replace("2=Earlier","4=Earlier"),
        native.replace("2=Earlier","2=Intro"),
        native.replace("3=Destination","3=Earlier"),
        native.replace("Scenario=earlier.map","Scenario=beacon.map"),
        native.replace("Scenario=destination.map","Scenario=../destination.map"),
    ]) expect(resolveStockRa2MapSelectionStage(new IniFile(graph),"GDI","beacon.map")).toBeUndefined();
});
test("genuine authored campaign outcome with global alternate selects proved native stage; held legacy still uses raw alternate",()=>{
    const source=base(mapText()), raw=fixtureFile("beacon.map",source), vfs=mounted(source);
    const launch = createCampaignLaunch(campaignCatalog.campaigns[0],{difficulty:"hard"})!;
    const options = {...campaignLaunchToGameScreenParams(launch).gameOpts,mapDigest:MapDigest.compute(raw)};
    const live=startBranchingCampaign(undefined,options,1,base,undefined,true,false,true);
    const skip = (text:string) => base(text).replace("SkipMapSelect=no","SkipMapSelect=yes");
    const controlSource=skip(mapText()), controlVfs=mounted(controlSource);
    const controlOptions={...options,mapDigest:MapDigest.compute(fixtureFile("beacon.map",controlSource))};
    const control=startBranchingCampaign(undefined,controlOptions,1,skip,undefined,true,false,true);
    try {
        const g=live.game, map=(g.map as any).mapFile, human=g.getSoloCampaignHuman();
        expect(g.nextScenario).toBe("ridge.map");
        expect(g.altNextScenario).toBe("river.map");
        expect(human.mapHouse).toBe(map.getHouse("Lead"));
        expect(resolveMountedStockRa2CampaignNext(new IniFile(native),vfs,map,g.gameOpts,human)).toBe("destination.map");
        // Provenance failures are not alternate routes.
        for(const [candidate, opts, actor] of [
            [mounted(source,native,{source:"map"}),g.gameOpts,human],
            [mounted(source,native,{archive:"override.mix"}),g.gameOpts,human],
            [mounted(source,native,{includeTarget:false}),g.gameOpts,human],
            [mounted(source,native,{mapOverride:true}),g.gameOpts,human],
            [mounted(source,native,{targetOverride:true}),g.gameOpts,human],
            [mounted(source,native,{nestedCampaign:true}),g.gameOpts,human],
            [mounted(source,native,{wrongMapLayer:true}),g.gameOpts,human],
            [mounted(source,native,{foreignProfile:true}),g.gameOpts,human],
            [vfs,{...g.gameOpts,mapDigest:"wrong"},human],
            [vfs,{...g.gameOpts,mapName:"earlier.map"},human],
            [vfs,{...g.gameOpts,cncNetSession:{}},human],
            [vfs,{...g.gameOpts,humanPlayers:[]},human],
            [vfs,g.gameOpts,g.getPlayerByHouseName("Guard")],
            [vfs,g.gameOpts,{...human,mapHouse:{...human.mapHouse}}],
        ] as const) expect(resolveMountedStockRa2CampaignNext(new IniFile(native),candidate,map,opts,actor)).toBeUndefined();
        for(const key of ["SkipMapSelect","EndOfGame","OneTimeOnly"]){
            const section=map.getSection("Basic");
            section.set(key,"yes");
            expect(resolveMountedStockRa2CampaignNext(new IniFile(native),vfs,map,g.gameOpts,human)).toBeUndefined();
            section.set(key,"no");
        }
        expect(resolveMountedStockRa2CampaignNext(new IniFile(native),controlVfs,(control.game.map as any).mapFile,
            control.game.gameOpts,control.game.getSoloCampaignHuman())).toBeUndefined();
        g.configureStockRa2MapSelection("destination.map");
        live.step(3); live.select("alternate"); live.step(200);
        control.step(3); control.select("alternate"); control.step(200);
        expect(live.status()).toMatchObject({alternate:true,ended:true,victory:true,next:"destination.map"});
        expect(control.status()).toMatchObject({alternate:true,ended:true,victory:true,next:"river.map"});
        expect(g.getCampaignResult()).toMatchObject({alternateNextScenario:false,altNextScenario:""});
        expect(control.game.getCampaignResult()).not.toHaveProperty("alternateNextScenario");
        const catalog=parseCampaignIni({battle:[{fileName:"battle.ini",ini:new IniFile(
            "[Battles]\n1=BEACON\n2=EARLIER\n3=DESTINATION\n[BEACON]\nScenario=beacon.map\nNextScenario=ridge.map\nAltNextScenario=river.map\nSide=0\n[EARLIER]\nScenario=earlier.map\nSide=0\n[DESTINATION]\nScenario=destination.map\nDebugOnly=yes\nSide=0") }],mission:[],mapSelection:[],ui:[],battleClients:[]});
        expect(resolveNextCampaignLaunch(launch,catalog,{result:g.getCampaignResult(),campaignState:g.getCampaignState(),
            campaignSession:{...g.campaignSession,alternateNextScenario:true}})?.mapFile).toBe("destination.map");
    } finally {live.dispose();control.dispose();}
},30_000);

test("prepared identity binds exact stock RA2 mounted mapsel bytes, not loose/alternate game or CDN",()=>{
    const engine=Engine as any;
    const saved={
        vfs: Engine.vfs, activeEngine:engine.activeEngine, activeProfile:engine.activeProfile,
        activeMod:engine.activeMod, gameResSource:engine.gameResSource, iniSourceLoader:engine.iniSourceLoader,
        theatersRa2:Engine.theaterSettings.get(EngineType.RedAlert2),
        theatersYr:Engine.theaterSettings.get(EngineType.YurisRevenge),
    };
    try {
        Engine.theaterSettings.set(EngineType.RedAlert2,[]);
        Engine.theaterSettings.set(EngineType.YurisRevenge,[]);
        function hash(graph?:string, layer = ResourceLayer.BaseGame, profile:"ra2"|"yr" = "ra2",
            source = GameResSource.Local, mod?:string):number {
            const vfs=new VirtualFileSystem(undefined,{info(){},warn(){},error(){}});
            const definitions=new MemArchive();
            for(const name of ["rules.ini","art.ini","ai.ini","rulesmd.ini","artmd.ini","aimd.ini",
                Engine.customRulesFileName,Engine.customArtFileName,Engine.customMpModesFileName,
                Engine.shroudFileName,...Engine.mixinRulesFileNames.values()]) definitions.addFile(fixtureFile(name,""));
            vfs.addArchive(definitions,"core.mix",{source:"game"});
            if(graph !== undefined){
                const selection=new MemArchive();selection.addFile(fixtureFile("mapsel.ini",graph));
                vfs.addArchive(selection,"local.mix",{source:"game",layer});
            }
            engine.vfs=vfs;engine.activeProfile=GAME_PROFILES[profile];engine.activeEngine=GAME_PROFILES[profile].engine;
            engine.activeMod=mod;engine.gameResSource=source;engine.iniSourceLoader=new IniSourceLoader(vfs);
            return Engine.computeModHash();
        }
        const old=hash(), admitted=hash(native);
        expect(admitted).not.toBe(old);
        expect(hash(native)).toBe(admitted);
        expect(hash(native.replace("7=Destination","7=Earlier"))).not.toBe(admitted);
        expect(hash(native,ResourceLayer.LooseOverride)).toBe(old);
        expect(hash(native,ResourceLayer.BaseGame,"ra2",GameResSource.Cdn)).toBe(hash(undefined,ResourceLayer.BaseGame,"ra2",GameResSource.Cdn));
        expect(hash(native,ResourceLayer.BaseGame,"ra2",GameResSource.Archive)).toBe(admitted);
        expect(hash(native,ResourceLayer.BaseGame,"yr")).toBe(hash(undefined,ResourceLayer.BaseGame,"yr"));
        expect(hash(native,ResourceLayer.BaseGame,"ra2",GameResSource.Local,"alternate"))
            .toBe(hash(undefined,ResourceLayer.BaseGame,"ra2",GameResSource.Local,"alternate"));
    } finally {
        for(const field of ["vfs","activeEngine","activeProfile","activeMod","gameResSource","iniSourceLoader"] as const)engine[field]=saved[field];
        if(saved.theatersRa2)Engine.theaterSettings.set(EngineType.RedAlert2,saved.theatersRa2);
        else Engine.theaterSettings.delete(EngineType.RedAlert2);
        if(saved.theatersYr)Engine.theaterSettings.set(EngineType.YurisRevenge,saved.theatersYr);
        else Engine.theaterSettings.delete(EngineType.YurisRevenge);
    }
});
