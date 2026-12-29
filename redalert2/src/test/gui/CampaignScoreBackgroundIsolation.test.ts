import {expect,test} from "bun:test";
import {ScoreScreen} from "@/gui/screen/mainMenu/score/ScoreScreen";
import {Engine} from "@/engine/Engine";
import {VirtualFileSystem} from "@/data/vfs/VirtualFileSystem";
import {MemArchive} from "@/data/vfs/MemArchive";
import {VirtualFile} from "@/data/vfs/VirtualFile";
import {IniFile} from "@/data/IniFile";
import {terminalSkirmish} from "@/test/helpers/TerminalSkirmish";
import {startBranchingCampaign,campaignCatalog} from "@/test/helpers/BranchingCampaign";
import {createCampaignLaunch} from "@/campaign/CampaignSession";
import {shpScreen,paletteForIndex} from "@/test/helpers/AuthoredSkirmishBackdrop";

const noop=()=>{},overlay=new IniFile(`[GDI]
MultiplayerScore.Background=fixture-match.shp
MultiplayerScore.Palette=fixture-score.pal
CampaignScore.Background=fixture-mission.shp`);
test("actual ScoreScreen isolates authored mission background across campaign -> stock -> LAN reuse",async()=>{
    const before=Engine.vfs,fixture=new VirtualFileSystem(undefined,{info:noop,warn:noop,error:noop});
    const archive=new MemArchive();
    for(const n of ["fixture-match.shp","fixture-mission.shp"])
        archive.addFile(VirtualFile.fromBytes(shpScreen(2,2,2),n));
    archive.addFile(VirtualFile.fromBytes(paletteForIndex(2,[12,34,56]),"fixture-score.pal"));
    fixture.addArchive(archive,"synthetic-score.mix");(Engine as any).vfs=fixture;
    const campaign=startBranchingCampaign(undefined,undefined,1,s=>s,{edition:"none",rulesOverlay:overlay});
    const skirmish=terminalSkirmish(false,true,overlay,true),lan=terminalSkirmish(false,false,overlay);
    let selected:any,reports=0;
    const score=new ScoreScreen({get:(key:string)=>key},{render(node:any){
        const sprite=node.props.children.find((n:any)=>n?.type==="sprite");
        selected=sprite?{image:sprite.props.image,palette:sprite.props.palette}:null;
        return [{}];
    }},{getLastGameReport:()=>{reports++;return undefined;}},undefined,{catalog:campaignCatalog});
    score.setController({toggleMainVideo:noop,setMainComponent:noop,showSidebarButtons:noop,hideSidebarButtons:noop,setSidebarButtons:noop});
    try{
        campaign.select("alternate");campaign.step(100);
        const launch=createCampaignLaunch(campaignCatalog.campaigns[0],{difficulty:"hard"});
        const enter=async(run:any,singlePlayer:boolean,campaignLaunch?:any)=>{
            // Never invent campaign metadata from an ordinary game.
            await score.onEnter({game:run.game,localPlayer:run.local,singlePlayer,tournament:false,
                ...(campaignLaunch?{campaignLaunch,campaignState:run.game.getCampaignState()}:{} )});
            const actual=selected;await score.onLeave();return actual;
        };
        expect(campaign.game.status).toBe(2);
        expect(await enter(campaign,true,launch)).toEqual({image:"fixture-mission.shp",palette:"fixture-score.pal"});
        for(const run of [skirmish,lan])
            while(run.game.status!==2&&run.game.currentTick<100)run.turns.doGameTurn(0);
        expect(skirmish.game.status).toBe(2);expect(lan.game.status).toBe(2);
        expect(await enter(skirmish,true)).toEqual({image:"fixture-match.shp",palette:"fixture-score.pal"});
        expect(await enter(lan,false)).toEqual({image:"fixture-match.shp",palette:"fixture-score.pal"});
        expect(reports).toBe(1);
        expect(await enter(campaign,true,launch)).toEqual({image:"fixture-mission.shp",palette:"fixture-score.pal"});
    }finally{await score.onLeave();campaign.dispose();skirmish.dispose();lan.dispose();(Engine as any).vfs=before;}
});

