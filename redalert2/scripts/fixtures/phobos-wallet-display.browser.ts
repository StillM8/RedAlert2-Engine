import "@/setupThreeGlobal";
import * as THREE from "three";
import {Strings} from "@/data/Strings";
import {IniFile} from "@/data/IniFile";
import {creditCurrency} from "@/extensions/phobos/ImpactCreditDisplay";
import {EventType} from "@/game/event/EventType";
import {PhobosCreditDisplayHandler} from "@/engine/renderable/fx/handler/PhobosCreditDisplayHandler";
import {RenderableContainer} from "@/engine/gfx/RenderableContainer";
import {walletCampaign} from "@/test/helpers/PhobosImpactWallet";

interface Options{amount?:string;viewer?:"owner"|"enemy"|"ally";houses?:string;covered?:boolean;atFirer?:boolean;
    offset?:string;stock?:boolean;currency?:string;display?:boolean;zoom?:number; source?:"captured"|"removed";}
const canvas=document.createElement("canvas");document.body.append(canvas);
const width=520,height=300,renderer=new THREE.WebGLRenderer({canvas,antialias:false,preserveDrawingBuffer:true});
renderer.setPixelRatio(1);renderer.setSize(width,height,false);renderer.setClearColor(0,1);
const scene=new THREE.Scene(),container=new RenderableContainer(scene);
const camera=new THREE.OrthographicCamera(-1040,1040,600,-600,1,8000),view={camera,viewport:{width,height,x:0,y:0}};
let switched=false;
let b:ReturnType<typeof walletCampaign>,handler:PhobosCreditDisplayHandler,stop=()=>{},born:number|undefined;
const w=window as any,pixels=new Uint8Array(width*height*4);
w.mountCreditVisual=(o:Options={})=>{
    handler?.dispose();stop();b?.dispose();born=undefined;switched=!!o.source;
    b=walletCampaign({amount:o.amount??"25",delayed:true,capture:o.source==="captured",destroySourceOnSelect:o.source==="removed",edition:o.stock?"none":"0.4.0.2",displayIni:
        "TransactMoney.Display="+(o.display===false?"no":"yes")+"\nTransactMoney.Display.AtFirer="+(o.atFirer?"yes":"no")+
        "\nTransactMoney.Display.Houses="+(o.houses??"all")+"\nTransactMoney.Display.Offset="+(o.offset??"0,0")});
    const point=new THREE.Vector3().copy(b.depot.position.worldPosition);
    camera.position.copy(point).add(new THREE.Vector3(1700,2100,1300));
    camera.lookAt(point);camera.zoom=o.zoom??1;camera.updateProjectionMatrix();camera.updateMatrixWorld();
    const v=o.viewer==="enemy"||o.viewer==="ally"?b.depot.owner:b.local;
    stop=b.game.events.subscribe(EventType.PhobosImpactCreditDisplay,e=>{
        born=e.frame;
        // Change only the observer's visual conditions after the player order has resolved.
        if(o.viewer==="ally")b.game.alliances.forceAlliance(b.local,v);
        const sh=b.game.mapShroudTrait.getPlayerShroud(v);
        if(o.covered)sh.reset();else sh.revealAll();
    });
    const ui=new IniFile("[ToolTips]\nCostLabel="+(o.currency?"TXT:CHITS":"<none>"));
    const strings=new Strings(o.currency?{"TXT:CHITS":o.currency}:{});
    handler=new PhobosCreditDisplayHandler(b.game as any,v,{addEffect(fx){fx.setContainer(container);container.add(fx);}},
        view,creditCurrency(ui.getSection("ToolTips")!.getString("CostLabel"),strings));
    handler.init();
};
function activate(){b.fire();
    if(switched){b.step();if(b.read().shots!==1)throw Error("Selection did not occur in flight");b.selectShooter();}
    for(let i=0;i<90&&born===undefined&&b.read().hp===4000;i++)b.step();
}
for(const [label,run] of [["Place order",activate],["Next turn",()=>b.step()],["Five turns",()=>b.step(5)]] as const){
    const btn=document.createElement("button");btn.textContent=label;btn.onclick=run;document.body.append(btn);
}
w.advanceCreditVisual=(n:number)=>b.step(n);
w.readCreditVisual=()=>{
    container.update(0);renderer.render(scene,camera);
    const gl=renderer.getContext();gl.readPixels(0,0,width,height,gl.RGBA,gl.UNSIGNED_BYTE,pixels);
    if(gl.getError()!==gl.NO_ERROR)throw Error("GPU readback failed");
    let red=0,green=0,left=width,top=height,right=-1,bottom=-1;
    for(let i=0;i<pixels.length;i+=4){
        const r=pixels[i],g=pixels[i+1],bl=pixels[i+2];
        const isRed=r>45&&r>2*g&&r>2*bl,isGreen=g>45&&g>2*r&&g>2*bl;
        if(!isRed&&!isGreen)continue;
        red+=+isRed;green+=+isGreen;
        const x=(i/4)%width,y=height-1-Math.floor((i/4)/width);
        left=Math.min(left,x);right=Math.max(right,x);top=Math.min(top,y);bottom=Math.max(bottom,y);
    }
    return {red,green,left,right,top,bottom,children:scene.children.length,frame:b.game.currentTick,born,credits:b.read().credits,enemyCredits:b.depot.owner.credits,sourceGone:b.shooter.isDestroyed};
};
w.closeCreditVisual=()=>{handler?.dispose();stop();b?.dispose();renderer.dispose();};
