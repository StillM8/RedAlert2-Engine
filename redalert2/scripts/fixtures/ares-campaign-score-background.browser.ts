import { THREE } from "../../src/setupThreeGlobal";
import { Engine } from "@/engine/Engine";
import { GAME_PROFILES } from "@/engine/GameProfile";
import { MemArchive } from "@/data/vfs/MemArchive";
import { VirtualFile } from "@/data/vfs/VirtualFile";
import { IniFile } from "@/data/IniFile";
import { ScoreScreen } from "@/gui/screen/mainMenu/score/ScoreScreen";
import { GameScreen } from "@/gui/screen/game/GameScreen";
import { GameTurnManager } from "@/game/GameTurnManager";
import { MainMenuScreenType } from "@/gui/screen/ScreenType";
import { UiScene } from "@/gui/UiScene";
import { JsxRenderer } from "@/gui/jsx/JsxRenderer";
import type { JsxElement } from "@/gui/jsx/jsx";
import { makeScoreRenderer } from "@/test/helpers/ScoreOutcomeBrowserView";
import { terminalSkirmish } from "@/test/helpers/TerminalSkirmish";
import { startBranchingCampaign,campaignCatalog } from "@/test/helpers/BranchingCampaign";
import { createCampaignLaunch } from "@/campaign/CampaignSession";
import { shpScreen,paletteForIndex } from "@/test/helpers/AuthoredSkirmishBackdrop";

const noop=()=>{};
const custom="authored-match.shp",customPal="authored-score.pal",mission="authored-mission.shp",missionPal="authored-campaign.pal";
const fallback="mpascrnl.shp",fallbackPal="mpascrn.pal";
const overlayText=`[GDI]
MultiplayerScore.Background=${custom}
MultiplayerScore.Palette=${customPal}
CampaignScore.Background=${mission}`;
type PaletteChoice="legacy"|"distinct"|"missing";
const colors={match:[240,16,12],mission:[28,72,228],fallback:[4,224,28],wrong:[160,160,16],customMission:[80,220,220]};
const width=32,height=24,plateW=24,plateH=16;

async function actualTerminal(kind:"stock"|"lan"|"campaign",choice:PaletteChoice,config?:{overlay:IniFile;transformMap?:(text:string)=>string}){
    const overlay=config?.overlay??new IniFile(overlayText+(choice==="legacy"?"":"\nCampaignScore.Palette="+missionPal));
    const campaign=kind==="campaign",solo=kind!=="lan";
    const source=campaign ? startBranchingCampaign(undefined,undefined,1,config?.transformMap??(s=>s),{edition:"none",rulesOverlay:overlay},true,false,true)
        : terminalSkirmish(false,solo,overlay,solo);
    const game=source.game,local=source.local;
    // Campaign and solo stock use their real fixture turn managers. For
    // offline two-human LAN score routing, use the normal non-solo manager.
    const turns=solo?source.turns:new GameTurnManager(game);
    const screen:any=Object.create(GameScreen.prototype);
    let route:any,end:Promise<void>|undefined,left=0;
    Object.assign(screen,{isSinglePlayer:solo,isLanGame:!solo,returnTo:{screenType:MainMenuScreenType.Skirmish,params:{}},
        localPrefs:{getItem:noop,removeItem:noop},gameTurnMgr:turns,gameAnimationLoop:{stop:noop},
        lanMatchSession:{leaveRoom:()=>left++},controller:{goToScreen:(_s:any,p:any)=>route=p.route},
        campaignLaunch:campaign?createCampaignLaunch(campaignCatalog.campaigns[0],{difficulty:"hard"}):undefined});
    const handle=()=>{end=screen.onGameEnd(game,local,undefined,undefined);};
    game.onEnd.subscribe(handle);
    if("step" in source){source.step(3);source.select("alternate");source.step(100);}
    else for(let i=0;i<100&&game.status!==2;i++)turns.doGameTurn(0);
    if(!end)throw Error("Actual terminal event missing: "+kind);
    await end;
    if(!route)throw Error("Terminal score route missing: "+kind);
    return {params:route.params,source,game,local,left,dispose(){game.onEnd.unsubscribe(handle);source.dispose();}};
}
async function authoredAssets(mode:"all"|"no-mission"|"no-match"|"fallback"|"none"|"no-palette"|"mission-only",choice:PaletteChoice){
    const vfs=await Engine.initVfs(undefined,console,GAME_PROFILES.yr);
    const archive=new MemArchive();
    function addImage(name:string,index:number){
        const bytes=shpScreen(plateW,plateH,index);archive.addFile(VirtualFile.fromBytes(bytes,name));
    }
    function addPalette(name:string,index:number,rgb:readonly [number,number,number]){
        const bytes=paletteForIndex(index,rgb);archive.addFile(VirtualFile.fromBytes(bytes,name));
    }
    // Keep legacy fixtures' two colors in the same authored palette.
    const common=paletteForIndex(2,[60,4,3]);
    // With the separate authored key, reusing ordinary palette index 3
    // produces a conspicuously wrong yellow. The mission palette is blue.
    common.set(choice==="legacy"?[7,18,57]:[40,40,4],3*3);
    if(mode!=="none"&&mode!=="mission-only"){
        addImage(fallback,4);addPalette(fallbackPal,4,[1,56,7]);
    }
    if(mode==="all"||mode==="no-mission"||mode==="no-match"){
        if(mode!=="no-match")addImage(custom,2);
        archive.addFile(VirtualFile.fromBytes(common,customPal));
    }
    if(mode==="no-palette")addImage(custom,2);
    if(mode==="all"||mode==="no-match"||mode==="no-palette"||mode==="mission-only")addImage(mission,3);
    if(choice==="distinct")addPalette(missionPal,3,[7,18,57]);
    vfs.addArchive(archive,"authored-score-art.mix");
    // Production Gui passes these lazy collections to JsxRenderer; the
    // independently authored files are decoded directly from the real VFS.
    return {vfs,images:Engine.images,palettes:Engine.palettes,files:archive.listFiles()};
}
function readPixels(renderer:any){
    const gl=renderer.getContext(),pixels=new Uint8Array(width*height*4);
    gl.readPixels(0,0,width,height,gl.RGBA,gl.UNSIGNED_BYTE,pixels);
    const count:Record<string,number>={match:0,mission:0,fallback:0,wrong:0,customMission:0};
    for(let i=0;i<pixels.length;i+=4)for(const [name,rgb] of Object.entries(colors)){
        if(rgb.every((v,j)=>Math.abs(v-pixels[i+j])<=3))count[name]++;
    }
    return {count,error:gl.getError()};
}

