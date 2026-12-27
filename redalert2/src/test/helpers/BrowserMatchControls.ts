// Authored playable campaign for the browser acceptance script. World simulation,
// canvas event routing, selection, action resolution, command queue and campaign win
// are production code. Colored test pieces / rectangular picking replace retail art.
import "@/setupThreeGlobal";
import { Scene, Vector2 } from "three";
import { HomeScreen } from "@/gui/screen/mainMenu/main/HomeScreen";
import { MenuButton } from "@/gui/component/MenuButton";
import { CampaignSelectionScreen } from "@/gui/screen/mainMenu/campaign/CampaignSelectionScreen";
import { MainMenuScreenType, ScreenType } from "@/gui/screen/ScreenType";
import { HtmlReactElement } from "@/gui/HtmlReactElement";
import { PointerEvents } from "@/gui/PointerEvents";
import { WorldInteraction } from "@/gui/screen/game/worldInteraction/WorldInteraction";
import { UnitSelectionHandler } from "@/gui/screen/game/worldInteraction/UnitSelectionHandler";
import { DefaultActionHandler } from "@/gui/screen/game/worldInteraction/DefaultActionHandler";
import { KeyBinds } from "@/gui/screen/game/worldInteraction/keyboard/KeyBinds";
import { KeyboardHandler } from "@/gui/screen/game/worldInteraction/keyboard/KeyboardHandler";
import { KeyCommandType } from "@/gui/screen/game/worldInteraction/keyboard/KeyCommandType";
import { SelectGroupCmd } from "@/gui/screen/game/worldInteraction/keyboard/command/SelectGroupCmd";
import { EventDispatcher } from "@/util/event";
import { OrderType } from "@/game/order/OrderType";
import { campaignCatalog, startBranchingCampaign } from "./BranchingCampaign";