// A campaign image may outlive the optional authored multiplayer palette.
// A half-pair cannot render, and must not prevent the score table/continuation.
test("campaign score requires its existing image and palette pair before fallback",async()=>{
    const before=Engine.vfs;
    const run=startBranchingCampaign(undefined,undefined,1,s=>s,{edition:"none",rulesOverlay:overlay});
    let selected:any,rendered=0,buttons:any[]=[];
    const screen=new ScoreScreen({get:(key:string)=>key},{render(node:any){
        const sprite=node.props.children.find((n:any)=>n?.type==="sprite");
        selected=sprite?{image:sprite.props.image,palette:sprite.props.palette}:null;
        if(selected&&(!Engine.vfs.fileExists(selected.image)||!Engine.vfs.fileExists(selected.palette)))
            throw Error("Missing selected score image/palette");
        rendered++;
        return [{}];
    }},undefined,undefined,{catalog:campaignCatalog});
    screen.setController({toggleMainVideo:noop,setMainComponent:noop,showSidebarButtons:noop,hideSidebarButtons:noop,
        setSidebarButtons:(b:any[])=>buttons=b});
    try{
        run.select("alternate");run.step(100);expect(run.game.status).toBe(2);
        const launch=createCampaignLaunch(campaignCatalog.campaigns[0],{difficulty:"hard"});
        async function enter(fallback:boolean,customPalette:boolean){
            const fixture=new VirtualFileSystem(undefined,{info:noop,warn:noop,error:noop}),archive=new MemArchive();
            archive.addFile(VirtualFile.fromBytes(shpScreen(2,2,2),"fixture-mission.shp"));
            if(fallback){
                archive.addFile(VirtualFile.fromBytes(shpScreen(2,2,2),"mpascrnl.shp"));
                archive.addFile(VirtualFile.fromBytes(paletteForIndex(2,[12,34,56]),"mpascrn.pal"));
            }
            if(customPalette)archive.addFile(VirtualFile.fromBytes(paletteForIndex(2,[12,34,56]),"fixture-score.pal"));
            fixture.addArchive(archive,"synthetic-score-pair.mix");(Engine as any).vfs=fixture;
            await screen.onEnter({game:run.game,localPlayer:run.local,singlePlayer:true,tournament:false,
                campaignLaunch:launch,campaignState:run.game.getCampaignState()});
            expect(buttons.map(b=>b.label)).toEqual(["GUI:NextMission"]);
            await screen.onLeave();return selected;
        }
        expect(await enter(true,false)).toEqual({image:"mpascrnl.shp",palette:"mpascrn.pal"});
        expect(await enter(false,false)).toBeNull();
        // The genuine complete campaign image/palette pair still wins
        // even when no ordinary match image or default art exists.
        expect(await enter(false,true)).toEqual({image:"fixture-mission.shp",palette:"fixture-score.pal"});
        expect(rendered).toBe(3);
    }finally{await screen.onLeave();run.dispose();(Engine as any).vfs=before;}
});

test("explicit mission palette is an independent pair and never recolors ordinary stock score art",async()=>{
    const before=Engine.vfs;
    const authored=new IniFile(overlay.toString()+"\nCampaignScore.Palette=fixture-campaign.pal\n");
    const missionRun=startBranchingCampaign(undefined,undefined,1,s=>s,{edition:"none",rulesOverlay:authored});
    const matchRun=terminalSkirmish(false,true,authored,true);
    let selected:any,buttons:any[]=[];
    const screen=new ScoreScreen({get:(key:string)=>key},{render(node:any){
        const sprite=node.props.children.find((n:any)=>n?.type==="sprite");
        selected=sprite?{image:sprite.props.image,palette:sprite.props.palette}:null;return [{}];
    }},undefined,undefined,{catalog:campaignCatalog});
    screen.setController({toggleMainVideo:noop,setMainComponent:noop,showSidebarButtons:noop,
        hideSidebarButtons:noop,setSidebarButtons:(b:any[])=>buttons=b});
    try{
        missionRun.select("alternate");missionRun.step(100);
        while(matchRun.game.status!==2&&matchRun.game.currentTick<100)matchRun.turns.doGameTurn(0);
        const launch=createCampaignLaunch(campaignCatalog.campaigns[0],{difficulty:"hard"});
        const enter=async(files:string[],campaign=true)=>{
            const vfs=new VirtualFileSystem(undefined,{info:noop,warn:noop,error:noop}),archive=new MemArchive();
            for(const n of files)archive.addFile(VirtualFile.fromBytes(n.endsWith(".pal")?
                paletteForIndex(2,[12,34,56]):shpScreen(2,2,2),n));
            vfs.addArchive(archive,"synthetic-score-explicit-pairs.mix");(Engine as any).vfs=vfs;
            const run=campaign?missionRun:matchRun;
            await screen.onEnter({game:run.game,localPlayer:run.local,singlePlayer:true,tournament:false,
                ...(campaign?{campaignLaunch:launch,campaignState:run.game.getCampaignState()}: {})});
            expect(buttons[0].label).toBe(campaign?"GUI:NextMission":"GUI:Continue");await screen.onLeave();return selected;
        };
        const mission=["fixture-mission.shp","fixture-campaign.pal"];
        const ordinary=["fixture-match.shp","fixture-score.pal"];
        const fallback=["mpascrnl.shp","mpascrn.pal"];
        expect(await enter([...mission,...ordinary])).toEqual({image:mission[0],palette:mission[1]});
        expect(await enter(mission)).toEqual({image:mission[0],palette:mission[1]});
        expect(await enter([mission[0],...ordinary])).toEqual({image:ordinary[0],palette:ordinary[1]});
        expect(await enter([mission[0],...fallback])).toEqual({image:fallback[0],palette:fallback[1]});
        expect(await enter([mission[0]])).toBeNull();
        expect(await enter([mission[1],...ordinary])).toEqual({image:ordinary[0],palette:ordinary[1]});
        expect(await enter([...mission,...ordinary],false)).toEqual({image:ordinary[0],palette:ordinary[1]});
    }finally{await screen.onLeave();missionRun.dispose();matchRun.dispose();(Engine as any).vfs=before;}
});