(window as any).runCampaignScoreBackground=async(kind:"stock"|"lan"|"campaign",mode:"all"|"no-mission"|"no-match"|"fallback"|"none"|"no-palette"|"mission-only",choice:PaletteChoice="legacy")=>{
    const live=await actualTerminal(kind,choice),assets=await authoredAssets(mode,choice);
    const descriptor=live.local.country.sideDefinition;
    if(descriptor?.campaignScore?.background!==mission||descriptor?.multiplayerScoreBackground!==custom)
        throw Error("Authored side INI did not reach actual country: "+JSON.stringify(descriptor));
    return renderTerminalScore(live,assets,{kind,mode,choice});
};

async function renderTerminalScore(live:Awaited<ReturnType<typeof actualTerminal>>,assets:Awaited<ReturnType<typeof authoredAssets>>,context:Record<string,unknown>){
    const descriptor=live.local.country.sideDefinition;
    const view=document.createElement("section"),nav=document.createElement("nav");document.body.replaceChildren(view,nav);
    const renderer=new THREE.WebGLRenderer({antialias:false,preserveDrawingBuffer:true});
    renderer.setSize(width,height,false);renderer.setClearColor(0,1);document.body.appendChild(renderer.domElement);
    const scene=UiScene.factory({x:0,y:0,width,height}),jsxRenderer=new JsxRenderer(assets.images,assets.palettes,scene.getCamera());
    const tableRenderer=makeScoreRenderer(view);
    let selected:any,rootDestination:any,menuDestination:any,reports=0;
    const score=new ScoreScreen({get:(k:string)=>k==="gui:gameresultvictory"?"Victory!":k},{
        render(node:JsxElement){
            const children=Array.isArray(node.props.children)?node.props.children:[node.props.children];
            const sprite=children.find(n=>n?.type==="sprite");
            selected=sprite?{image:sprite.props.image,palette:sprite.props.palette}:null;
            if(sprite){
                // Render precisely the actual ScoreScreen-supplied sprite
                // with the production JSX/SHP/palette/batching pipeline.
                const [obj]=jsxRenderer.render(sprite);scene.add(obj);
            }
            return tableRenderer.render(node);
        }
    },{getLastGameReport:()=>{reports++;return undefined;}},undefined,
        {goToScreen:(s,p)=>rootDestination={screen:s,map:p.campaignLaunch?.mapFile}},{catalog:campaignCatalog});
    score.setController({toggleMainVideo:noop,setMainComponent:noop,showSidebarButtons:noop,hideSidebarButtons:noop,
        goToScreen:(s,p)=>menuDestination={screen:s,params:p},
        setSidebarButtons:(bs:any[])=>{
            nav.replaceChildren();for(const b of bs){const btn=document.createElement("button");btn.textContent=b.label;btn.onclick=b.onClick;nav.append(btn);}
        }});
    try{
        await score.onEnter(live.params);
        scene.create3DObject();scene.update(0);renderer.render(scene.getScene(),scene.getCamera());
        const pixels=readPixels(renderer),buttons=Array.from(nav.querySelectorAll("button")).map(b=>b.textContent);
        nav.querySelector("button")?.click();await score.onLeave();
        return {...context,selected,pixels,buttons,text:view.querySelector(".game-result")?.textContent,
            rootDestination:rootDestination??null,menuDestination:menuDestination??null,reports,left:live.left,
            gameCampaign:live.game.campaignMode,roster:live.game.gameOpts.humanPlayers.length+"/"+live.game.gameOpts.aiPlayers.filter(Boolean).length,files:assets.files,actualMetadata:{background:descriptor?.campaignScore?.background??null,match:descriptor?.multiplayerScoreBackground??null,palette:descriptor?.campaignScore?.palette??null,side:descriptor?.id??null,order:descriptor?.order??null}};
    }finally{scene.destroy();renderer.dispose();live.dispose();}
}

