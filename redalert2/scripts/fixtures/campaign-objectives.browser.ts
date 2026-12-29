import "@/setupThreeGlobal";
import * as THREE from "three";
import React from "react";
import { createRoot } from "react-dom/client";
import { Engine } from "@/engine/Engine";
import { MapFile } from "@/data/MapFile";
import { EventDispatcher } from "@/util/event";
import { MenuButton } from "@/gui/component/MenuButton";
import { GameMenu } from "@/gui/screen/game/GameMenu";
import { GameScreen } from "@/gui/screen/game/GameScreen";
import { GameMenuHomeScreen } from "@/gui/screen/game/gameMenu/GameMenuHomeScreen";
import { MissionBriefingScreen } from "@/gui/screen/game/gameMenu/MissionBriefingScreen";
import { ScreenType } from "@/gui/screen/game/gameMenu/ScreenType";
import { JsxRenderer } from "@/gui/jsx/JsxRenderer";
import { UiObject } from "@/gui/UiObject";
import { UiScene } from "@/gui/UiScene";
import { HtmlContainer } from "@/gui/HtmlContainer";
import { objectiveCases, prepareObjectivesFixture, longText } from "@/test/helpers/CampaignObjectivesFixture";
import { startBranchingCampaign } from "@/test/helpers/BranchingCampaign";
import { startAuthoredNpatchSkirmish } from "@/test/helpers/AuthoredNpatchSkirmish";
import { rules, art, solidOverlayPack } from "@/test/helpers/AuthoredRelayContent";

function skirmish(){
    const map=new MapFile().fromString(`[Basic]
MultiplayerOnly=yes
[Map]
Size=0,0,32,32
LocalSize=2,3,27,26
Theater=SNOW
[IsoMapPack5]
[OverlayPack]
1=${solidOverlayPack(255)}
[OverlayDataPack]
1=${solidOverlayPack(0)}
[Waypoints]
0=25025
1=37037
[Structures]
0=Blue,DEPOT,256,25,25,0,None,0,0,1,Guard,0,0,0,0,0
1=Amber,DEPOT,256,36,32,0,None,0,0,1,Guard,0,0,0,0,0`);
    return startAuthoredNpatchSkirmish(rules.clone(),map,"none",art.clone());
}

