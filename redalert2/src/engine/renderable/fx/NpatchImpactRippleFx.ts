import * as THREE from "three";
import { Coords } from "@/game/Coords";

/** #169 F17: distort the existing scene around an ordinary hit, rather than
 * inventing a sprite/INI asset. Pure GPU presentation; no simulation RNG.
 * The bounded copy is made after underlying scene meshes render. */
export class NpatchImpactRippleFx {
    private container?: {remove(fx:NpatchImpactRippleFx):void};
    private mesh?: THREE.Mesh<THREE.PlaneGeometry,THREE.ShaderMaterial>;
    private texture?: THREE.FramebufferTexture;
    private started?: number;
    private finished=false;
    private readonly viewport=new THREE.Vector4();
    private readonly center=new THREE.Vector3();
    private readonly corner=new THREE.Vector2();
    constructor(private readonly origin:THREE.Vector3,private readonly onDispose?:()=>void) {}
    setContainer(c:{remove(fx:NpatchImpactRippleFx):void}):void { this.container=c; }
    get3DObject(){return this.mesh;}
    create3DObject():void {
        if(this.mesh || this.finished)return;
        const uniforms={copy:{value:null as THREE.Texture|null},copyOrigin:{value:new THREE.Vector2()},copySize:{value:new THREE.Vector2()},centerPx:{value:new THREE.Vector2()},viewportSize:{value:new THREE.Vector2()},radiusPx:{value:1},progress:{value:0},enabled:{value:false}};
        const mat=new THREE.ShaderMaterial({
            uniforms,transparent:true,depthWrite:false,depthTest:false,toneMapped:false,
            vertexShader:`uniform vec2 viewportSize;uniform float radiusPx;uniform bool enabled;
                void main(){vec4 c=projectionMatrix*modelViewMatrix*vec4(0.,0.,0.,1.);
                    c.xy+=position.xy*(radiusPx*2./max(vec2(1.),viewportSize))*c.w;
                    gl_Position=enabled?c:vec4(2.,2.,0.,1.);}`,
            fragmentShader:`uniform sampler2D copy;uniform vec2 copyOrigin,copySize,centerPx;
                uniform float radiusPx,progress;
                void main(){vec2 d=gl_FragCoord.xy-centerPx;float r=length(d)/radiusPx;
                    float wave=1.-smoothstep(0.,.12,abs(r-(.12+.76*progress)));
                    if(wave<=0.||r<.001)discard;
                    vec2 shifted=gl_FragCoord.xy-normalize(d)*wave*(1.-progress)*min(5.,radiusPx*.12);
                    vec2 uv=(clamp(shifted-copyOrigin,vec2(.5),copySize-.5))/copySize;
                    gl_FragColor=vec4(texture2D(copy,uv).rgb,1.);}`
        });
        const m=this.mesh=new THREE.Mesh(new THREE.PlaneGeometry(2,2),mat);
        m.name="fx_npatch_impact_ripple";m.position.copy(this.origin);m.frustumCulled=false;m.renderOrder=10000;
        m.onBeforeRender=(renderer,_scene,camera)=>{
            mat.uniformsNeedUpdate=true;
            uniforms.enabled.value=false;
            renderer.getCurrentViewport(this.viewport);
            const [left,bottom,width,height]=this.viewport.toArray().map(Math.floor);
            if(width<2 || height<2)return;
            this.center.setFromMatrixPosition(m.matrixWorld).project(camera);
            if(this.center.z < -1 || this.center.z>1)return;
            const x=left+(this.center.x+1)*width/2,y=bottom+(this.center.y+1)*height/2;
            // Orthographic game camera: one cell projects from a length in world units.
            const radius=Math.min(120,96*renderer.getPixelRatio(),width/2,height/2,Math.abs(camera.projectionMatrix.elements[0])*Coords.getWorldTileSize()*width*.72);
            if(radius<1 || x+radius<left || x-radius>left+width || y+radius<bottom || y-radius>bottom+height)return;
            const side=Math.ceil(radius*2+12),w=Math.min(width,side),h=Math.min(height,side);
            if(!this.texture || this.texture.image.width!==w || this.texture.image.height!==h){
                this.texture?.dispose();this.texture=new THREE.FramebufferTexture(w,h);uniforms.copy.value=this.texture;
            }
            this.corner.set(Math.max(left,Math.min(left+width-w,Math.floor(x-w/2))),Math.max(bottom,Math.min(bottom+height-h,Math.floor(y-h/2))));
            renderer.copyFramebufferToTexture(this.texture,this.corner);
            uniforms.copyOrigin.value.copy(this.corner);uniforms.copySize.value.set(w,h);
            uniforms.centerPx.value.set(x,y);uniforms.viewportSize.value.set(width,height);
            uniforms.radiusPx.value=radius;uniforms.enabled.value=true;
        };
    }
    update(timeMillis:number):void {
        if(this.finished || !this.mesh)return;
        this.started??=timeMillis;
        const t=Math.max(0,Math.min(1,(timeMillis-this.started)/650));
        this.mesh.material.uniforms.progress.value=t;
        if(t>=1)this.dispose();
    }
    dispose():void { if(this.finished)return;this.finished=true;this.container?.remove(this);this.onDispose?.();this.texture?.dispose();this.mesh?.geometry.dispose();this.mesh?.material.dispose(); }
}
