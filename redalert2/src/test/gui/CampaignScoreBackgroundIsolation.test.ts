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
