import * as THREE from "three";
import {EventType} from "@/game/event/EventType";
import {CompositeDisposable} from "@/util/disposable/CompositeDisposable";
import {destructionShakeAmplitude,type ShakeAxes} from "@/extensions/npatch/CameraShake";

export interface CameraFrameHost {
    camera:THREE.OrthographicCamera;
    viewport:{width:number;height:number};
    presentCameraFrame?:(draw:()=>void)=>void;
}
/** Presentation only. Use the unshifted gameplay camera for all eligibility,
 * world picking, panning, and simulation; offset ONLY its rendered frame. */
export class NpatchCameraShakeHandler {
    private readonly listeners=new CompositeDisposable();
    private readonly clip=new THREE.Vector3();
    private pulses:Array<{at:number;x:number;y:number}>=[];
    private previous?:CameraFrameHost["presentCameraFrame"];
    private installed?:CameraFrameHost["presentCameraFrame"];
    constructor(private readonly game:any,private readonly scene:CameraFrameHost,
        private readonly now:()=>number=()=>performance.now(), private readonly random:()=>number=Math.random,
        private readonly reduceMotion:()=>boolean=()=>typeof matchMedia==="function"&&matchMedia("(prefers-reduced-motion: reduce)").matches){}
    private inView(p?:{x:number;y:number;z:number}):boolean{
        if(!p)return false;
        const c=this.clip.set(p.x,p.y,p.z).project(this.scene.camera);
        return Math.abs(c.x)<=1 && Math.abs(c.y)<=1 && Math.abs(c.z)<=1;
    }
    private push(x:number,y:number){
        if((!x&&!y)||this.reduceMotion())return;
        if(this.pulses.length>=16)this.pulses.shift();
        this.pulses.push({at:this.now(),x,y});
    }
    private range(a:number,b:number):number{return a===b?a:Math.floor(this.random()*(b-a+1))+a;}
    private impulse(a?:ShakeAxes){if(a)this.push(this.range(a.xlo,a.xhi),this.range(a.ylo,a.yhi));}
    init():void {
        if(this.installed||this.game.rules?.npatchEdition!=="extended-169")return;
        this.previous=this.scene.presentCameraFrame;
        this.scene.presentCameraFrame=this.installed=(draw)=>{const f=()=>this.draw(draw);this.previous?this.previous(f):f();};
        this.listeners.add(this.game.events.subscribe(EventType.WeaponFire,(e:any)=>{
            const launch=e.weapon?.warhead?.rules?.npatchCameraShake?.launch;
            if(launch && this.inView(e.gameObject?.position?.worldPosition))this.impulse(launch);
        }));
        this.listeners.add(this.game.events.subscribe(EventType.WarheadDetonate,(e:any)=>{
            const s=e.target?.rules?.npatchCameraShake;
            if(s?.impact && (!s.localImpact||this.inView(e.position)))this.impulse(s.impact);
        }));
        this.listeners.add(this.game.events.subscribe(EventType.ObjectDestroy,(e:any)=>{
            const o=e.target;
            if(!o?.isBuilding?.()||e.incidental||!this.inView(o.position?.worldPosition))return;
            const strength=o.healthTrait?.getMaxHitPoints?.()??o.rules?.strength;
            const a=destructionShakeAmplitude(strength,this.game.rules.audioVisual.npatchShakeThreshold);
            if(a>0)this.push(this.random()<.5?-a:a,this.random()<.5?-a:a);
        }));
    }
    private draw(render:()=>void){
        if(!this.pulses.length){render();return;}
        const time=this.now(),life=180;let x=0,y=0;
        this.pulses=this.pulses.filter(p=>{
            const age=Math.max(0,time-p.at);if(age>=life)return false;
            const weight=1-age/life;x+=p.x*weight;y+=p.y*weight;return true;
        });
        const {width:w,height:h}=this.scene.viewport;
        if ((!x&&!y)||w<=0||h<=0||this.reduceMotion()){render();return;}
        // Cap stacked authored impulses and keep the UI layer/pointer coordinates stable.
        const clamp=(n:number)=>Math.max(-96,Math.min(96,Math.round(n)));
        const cam=this.scene.camera,e=cam.projectionMatrix.elements,ox=e[12],oy=e[13],oldInverse=cam.projectionMatrixInverse.clone();
        e[12]+=2*clamp(x)/w;e[13]-=2*clamp(y)/h;cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert();
        try{render();}finally{e[12]=ox;e[13]=oy;cam.projectionMatrixInverse.copy(oldInverse);}
    }
    dispose():void{
        this.listeners.dispose();this.pulses.length=0;
        if(this.installed && this.scene.presentCameraFrame===this.installed)this.scene.presentCameraFrame=this.previous;
        this.previous=this.installed=undefined;
    }
}