(window as any).runMissionObjectives=async(index:number)=>{
    const c=objectiveCases[index],f=prepareObjectivesFixture(c);
    const originalVfs=Engine.vfs;Engine.vfs=f.vfs;
    const live=c.name==="skirmish"?skirmish():startBranchingCampaign(undefined,f.opts,1,undefined,undefined,true,false,true);
    const game=live.game,local=c.name==="observer"?undefined:live.local;
    // Real game/campaign state and the actual shipping menu event binding.
    // Only HUD art and unrelated pointer/audio hardware are replaced by
    // authored DOM controls, not the menu, controller, view or turn manager.
    live.turns.doGameTurn(0);live.turns.doGameTurn(live.turns.getTurnMillis());
    const root=document.createElement("main");root.id="ra2web-root";root.style.position="relative";root.style.userSelect="none";
    const nav=document.createElement("nav");nav.style.cssText="position:absolute;left:500px;top:0;width:160px;height:320px";
    document.body.replaceChildren(root,nav);const navRoot=createRoot(nav);
    const scene=UiScene.factory({x:0,y:0,width:700,height:320});
    const jsxRenderer=new JsxRenderer(new Map(),new Map(),scene.getCamera());
    const contentArea=new UiObject(new THREE.Object3D(),new HtmlContainer());
    contentArea.getHtmlContainer()!.setSize(480,300);scene.add(contentArea);scene.create3DObject();
    root.append(scene.getHtmlContainer()!.getElement()!);
    let currentContent:UiObject|undefined;
    const optionClick=new EventDispatcher(),diploClick=new EventDispatcher();
    const hud={
        onOptButtonClick:optionClick.asEvent(),onDiploButtonClick:diploClick.asEvent(),
        showSidebarMenu(buttons:any[]){
            navRoot.render(React.createElement(React.Fragment,null,...buttons.map((b,i)=>React.createElement(MenuButton,{
                key:i,buttonConfig:b,box:{x:0,y:b.isBottom?280:i*34,width:160,height:32},onClick:b.onClick,
            }))));
        },
        hideSidebarMenu(){navRoot.render(null);},
        setMenuContentComponent(component?:UiObject){
            if(currentContent){contentArea.remove(currentContent);currentContent.destroy();}
            currentContent=component;if(component)contentArea.add(component);
        },
        toggleMenuContentVisibility(visible:boolean){contentArea.setVisible(visible);},
    };
    const strings={get:(key:string)=>({
        "GUI:MissionBriefing":"Mission Briefing","GUI:Back":"Back","GUI:Options":"Options",
        "GUI:SaveGame":"Save Game","GUI:Fullscreen":"Fullscreen","GUI:AbortMission":"Abort Mission",
        "GUI:ResumeMission":"Resume Mission",
    } as any)[key]??key};
    const screens=new Map<number,any>([
        [ScreenType.Home,new GameMenuHomeScreen(strings,{isAvailable:()=>true,toggle(){}} as any,jsxRenderer)],
        // Number fallback is for a baseline fixture where the new enum was
        // absent; the previous GameMenu/Home still cannot route to this view.
        [ScreenType.MissionBriefing??7,new MissionBriefingScreen(strings,jsxRenderer)],
    ]);
    const menu=new GameMenu(screens,game,local,undefined,undefined,true,false);
    let opened=0,cancelled=0,quit=0,saves=0,worldEnabled=true,locked=true;
    const realScreen:any={
        isSinglePlayer:true,gameTurnMgr:live.turns,pointer:{lock(){locked=true;},unlock(){locked=false;}},
        playerUi:{worldInteraction:{setEnabled(value:boolean){worldEnabled=value;}}},
        mixer:{setMuted(){}},
    };
    (GameScreen.prototype as any).initGameMenuEvents.call(realScreen,menu,undefined,game,local,live.queue,undefined);
    menu.onOpen.subscribe(()=>opened++);menu.onCancel.subscribe(()=>cancelled++);
    menu.onQuit.subscribe(()=>quit++);menu.onSave.subscribe(()=>saves++);
    menu.init(hud);
    const until=async(predicate:()=>boolean,label:string)=>{for(let i=0;i<60&&!predicate();i++)await new Promise(r=>setTimeout(r,16));if(!predicate())throw Error(label+" did not appear");};
    const button=(label:string)=>[...nav.querySelectorAll("button")].find(b=>b.textContent===label);
    const shortcut=()=>root.querySelector<HTMLButtonElement>(".mission-briefing-shortcut button");
    const snap=()=>({tick:game.currentTick,hash:game.getHash(),prng:game.prng.getHash(),desired:game.desiredSpeed.value,opened,cancelled,quit,saves,worldEnabled,locked});
    const before=snap();let first:any=null,back:any=null,second:any=null,text:string|null=null,scroll=false,escaped=false,focusable=false,hasButton=false,closed=false,correctHeading=false,readableControl=false;
    try{
        optionClick.dispatch(hud);
        await until(()=>!!button("Resume Mission"),"pause menu");
        // Separate React roots may commit on adjacent browser frames.
        await new Promise(r=>setTimeout(r,64));
        const paused=snap();hasButton=!!shortcut();
        if(hasButton){
            const startStyle=getComputedStyle(shortcut()!);
            readableControl=startStyle.color==="rgb(255, 255, 255)"&&startStyle.backgroundColor==="rgb(48, 48, 48)";
            shortcut()!.click();await until(()=>!!root.querySelector(".mission-briefing-view"),"briefing pane");
            first=snap();
            const prose=root.querySelector<HTMLElement>(".mission-briefing-prose")!;
            text=prose.textContent;escaped=!prose.querySelector("checkpoint");
            correctHeading=!!root.querySelector(".mission-briefing-view header")?.textContent?.includes(game.gameOpts.mapName);
            prose.focus();focusable=document.activeElement===prose&&prose.getAttribute("role")==="region"&&getComputedStyle(prose).userSelect==="text";
            if(c.name==="long"){prose.scrollTop=100;scroll=prose.scrollTop>0&&prose.scrollHeight>prose.clientHeight;}
            // Actual HTML Back returns to paused home, without onCancel.
            root.querySelector<HTMLButtonElement>(".mission-briefing-view button")!.click();
            await until(()=>!!button("Resume Mission")&&!!shortcut()&&!root.querySelector(".mission-briefing-view"),"paused home after Back");
            back=snap();shortcut()!.click();await until(()=>!!root.querySelector(".mission-briefing-view"),"second briefing visit");
            second=snap();button("Back")!.click();await until(()=>!!button("Resume Mission")&&!!shortcut()&&!root.querySelector(".mission-briefing-view"),"paused home after sidebar Back");
        }
        const lastPaused=snap();button("Resume Mission")!.click();
        await until(()=>!button("Resume Mission")&&!menu.getCurrentScreen(),"resumed HUD");
        closed=true;const resumed=snap();
        return {name:c.name,hasButton,text,scroll,escaped,focusable,correctHeading,readableControl,closed,before,paused,first,back,second,lastPaused,resumed,
            campaign:game.campaignMode,lookupMap:game.gameOpts.mapName,owned:!!local,queue:live.queue.peekAll().length};
    }finally{
        menu.dispose();navRoot.unmount();scene.destroy();live.turns.dispose();game.dispose();Engine.vfs=originalVfs;root.remove();nav.remove();
    }
};