// The default names below are documented identifiers only: the actual pixels
// are newly authored, unrelated tiny plates and palettes, not retail art.
type DefaultSide="allied"|"soviet"|"other";
type DefaultMode="defaults"|"palette-only"|"palette-only-missing"|"palette-only-no-image"|"default-image-missing"|"default-palette-missing"|
    "explicit-image-only"|"explicit-image-only-no-default"|"explicit-image-missing"|"no-pair";
const defaultArt:Record<DefaultSide,{image:string;palette:string;rgb:[number,number,number]}>={
    allied:{image:"ascrbkmd.shp",palette:"ascore.pal",rgb:[7,18,57]},
    soviet:{image:"sscrbkmd.shp",palette:"sscore.pal",rgb:[1,56,7]},
    other:{image:"sycrbkmd.shp",palette:"yscore.pal",rgb:[40,40,4]},
};
(window as any).runCampaignDefaultScoreBackground=async(kind:"stock"|"lan"|"campaign",side:DefaultSide,mode:DefaultMode)=>{
    if(kind!=="campaign"&&side!=="allied")throw Error("Ordinary fixture uses allied human");
    const section=side==="allied"?"GDI":side==="soviet"?"Nod":"FourthSide";
    const extraSide=side==="other"?"[Sides]\nFourthSide=Violet\n[Countries]\n3=Violet\n[Violet]\nSide=FourthSide\nMultiplay=yes\n":"";
    const explicitImage=mode.startsWith("explicit-image"),explicitPalette=mode.startsWith("palette-only");
    const overlay=new IniFile(extraSide+`[${section}]
MultiplayerScore.Background=${custom}
MultiplayerScore.Palette=${customPal}`+(explicitImage?"\nCampaignScore.Background="+mission:"")+(explicitPalette?"\nCampaignScore.Palette="+missionPal:""));
    const country=side==="soviet"?"Ochre":side==="other"?"Violet":"Indigo";
    const transformMap=(text:string)=>text.replace(/(\[Lead\]\nCountry=)Indigo/,"$1"+country);
    const live=await actualTerminal(kind,"legacy",{overlay,transformMap});
    const vfs=await Engine.initVfs(undefined,console,GAME_PROFILES.yr),archive=new MemArchive();
    const image=(name:string,index:number)=>archive.addFile(VirtualFile.fromBytes(shpScreen(plateW,plateH,index),name));
    const palette=(name:string,index:number,rgb:[number,number,number])=>archive.addFile(VirtualFile.fromBytes(paletteForIndex(index,rgb),name));
    if(mode!=="no-pair"){
        image(custom,2);const ordinary=paletteForIndex(2,[60,4,3]);ordinary.set([40,40,4],3*3);
        archive.addFile(VirtualFile.fromBytes(ordinary,customPal));
    }
    // Mount every other side's complete default pair as a wrong-choice trap.
    for(const [id,art] of Object.entries(defaultArt)){
        if(id!==side||!["default-image-missing","palette-only-no-image"].includes(mode))image(art.image,3);
        if(id!==side||!["default-palette-missing","explicit-image-only-no-default","no-pair"].includes(mode))
            palette(art.palette,3,art.rgb);
    }
    if(explicitImage&&mode!=="explicit-image-missing")image(mission,3);
    if(mode==="palette-only"||mode==="palette-only-no-image")palette(missionPal,3,[20,55,55]);
    vfs.addArchive(archive,"authored-default-score-art.mix");
    return renderTerminalScore(live,{vfs,images:Engine.images,palettes:Engine.palettes,files:archive.listFiles()},
        {kind,side,mode});
};
