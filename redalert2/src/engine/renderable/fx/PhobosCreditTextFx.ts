import * as THREE from "three";
import type {PhobosImpactCreditDisplayEvent} from "@/game/event/PhobosImpactCreditDisplayEvent";

type View={camera:THREE.OrthographicCamera;viewport:{width:number;height:number}};
/** Billboard in the map renderer. Texture and offsets are measured in client pixels, not leptons. */
export class PhobosCreditTextFx {
    private sprite?:THREE.Sprite;
    private container?:{remove(fx:PhobosCreditTextFx):void};
    private removeAfterFrame=false;
    private dead=false;
    private age=0;
    private readonly direction=new THREE.Vector3();
    constructor(private readonly event:PhobosImpactCreditDisplayEvent,private readonly currency:string,
        private readonly view:View,private readonly tick:()=>number,private readonly onDone:()=>void){}
    setContainer(c:{remove(fx:PhobosCreditTextFx):void}){this.container=c;}
    get3DObject(){return this.sprite;}
    create3DObject():void {
        if(this.sprite || this.dead)return;
        const amount=this.event.amount, label=(amount>0?"+":"-")+this.currency+Math.abs(amount);
        const canvas=document.createElement("canvas"),context=canvas.getContext("2d");
        if(!context)return;
        const font="bold 12px Arial, sans-serif";
        context.font=font;
        canvas.width=Math.max(1,Math.ceil(context.measureText(label).width)+2);
        canvas.height=16;context.font=font;
        context.fillStyle=amount>0?"#00ff00":"#ff0000";
        context.textBaseline="top";context.fillText(label,1,1);
        const texture=new THREE.CanvasTexture(canvas);
        texture.minFilter=texture.magFilter=THREE.NearestFilter;
        texture.generateMipmaps=false;texture.colorSpace=THREE.SRGBColorSpace;
        const material=new THREE.SpriteMaterial({map:texture,depthTest:false,depthWrite:false,toneMapped:false});
        this.sprite=new THREE.Sprite(material);
        this.sprite.center.set(0.5,1);
        this.sprite.renderOrder=1000010;
        this.sprite.frustumCulled=false;
        // WorldScene updates its camera after ticking children. Reproject in
        // the draw pass to keep screen offsets exact even on the zoom frame.
        this.sprite.onBeforeRender=()=>this.placeWithCamera();
    }
    update():void {
        if(this.dead)return;
        const age=this.tick()-this.event.frame;
        // Native draws the first overdue sample before deleting the entry.
        if(age<0 || this.removeAfterFrame){this.dispose();return;}
        this.removeAfterFrame=age>75;
        this.age=age;
    }
    private placeWithCamera():void {
        const age=this.age;
        const s=this.sprite;
        if(!s)return;
        const {camera,viewport}=this.view;
        const xs=(camera.right-camera.left)/(camera.zoom*viewport.width);
        const ys=(camera.top-camera.bottom)/(camera.zoom*viewport.height);
        const {x,y,z}=this.event.point;
        s.position.set(x,y,z);
        s.position.addScaledVector(this.direction.setFromMatrixColumn(camera.matrixWorld,0),xs*this.event.display.dx);
        s.position.addScaledVector(this.direction.setFromMatrixColumn(camera.matrixWorld,1),ys*((age>5?age:0)-this.event.display.dy));
        const image=s.material.map!.image as HTMLCanvasElement;
        s.scale.set(image.width*xs,image.height*ys,1);
        s.updateMatrix();s.updateMatrixWorld(true);
    }
    dispose():void {
        if(this.dead)return;
        this.dead=true;
        this.container?.remove(this);
        if(this.sprite){this.sprite.material.map?.dispose();this.sprite.material.dispose();}
        this.onDone();
    }
}
