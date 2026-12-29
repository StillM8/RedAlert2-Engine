import "@/setupThreeGlobal";
import * as THREE from "three";
import { UiScene } from "@/gui/UiScene";
import { CanvasMetrics, canvasLogicalToClient } from "@/gui/CanvasMetrics";
import { PointerEvents } from "@/gui/PointerEvents";
import { Pointer } from "@/gui/Pointer";
import { PointerLock } from "@/util/PointerLock";
import { SidebarCard } from "@/gui/screen/game/component/hud/SidebarCard";
import { CombatantUi } from "@/gui/screen/game/CombatantUi";
import { QueueType, ProductionQueue } from "@/game/player/production/ProductionQueue";
import { ObjectType } from "@/engine/type/ObjectType";
import { UpdateQueueAction } from "@/game/action/UpdateQueueAction";
import { SidebarItemTargetType } from "@/gui/screen/game/component/hud/viewmodel/SidebarModel";
import { ActionType } from "@/game/action/ActionType";
export function mount(scale:number,lockPointer=true) {
    const canvas=document.createElement("canvas");canvas.width=1280;canvas.height=720;
    document.body.style.margin="0";document.body.append(canvas);
    canvas.style.width="1280px";canvas.style.height="720px";canvas.style.transformOrigin="0 0";
    canvas.style.transform="scale("+scale+")";
    canvas.style.touchAction="none";
    const viewport={x:0,y:0,width:1280,height:720};
    const scene=new THREE.Scene(),camera=UiScene.createCamera(viewport);camera.updateProjectionMatrix();camera.updateMatrixWorld(true);
    const wrapper={scene,camera,viewport,get3DObject:()=>scene};
    const cd=new CanvasMetrics(canvas,window);cd.init();
    const fakeSprite:any={setVisible(){},getSize(){return {width:16,height:16}},setPosition(){},setFrame(){},getFrameCount(){return 100}};
    const pointer=new Pointer(new PointerLock(canvas,document),fakeSprite,document,canvas,cd,{value:true} as any);
    const pe=new PointerEvents({getCanvas:()=>canvas,getScenes:()=>[wrapper]} as any,pointer.getPosition(),document,cd);pointer.pointerEvents=pe;if(lockPointer){pointer.init();pointer.lock();}
    const gestures: {type:string;button:number;cancelled:boolean;delta:number}[]=[];
    for (const type of ["mousedown","mouseup","wheel"]) pe.addEventListener("canvas",type,e=>gestures.push({type,button:e.button,cancelled:!!e.cancelled,delta:e.wheelDeltaY}));
    const card:any=Object.create(SidebarCard.prototype);card.slotHitboxes=[];
    const root=new THREE.Group();root.position.set(1134,228,-2);scene.add(root);
    const rules=[{name:"TESTPOWER",index:1,type:ObjectType.Building,cost:1200,buildLimit:Infinity},{name:"TESTBARR",index:2,type:ObjectType.Building,cost:600,buildLimit:Infinity}];
    const q=[new ProductionQueue(QueueType.Structures,1,1),new ProductionQueue(QueueType.Armory,1,1)];
    const player:any={credits:10000,buildings:new Set(),getOwnedObjects(){return[];},getOwnedObjectsByType(){return[];}};
    player.production={getQueueForObject:(r:any)=>q[r.index-1], getQueue:(type:number)=>q[type],isAvailableForProduction:()=>true};
    const g:any={rules:{getTechnoByInternalId:(idx:number)=>rules[idx-1]}};
    const hits:string[]=[],hovers:string[]=[],wire:any[]=[];
    const ui:any={worldInteraction:{isEnabled:()=>true,getLastKeyModifiers:()=>undefined},player,
        eva:{play(){}},sound:{play(){}},pushAction:(type:number,configure:any)=>{
            if(type!==ActionType.UpdateQueue)throw Error("unexpected action");
            const a=new UpdateQueueAction(g);a.player=player;configure(a);
            const bytes=a.serialize();
            const decoded=new UpdateQueueAction(g);decoded.player=player;decoded.unserialize(bytes);
            wire.push({description:decoded.print(),bytes:Array.from(bytes)});
            decoded.process();
        }};
    rules.forEach((r,i)=>{
        const slot=new THREE.Group();slot.position.set(i*63,0,0);root.add(slot);
        const hitbox=card.createSlotHitbox({width:60,height:48});hitbox.position.z=-2.25;slot.add(hitbox);
        pe.addEventListener(slot,"click",(event:any)=>{hits.push(r.name);(CombatantUi as any).prototype.handleSidebarSlotClick.call(ui,{target:{type:SidebarItemTargetType.Techno,rules:r},button:event.button,shiftKey:event.shiftKey});});
        pe.addEventListener(slot,"mouseenter",()=>hovers.push(r.name));
    });
    scene.updateMatrixWorld(true);
    (window as any).__sidebarFixture={
        point:(i:number)=>{
            const viewportX=1164+63*i,viewportY=252;
            return {viewportX,viewportY,...canvasLogicalToClient(canvas,viewportX,viewportY)};
        },
        resize:(next:number)=>{canvas.style.transform="scale("+next+")";cd.notifyViewportChange();},
        read:()=>({hits:[...hits],hovers:[...hovers],wire:[...wire],gestures:[...gestures],virtual:{...pointer.getPosition()},lock:document.pointerLockElement===canvas,rect:(()=>{const r=canvas.getBoundingClientRect();return {left:r.left,top:r.top,width:r.width,height:r.height,logicalWidth:canvas.clientWidth,logicalHeight:canvas.clientHeight};})(),queue:q.map(x=>x.captureState())}),
        dispose:()=>{pe.dispose();cd.dispose();pointer.dispose();canvas.remove();}
    };
}
