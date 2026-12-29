import {THREE} from "@/setupThreeGlobal";
import {Engine} from "@/engine/Engine";
import {GAME_PROFILES} from "@/engine/GameProfile";
import {MemArchive} from "@/data/vfs/MemArchive";
import {VirtualFile} from "@/data/vfs/VirtualFile";
import {IniFile} from "@/data/IniFile";
import {GameScreen} from "@/gui/screen/game/GameScreen";
import {ScoreScreen} from "@/gui/screen/mainMenu/score/ScoreScreen";
import {GameTurnManager} from "@/game/GameTurnManager";
import {MainMenuScreenType} from "@/gui/screen/ScreenType";
import {UiScene} from "@/gui/UiScene";
import {JsxRenderer} from "@/gui/jsx/JsxRenderer";
import {makeScoreRenderer} from "@/test/helpers/ScoreOutcomeBrowserView";
import {terminalSkirmish} from "@/test/helpers/TerminalSkirmish";
import {startBranchingCampaign,campaignCatalog} from "@/test/helpers/BranchingCampaign";
import {createCampaignLaunch} from "@/campaign/CampaignSession";
import {resolveSidePresentation} from "@/extensions/ares/AresSides";
import {authoredResultShp} from "@/test/helpers/AuthoredResultBanner";
import {paletteForIndex} from "@/test/helpers/AuthoredSkirmishBackdrop";

