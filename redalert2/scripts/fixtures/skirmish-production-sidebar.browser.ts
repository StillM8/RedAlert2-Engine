import "../../src/setupThreeGlobal";
import * as THREE from "three";
import { UiScene } from "@/gui/UiScene";
import { CanvasMetrics, canvasLogicalToClient } from "@/gui/CanvasMetrics";
import { PointerEvents } from "@/gui/PointerEvents";
import { SidebarCard } from "@/gui/screen/game/component/hud/SidebarCard";
import { startProductionSidebarGame } from "@/test/helpers/SkirmishProductionSidebar";

// Use the shipping SidebarCard container callback and its real raycast
// hitboxes. The fixture paints simple authored labels in lieu of game art.
(window as any).mountProductionSidebar=(stock:boolean)=>{
    const g=startProductionSidebarGame(stock),canvas=document.createElement("canvas");
    canvas.width=1280;canvas.height=720;document.body.style.margin="0";document.body.append(canvas);
    const viewport={x:0,y:0,width:1280,height:720},scene=new THREE.Scene(),camera=UiScene.createCamera(viewport);
    camera.updateProjectionMatrix();camera.updateMatrixWorld(true);
    const wrapper={scene,camera,viewport,get3DObject:()=>scene};
    const metrics=new CanvasMetrics(canvas,window);metrics.init();
    const pointer=new PointerEvents({getCanvas:()=>canvas,getScenes:()=>[wrapper]} as any,{x:0,y:0},document,metrics);
    const card:any=Object.create(SidebarCard.prototype);
    Object.assign(card,{slotHitboxes:[],pagingOffset:0,props:{slots:6,slotSize:{width:60,height:48},sidebarModel:g.model,
        onSlotClick:(e:any)=>{g.ui.handleSidebarSlotClick(e);g.step();paint();}}});
    const root=new THREE.Group();root.position.set(1134,228,-2);scene.add(root);
    const slots=card.defineChildren();
    for(const el of slots){
        const group=new THREE.Group();group.position.set(el.props.x,el.props.y,0);root.add(group);
        const mesh=el.props.children[0].props.children;
        mesh.position.z=-2.25;group.add(mesh);
        pointer.addEventListener(group,"click",el.props.onClick);
    }
    scene.updateMatrixWorld(true);
    const ctx=canvas.getContext("2d")!;
    function paint(){
        ctx.clearRect(0,0,canvas.width,canvas.height);ctx.fillStyle="#172234";ctx.fillRect(0,0,canvas.width,canvas.height);
        ctx.font="11px sans-serif";
        g.model.activeTab.items.forEach((item,i)=>{
            const x=1134+63*(i%2),y=228+50*Math.floor(i/2);ctx.fillStyle=item.disabled?"#595959":"#447799";
            ctx.fillRect(x,y,60,48);ctx.fillStyle="white";ctx.fillText(item.target.rules.name,x+3,y+25);
        });
    }
    function point(name:string){
        const i=g.model.activeTab.items.findIndex(item=>item.target.rules.name===name);
        if(i<0)throw Error("No visible cameo: "+name);
        return canvasLogicalToClient(canvas,1164+63*(i%2),252+50*Math.floor(i/2));
    }
    paint();
    return {
        read:g.read,point,capture:(name:"SCOUT"|"WORKER")=>{g.capture(name);paint();},setCtrl:g.setCtrl,
        waitPaid:(n:number)=>{g.until(()=>g.read().produced.length>=n);paint();},
        win:()=>{g.attackEnd();paint();},dispose:()=>{pointer.dispose();metrics.dispose();card.onDispose();g.dispose();canvas.remove();}
    };
};