test("score uses the documented complete default campaign pair or an explicit palette with default art",async()=>{
    const before=Engine.vfs;
    const ordinary=new IniFile(`[GDI]
MultiplayerScore.Background=fixture-match.shp
MultiplayerScore.Palette=fixture-score.pal`);
    const paletteOnly=new IniFile(ordinary.toString()+"\nCampaignScore.Palette=fixture-campaign.pal\n");
    const plain=startBranchingCampaign(undefined,undefined,1,s=>s,{edition:"none",rulesOverlay:ordinary});
    const custom=startBranchingCampaign(undefined,undefined,1,s=>s,{edition:"none",rulesOverlay:paletteOnly});
    const stock=terminalSkirmish(false,true,ordinary,true);
    let selected:any,buttons:any[]=[];
    const score=new ScoreScreen({get:(key:string)=>key},{render(node:any){
        const sprite=node.props.children.find((n:any)=>n?.type==="sprite");
        selected=sprite?{image:sprite.props.image,palette:sprite.props.palette}:null;return [{}];
    }},undefined,undefined,{catalog:campaignCatalog});
    score.setController({toggleMainVideo:noop,setMainComponent:noop,showSidebarButtons:noop,hideSidebarButtons:noop,
        setSidebarButtons:(b:any[])=>buttons=b});
    try{
        for(const run of [plain,custom]){run.select("alternate");run.step(100);expect(run.game.status).toBe(2);}
        while(stock.game.status!==2&&stock.game.currentTick<100)stock.turns.doGameTurn(0);
        const launch=createCampaignLaunch(campaignCatalog.campaigns[0],{difficulty:"hard"});
        const enter=async(run:any,files:string[],campaign=true)=>{
            const vfs=new VirtualFileSystem(undefined,{info:noop,warn:noop,error:noop}),archive=new MemArchive();
            for(const n of files)archive.addFile(VirtualFile.fromBytes(n.endsWith(".pal")?
                paletteForIndex(2,[12,34,56]):shpScreen(2,2,2),n));
            vfs.addArchive(archive,"synthetic-default-campaign-pairs.mix");(Engine as any).vfs=vfs;
            await score.onEnter({game:run.game,localPlayer:run.local,singlePlayer:true,tournament:false,
                ...(campaign?{campaignLaunch:launch,campaignState:run.game.getCampaignState()}: {})});
            expect(buttons[0].label).toBe(campaign?"GUI:NextMission":"GUI:Continue");
            await score.onLeave();return selected;
        };
        const defaults=["ascrbkmd.shp","ascore.pal"],match=["fixture-match.shp","fixture-score.pal"],palette="fixture-campaign.pal";
        expect(await enter(plain,[...defaults,...match])).toEqual({image:defaults[0],palette:defaults[1]});
        expect(await enter(custom,[...defaults,...match,palette])).toEqual({image:defaults[0],palette});
        expect(await enter(custom,[...defaults,...match])).toEqual({image:match[0],palette:match[1]});
        expect(await enter(custom,[defaults[1],...match,palette])).toEqual({image:match[0],palette:match[1]});
        expect(await enter(plain,[defaults[0],...match])).toEqual({image:match[0],palette:match[1]});
        expect(await enter(plain,[defaults[0]])).toBeNull();
        expect(await enter(stock,[...defaults,...match],false)).toEqual({image:match[0],palette:match[1]});
    }finally{await score.onLeave();plain.dispose();custom.dispose();stock.dispose();(Engine as any).vfs=before;}
});