const noop=()=>{};
const image="authored-result.shp",palette="authored-result.pal",defaultImage="grfxtxt.shp",defaultPalette="grfxtxt.pal";
const viewport={x:0,y:0,width:48,height:32},plateWidth=24,plateHeight=16;
const color6=[
    [60,4,3],[7,18,57],[1,56,7],[40,40,4],
    [20,55,55],[55,20,55],[55,32,12],[36,36,36],
] as const;
const multiFrameShp=(indices:number[])=>authoredResultShp(plateWidth,plateHeight,indices);
type AssetMode="complete"|"missing-image"|"missing-palette"|"default"|"short-three"|"short-one"|"valid-five";
async function assets(mode:AssetMode){
    const vfs=await Engine.initVfs(undefined,console,GAME_PROFILES.yr),archive=new MemArchive();
    const add=(name:string,bytes:Uint8Array)=>archive.addFile(VirtualFile.fromBytes(bytes,name));
    function pal(base:number){
        const result=paletteForIndex(2,color6[base]);
        for(let i=1;i<4;i++)result.set(color6[base+i],(i+2)*3);
        return result;
    }
    add(defaultImage,multiFrameShp([2,3,4,5]));add(defaultPalette,pal(4));
    if(mode!=="default"&&mode!=="missing-image")
        add(image,multiFrameShp(mode==="short-three"?[2,3,4]:mode==="short-one"?[2]:mode==="valid-five"?[2,3,4,5,2]:[2,3,4,5]));
    if(mode!=="default"&&mode!=="missing-palette")add(palette,pal(0));
    vfs.addArchive(archive,"authored-result-art.mix");
}
function pixels(renderer:any){
    const gl=renderer.getContext(),bytes=new Uint8Array(viewport.width*viewport.height*4);
    gl.readPixels(0,0,viewport.width,viewport.height,gl.RGBA,gl.UNSIGNED_BYTE,bytes);
    const count=Array(8).fill(0), bounds=[viewport.width,viewport.height,-1,-1];
    for(let i=0;i<bytes.length;i+=4)for(let c=0;c<color6.length;c++){
        if(color6[c].every((v,j)=>Math.abs(v*4-bytes[i+j])<=3)){
            count[c]++;const x=i/4%viewport.width,y=viewport.height-1-Math.floor(i/4/viewport.width);
            bounds[0]=Math.min(bounds[0],x);bounds[1]=Math.min(bounds[1],y);bounds[2]=Math.max(bounds[2],x);bounds[3]=Math.max(bounds[3],y);
        }
    }
    return {count,bounds,error:gl.getError()};
}
async function run(kind:"stock"|"lan"|"campaign",lose:boolean,mode:AssetMode){
    await assets(mode);
    const overlay=new IniFile(mode==="default"?"":`[GDI]\nGraphicalText.Image=${image}\nGraphicalText.Palette=${palette}`);
    const campaign=kind==="campaign",solo=kind!=="lan";
    const source=campaign?startBranchingCampaign(undefined,undefined,lose?2:1,s=>s,{edition:"none",rulesOverlay:overlay},true,false,true)
        :terminalSkirmish(false,solo,overlay,solo,lose);
    const {game,local}=source;
    const turns=solo?source.turns:new GameTurnManager(game);
    const scene=UiScene.factory(viewport),renderer=new THREE.WebGLRenderer({antialias:false,preserveDrawingBuffer:true});
    renderer.setSize(viewport.width,viewport.height,false);renderer.setClearColor(0,1);
    const jsxRenderer=new JsxRenderer(Engine.images,Engine.palettes,scene.getCamera());
    const side=resolveSidePresentation(local.country.sideDefinition,local.country.side);
    let route:any,end:Promise<void>|undefined,renderedFrame:number|undefined,left=0;
    const screen:any=Object.create(GameScreen.prototype);
    Object.assign(screen,{isSinglePlayer:solo,isLanGame:!solo,returnTo:{screenType:MainMenuScreenType.Skirmish,params:{}},
        localPrefs:{getItem:noop,removeItem:noop},gameTurnMgr:turns,gameAnimationLoop:{stop:noop},
        lanMatchSession:{leaveRoom:()=>left++},controller:{goToScreen:(_s:any,p:any)=>route=p.route},
        campaignLaunch:campaign?createCampaignLaunch(campaignCatalog.campaigns[0],{difficulty:"hard"}):undefined,
        sidePresentation:side,viewport:{value:viewport},uiScene:scene,
        jsxRenderer:{render(node:any){
            // Production component tree/SHP/palette/renderer, merely capture
            // the actual sprite's frame prop for diagnosis alongside real pixels.
            const [popup]=jsxRenderer.render(node);
            const [sprite]=popup.getRenderableContainer().getChildren();
            renderedFrame=sprite.getFrame();
            return [popup];
        }}});
    const onEnd=()=>{end=screen.onGameEnd(game,local,undefined,undefined);};
    game.onEnd.subscribe(onEnd);
    try{
        if("step" in source){source.step(3);source.select("alternate");source.step(100);}
        else for(let i=0;i<100&&game.status!==2;i++)turns.doGameTurn(0);
        if(!end)throw Error("Actual terminal event missing");
        scene.create3DObject();scene.update(0);renderer.render(scene.getScene(),scene.getCamera());
        const active=pixels(renderer);
        await end;
        scene.update(0);renderer.render(scene.getScene(),scene.getCamera());const removed=pixels(renderer);
        if(route?.screenType!==MainMenuScreenType.Score)throw Error("Actual terminal did not route to score");
        const view=document.createElement("section"),nav=document.createElement("nav");document.body.replaceChildren(view,nav);
        let next:any,back:any;
        const score=new ScoreScreen({get:(k:string)=>k==="gui:gameresultvictory"?"Victory!":k},makeScoreRenderer(view),
            {getLastGameReport:()=>undefined},undefined,{goToScreen:(s,p)=>next={screen:s,map:p.campaignLaunch?.mapFile}},{catalog:campaignCatalog});
        score.setController({toggleMainVideo:noop,setMainComponent:noop,showSidebarButtons:noop,hideSidebarButtons:noop,
            goToScreen:(s,p)=>back={screen:s,params:p},
            setSidebarButtons:(bs:any[])=>{for(const b of bs){const btn=document.createElement("button");btn.textContent=b.label;btn.onclick=b.onClick;nav.append(btn);}}});
        await score.onEnter(route.params);
        const buttons=Array.from(nav.querySelectorAll("button")).map(b=>b.textContent);
        nav.querySelector("button")?.click();await score.onLeave();
        return {kind,lose,mode,active,removed,renderedFrame,buttons,next:next??null,back:back??null,
            campaign:game.campaignMode,victory:game.campaignResult?.victory??!local.defeated,localDefeat:local.defeated,
            roster:game.gameOpts.humanPlayers.length+"/"+game.gameOpts.aiPlayers.filter(Boolean).length,left,
            side:{image:side.graphicalTextImage,palette:side.graphicalTextPalette},campaignState:!!route.params.campaignState};
    }finally{game.onEnd.unsubscribe(onEnd);scene.destroy();renderer.dispose();source.dispose();}
}
Object.assign(window,{runAresResultBanner:run});