type Point = {x:number;y:number};
const cell = (rx:number,ry:number) => ({x:112+(rx-20)*50,y:102+(ry-21)*52});
const noop = () => {};
export function mountControls(host:HTMLElement, rightClick:boolean) {
    const nav=document.createElement("nav"), content=document.createElement("section");
    host.replaceChildren(nav,content);
    const strings={get:(_id:string)=>""};
    let sidebar:HtmlReactElement<any>[]=[];
    let pane:HtmlReactElement<any>|undefined;
    function clearSidebar(){for(const w of sidebar) w.unrender(); sidebar=[]; nav.replaceChildren();}
    function setSidebarButtons(buttons:any[]) {
        clearSidebar();
        for (const [i,b] of buttons.entries()){
            const widget=HtmlReactElement.factory(MenuButton,{buttonConfig:b,box:{x:0,y:0,width:195,height:30},onClick:b.onClick});
            widget.setPosition(0,i*31); widget.setSize(195,30); widget.render();
            nav.append(widget.getElement()); sidebar.push(widget);
        }
    }
    const controls:any={toggleMainVideo:noop,showVersion:noop,showSidebarButtons:noop,hideSidebarButtons:noop,
        setSidebarButtons,setMainComponent:(el:HtmlReactElement<any>)=>{
            pane?.unrender(); pane=el; el.setSize(360,"auto"); el.render(); content.replaceChildren(el.getElement());
        },pushScreen:(type:number,params:any)=>{
            if(type!==MainMenuScreenType.CampaignSelection)throw Error("Expected campaign route");
            void selection.onEnter(params);
        }};
    const selection=new CampaignSelectionScreen(strings,{render(element:any){return [
        HtmlReactElement.factory(element.props.component,element.props.props)
    ];}}, {goToScreen(type,params) {
        if(type!==ScreenType.Game || params.campaignLaunch.mapFile!=="beacon.map")throw Error("Not the selected authored mission");
        const m=startBranchingCampaign(undefined,params.gameOpts);
        clearSidebar(); pane?.unrender(); pane=undefined; nav.remove(); content.replaceChildren();
        const canvas=document.createElement("canvas"); canvas.width=512; canvas.height=288; canvas.setAttribute("aria-label","Relay beacon battlefield");
        canvas.oncontextmenu=e=>e.preventDefault();
        content.append(canvas);
        (window as any).controls=wire(canvas,m,rightClick);
    }},undefined,{catalog:campaignCatalog});
    selection.setController(controls);
    const home=new HomeScreen(strings as any,{} as any,"fixture",true);
    home.setController(controls); home.onEnter();
}
function wire(canvas:HTMLCanvasElement,m:ReturnType<typeof startBranchingCampaign>,modern:boolean){
    const {game,local}=m;
    const world:any[]=game.world.getAllObjects();
    const couriers=world.filter((o:any)=>o.name==="MECHANIC").sort((a:any,b:any)=>b.tile.ry-a.tile.ry);
    if(couriers.length!==2)throw Error("Expected two authored couriers");
    const depot=world.find((o:any)=>o.name==="DEPOT")!;
    const units=[...couriers,depot], viewport={x:0,y:0,width:512,height:288};
    const scene={viewport,add:noop,remove:noop};
    const ui=new Scene(), hud={get3DObject:()=>ui};
    const hit=(p:Point)=>units.find((o:any)=>{const s=cell(o.tile.rx,o.tile.ry);return o.isSpawned&&Math.abs(s.x-p.x)<=13&&Math.abs(s.y-p.y)<=13;});
    const intersect={getEntitiesAtScreenBox:(box:any)=>units.filter((o:any)=>{
        const s=cell(o.tile.rx,o.tile.ry); return o.isSpawned&&box.containsPoint(new Vector2(s.x,s.y));
    }).map(gameObject=>({gameObject}))};
    const selection=new UnitSelectionHandler(scene,hud,local,game.getUnitSelection(),intersect,2);
    const action=DefaultActionHandler.factory({createTransientAnim:noop},game.getUnitSelection(),selection,local,game.map,game,game.rules.audioVisual);
    const orders:string[]=[];
    action.onOrder.subscribe(({orderType,target})=>{
        const ids=selection.getSelectedUnits().map((o:any)=>o.id);
        orders.push(OrderType[orderType]);
        if(target.obj) m.actions.orderUnits(ids,orderType,target.obj.id);
        else m.actions.orderUnits(ids,orderType,target.tile.rx,target.tile.ry);
    });
    const point=(x:number,y:number)=>{
        const r=canvas.getBoundingClientRect();return {x:(x-r.x)*canvas.width/r.width,y:(y-r.y)*canvas.height/r.height};
    };
    const pointerEvents=new PointerEvents({getCanvas:()=>canvas,getScenes:()=>[]},{x:0,y:0},document,{
        ...viewport,toCanvasPosition:point,toCanvasClientPosition:point,toCanvasOffset:(x,y)=>({x,y})
    });
    const changed=new EventDispatcher(),frame=new EventDispatcher();
    let hover:any,pos={x:0,y:0},pausedFrames=false;
    const hoverHandler={onHoverChange:changed,getCurrentHover:()=>hover,finish:()=>{hover=undefined;},dispose:noop,
        update(p:Point){
            pos=p;const gameObject=hit(p), tile=game.map.tiles.getByMapCoords(20+Math.round((p.x-112)/50),21+Math.round((p.y-102)/52));
            const next=tile?{tile,gameObject}:undefined;
            if(next?.tile!==hover?.tile || next?.gameObject!==hover?.gameObject){hover=next;changed.dispatch(hoverHandler,next);}
        }};
    const inert={init:noop,dispose:noop,cancel:noop,reset:noop,update:noop,finish:noop,start:noop,handleKeyDown:noop,handleKeyUp:noop};
    const minimap={minimap:{onClick:new EventDispatcher(),onRightClick:new EventDispatcher(),onMouseOver:new EventDispatcher(),onMouseMove:new EventDispatcher(),onMouseOut:new EventDispatcher()}};
    const keys=new KeyBinds(undefined,"",undefined);
    keys.addHotKey(KeyCommandType.TeamCreate_1,512+49); keys.addHotKey(KeyCommandType.TeamSelect_1,49);
    const keyboard=new KeyboardHandler(keys,false);
    keyboard.registerCommand(KeyCommandType.TeamCreate_1,()=>selection.createGroup(1));
    keyboard.registerCommand(KeyCommandType.TeamSelect_1,new SelectGroupCmd(1,selection,{forceShow:noop},
        {computeCameraPanFromTile:(x:number,y:number)=>({x,y})},{setPan:noop}));
    const input=new WorldInteraction(scene,{getPosition:()=>pos,setPointerType:noop},pointerEvents,inert,{...inert,isScrolling:()=>false,resetInput:noop},
        hoverHandler,inert,intersect,selection,action,keyboard,inert,inert,minimap,{},document,{onFrame:frame},{},{value:modern},{value:false},undefined);
    input.init();
    const ctx=canvas.getContext("2d")!;
    function draw(){
        ctx.fillStyle="#152c31";ctx.fillRect(0,0,512,288);ctx.lineWidth=1;ctx.strokeStyle="#28464a";
        for(let x=37;x<512;x+=50){ctx.beginPath();ctx.moveTo(x,0);ctx.lineTo(x,288);ctx.stroke();}
        for(let y=24;y<288;y+=52){ctx.beginPath();ctx.moveTo(0,y);ctx.lineTo(512,y);ctx.stroke();}
        ctx.font="bold 13px system-ui";ctx.fillStyle="#dce8e1";ctx.fillText("RELAY BEACON  /  AUTHORED TEST MAP",12,20);
        for(const [index,u] of units.entries()){
            if(!u.isSpawned)continue;const s=cell(u.tile.rx,u.tile.ry);
            ctx.fillStyle=index===2?"#e19c63":"#78c4b4";ctx.fillRect(s.x-10,s.y-10,20,20);
            if(selection.getSelectedUnits().includes(u)){ctx.strokeStyle="#f2ec95";ctx.lineWidth=2;ctx.strokeRect(s.x-14,s.y-14,28,28);}
            ctx.fillStyle="#142b31";ctx.fillText(["W","E","D"][index],s.x-6,s.y+5);
        }
    }
    const paint=(now:number)=>{if(!pausedFrames)frame.dispatch(null,now);draw();requestAnimationFrame(paint);};requestAnimationFrame(paint);
    function read(){return {mode:modern?"modern":"classic",selected:selection.getSelectedUnits().map((o:any)=>couriers.indexOf(o)),
        tiles:couriers.map((o:any)=>[o.tile.rx,o.tile.ry]),orders:[...orders],...m.status()};}
    return {read,pauseFrames:(yes:boolean)=>{pausedFrames=yes;},step:(n:number)=>{m.step(n);draw();return read();}};
}
