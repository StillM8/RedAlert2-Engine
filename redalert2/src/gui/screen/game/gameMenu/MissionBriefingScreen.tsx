import React from "react";
import { jsx } from "@/gui/jsx/jsx";
import { HtmlView } from "@/gui/jsx/HtmlView";
import { GameMenuScreen } from "@/gui/screen/game/GameMenuScreen";
import type { GameMenuController } from "./GameMenuController";

interface Props {
    title: string;
    mapTitle: string;
    mapName: string;
    text: string;
    backLabel: string;
    onBack(): void;
}

/** An ordinary text-only section within the existing paused HUD content area.
 * Its focusable scroll region and real Back button work with keyboard/touch
 * without needing original artwork or routing a game command. */
export function MissionBriefingPanel({title,mapTitle,mapName,text,backLabel,onBack}: Props) {
    return <section aria-label={title} className="mission-briefing-view" style={{
        boxSizing:"border-box",height:"100%",width:"100%",padding:"12px",display:"flex",flexDirection:"column",
        color:"#fff",background:"rgba(0,0,0,.66)",textAlign:"left",fontSize:"16px",lineHeight:1.45,
    }}>
        <header style={{display:"flex",justifyContent:"space-between",alignItems:"start",gap:"8px",flexShrink:0}}>
            <div style={{minWidth:0,overflowWrap:"anywhere"}}>
                <h2 style={{fontSize:"20px",margin:"0 0 4px"}}>{title}</h2>
                <p style={{fontSize:"14px",margin:"0 0 12px"}}>{mapTitle}{mapName!==mapTitle&&<span> ({mapName})</span>}</p>
            </div>
            <button type="button" onClick={onBack} style={{minWidth:"64px",minHeight:"36px",flexShrink:0,color:"#fff",background:"#303030",border:"1px solid #aaa",cursor:"pointer",touchAction:"manipulation"}}>{backLabel}</button>
        </header>
        <div className="mission-briefing-prose" role="region" aria-label={title} tabIndex={0} style={{
            flex:"1 1 auto",minHeight:0,overflow:"auto",overscrollBehavior:"contain",whiteSpace:"pre-wrap",overflowWrap:"anywhere",
            userSelect:"text",WebkitUserSelect:"text",touchAction:"pan-y",
        }}>{text}</div>
    </section>;
}

/** Keep the existing sprite sidebar slots unchanged on compact mod HUDs. */
export function MissionBriefingShortcut({label,onOpen}:{label:string;onOpen():void}) {
    return <div className="mission-briefing-shortcut" style={{
        width:"100%",height:"100%",display:"flex",alignItems:"center",justifyContent:"center",
    }}>
        <button type="button" onClick={onOpen} style={{
            minHeight:"44px",padding:"8px 20px",fontSize:"16px",fontWeight:"bold",
            color:"#fff",background:"#303030",border:"1px solid #aaa",cursor:"pointer",touchAction:"manipulation",
        }}>{label}</button>
    </div>;
}

export class MissionBriefingScreen extends GameMenuScreen {
    declare controller?: GameMenuController;
    constructor(private strings: {get(key:string):string}, private jsxRenderer: {render(element:any):any[]}) { super(); }

    onEnter(params: {mapTitle:string;mapName:string;text:string}): void {
        const title=this.strings.get("GUI:MissionBriefing");
        const backLabel=this.strings.get("GUI:Back");
        let returning=false;
        const onBack=()=>{
            if(returning)return;
            returning=true;
            void this.controller?.popScreen();
        };
        this.controller?.toggleContentAreaVisibility(true);
        this.controller?.setSidebarButtons([{label:backLabel,isBottom:true,onClick:onBack}]);
        this.controller?.showSidebarButtons();
        const controller=this.controller;
        if(controller)controller.setMainViewFactory(()=>{
            const [component]=this.jsxRenderer.render(jsx(HtmlView,{
                width:"100%",height:"100%",component:MissionBriefingPanel,
                props:{title,mapTitle:params.mapTitle,mapName:params.mapName,text:params.text,backLabel,onBack:controller.captureViewAction(onBack)},
            }));
            return component;
        });
    }

    onLeave(): void {
        this.controller?.hideSidebarButtons();
    }
}
