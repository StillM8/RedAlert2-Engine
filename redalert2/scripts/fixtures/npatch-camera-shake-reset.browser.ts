import {THREE} from "@/setupThreeGlobal";
import {IniFile} from "@/data/IniFile";
import {Engine} from "@/engine/Engine";
import {Renderer} from "@/engine/gfx/Renderer";
import {IsoCoords} from "@/engine/IsoCoords";
import {Coords} from "@/game/Coords";
import {MapPanningHelper} from "@/engine/util/MapPanningHelper";
import {RenderableFactory} from "@/engine/renderable/entity/RenderableFactory";
import {MapRenderable} from "@/engine/renderable/entity/map/MapRenderable";
import {GameScreen} from "@/gui/screen/game/GameScreen";
import {WorldView} from "@/gui/screen/game/WorldView";
import {BoxedVar} from "@/util/BoxedVar";
import {startAnimationCombat} from "@/test/helpers/NpatchAnimationCombatScenario";
import type {NpatchEdition} from "@/extensions/npatch/Edition";
import type {WorldScene} from "@/engine/renderable/WorldScene";

type Settings={edition:NpatchEdition;shake:boolean;impact?:boolean};
const w=176,h=128;
const noop=()=>{};
function requireThat(value:unknown,message:string):asserts value{if(!value)throw Error(message);}
function marker(color:string,size:string){
    const m=new THREE.Mesh(new THREE.PlaneGeometry(2,2),new THREE.ShaderMaterial({depthWrite:false,depthTest:false,
        vertexShader:`void main(){vec4 c=projectionMatrix*modelViewMatrix*vec4(0.,0.,0.,1.);c.xy+=position.xy*vec2(${size})*c.w;gl_Position=c;}`,
        fragmentShader:`void main(){gl_FragColor=vec4(${color},1.);}`}));
    m.frustumCulled=false;m.layers.set(12);return m;
}
function place(m:THREE.Mesh,camera:THREE.Camera,scene:THREE.Scene,x:number,y:number){
    camera.layers.set(12);m.position.copy(new THREE.Vector3(x,y,0).unproject(camera));scene.add(m);m.updateMatrixWorld(true);
}
function release(m:THREE.Mesh){m.removeFromParent();m.geometry.dispose();m.material.dispose();}
function artPlaceholder(){
    const obj=new THREE.Object3D();
    return {create3DObject:noop,get3DObject:()=>obj,update:noop,dispose:noop,updateLighting:noop,setPosition:(v:THREE.Vector3)=>{obj.position.copy(v);obj.updateMatrixWorld();}};
}

/** Only the owned-content-dependent art leaves are substituted. Real WorldView,
 * WorldScene, WorldSound (no playback), RenderableManager, FX handlers, game
 * event bus, camera and GameScreen teardown are kept in the test. */
async function run(first:Settings,second:Settings){
    const saved={map:MapRenderable.prototype.create3DObject,create:RenderableFactory.prototype.create,anim:RenderableFactory.prototype.createTransientAnim};
    const oldResources=["images","voxels","voxelAnims","palettes"].map(name=>[name,(Engine as any)[name]] as const);
    const ownNow=Object.getOwnPropertyDescriptor(performance,"now");
    let now=1000;
    Object.defineProperty(performance,"now",{configurable:true,value:()=>now});
    for(const [name] of oldResources)(Engine as any)[name]=new Map();
    MapRenderable.prototype.create3DObject=function(){(this as any).target??=new THREE.Object3D();};
    RenderableFactory.prototype.create=artPlaceholder as any;
    RenderableFactory.prototype.createTransientAnim=artPlaceholder as any;
    const engine=new Renderer(w,h),gpu=new THREE.WebGLRenderer({antialias:false,preserveDrawingBuffer:true});
    gpu.setSize(w,h);gpu.autoClear=false;gpu.setClearColor(0);
    (engine as any).renderer=gpu;
    const ui={camera:new THREE.OrthographicCamera(),scene:new THREE.Scene(),viewport:{x:0,y:0,width:w,height:h},create3DObject:noop};
    ui.camera.position.z=3;ui.camera.updateMatrixWorld();
    const uiMarker=marker("0.,1.,0.",".035,.045");place(uiMarker,ui.camera,ui.scene,.65,-.55);
    engine.addScene(ui);
    let current:{g:ReturnType<typeof startAnimationCombat>;world:WorldScene;mark:THREE.Mesh}|undefined;
    // Real GameScreen instance; its UI-only cleanup and composite disposer are
    // exercised below. HUD/menu and loading transport are not part of this gate.
    const gs:any=new (GameScreen as any)(...Array(44).fill(undefined));
    Object.assign(gs,{renderer:engine,uiScene:ui,pointer:{unlock:noop},isSinglePlayer:true,localPrefs:{getItem:()=>undefined,removeItem:noop}});
    const setup=(s:Settings)=>{
        const g=startAnimationCombat(s.edition,"PROBEGLOW","named",128,4,false,rules=>{
            rules.mergeWith(new IniFile(`[PaintWH]\n${s.shake?(s.impact?"ShakeXlo=-7\nShakeXhi=-7\nShakeYlo=4\nShakeYhi=4":"WeaponShakeXlo=5\nWeaponShakeXhi=5\nWeaponShakeYlo=-3\nWeaponShakeYhi=-3"):""}\n[AudioVisual]\nShakeScreen=0`));
        });
        IsoCoords.init({x:0,y:g.game.map.mapBounds.getFullSize().width*Coords.getWorldTileSize()/2});
        const runtime={freeCamera:new BoxedVar(false),debugWireframes:new BoxedVar(false),debugText:new BoxedVar(false)};
        const options={graphics:{shadows:new BoxedVar(0)},flyerHelper:new BoxedVar(false),hiddenObjects:new BoxedVar(false)};
        const view=new WorldView({width:0,height:0},g.game,{getSoundSpec:()=>undefined,playWithOptions:()=>{throw Error("Audio forbidden");}},engine,runtime,{initWorld:noop},{},options,{}, {});
        const {worldScene:world}=view.init(g.game.getPlayerByName("Blue"),ui.viewport,{});
        // Keep the shipping host/scene/camera, focus the authored firing unit.
        const source=(g.game.world.getAllObjects() as any[]).find(o=>o.name==="VAN").position.worldPosition.clone();
        const camera=world.camera;
        world.cameraPan.setPan(new MapPanningHelper(g.game.map).computeCameraPanFromWorld(source));
        world.updateCamera(world.cameraPan.getPan(),world.cameraZoom.getZoom());
        requireThat(source.clone().project(camera).toArray().every((v:number)=>Math.abs(v)<=1),"Source is not in actual world camera");
        const mark=marker("1.,0.,0.",".045,.055");place(mark,camera,world.scene,-.3,.2);
        // Match onEnter: dispose the actual simulation before the WorldView.
        gs.disposables.add(g,()=>gs.game=undefined,view,()=>gs.worldView=undefined);
        gs.worldView=view;gs.activeWorldScene=world;gs.game=g.game;
        engine.removeScene(ui);engine.addScene(world);engine.addScene(ui);
        current={g,world,mark};
        return current;
    };
    function read(world:WorldScene){
        const projection=world.camera.projectionMatrix.clone(),inverse=world.camera.projectionMatrixInverse.clone();
        const uiProjection=ui.camera.projectionMatrix.clone(),uiInverse=ui.camera.projectionMatrixInverse.clone();
        const pan=world.cameraPan.getPan(),zoom=world.cameraZoom.getZoom();
        engine.render();
        requireThat(projection.equals(world.camera.projectionMatrix)&&inverse.equals(world.camera.projectionMatrixInverse),"Frame altered persistent camera matrices");
        const panAfter=world.cameraPan.getPan();
        requireThat(pan.x===panAfter.x&&pan.y===panAfter.y&&zoom===world.cameraZoom.getZoom(),"Frame altered persistent pan or zoom");
        requireThat(uiProjection.equals(ui.camera.projectionMatrix)&&uiInverse.equals(ui.camera.projectionMatrixInverse),"Frame altered UI camera matrices");
        const gl=gpu.getContext(),pixels=new Uint8Array(w*h*4);gl.readPixels(0,0,w,h,gl.RGBA,gl.UNSIGNED_BYTE,pixels);
        requireThat(gl.getError()===gl.NO_ERROR,"GPU readback failed");
        const sum=[[0,0,0],[0,0,0]];
        for(let i=0;i<pixels.length;i+=4){const n=pixels[i]>200&&pixels[i+1]<20?0:pixels[i+1]>200&&pixels[i]<20?1:-1;
            if(n>=0){sum[n][0]+=i/4%w;sum[n][1]+=h-1-Math.floor(i/4/w);sum[n][2]++;}}
        return sum.map(([x,y,n])=>{requireThat(n,"Missing authored marker");return [x/n,y/n,n];});
    }
    const delta=(a:number[][],b:number[][])=>a.map((p,i)=>[p[0]-b[i][0],p[1]-b[i][1]]);
    const fire=(session:NonNullable<typeof current>,settings:Settings)=>{
        session.g.attack();
        for(let i=0;i<35&&!session.g.read().shots.length;i++)session.g.step();
        requireThat(session.g.read().shots.length===1,"Actual ordinary shot not observed");
        if(settings.impact){
            for(let i=0;i<35&&!session.g.read().impacts.some(p=>p.wh==="PaintWH");i++)session.g.step();
            const impact=session.g.read().impacts.find(p=>p.wh==="PaintWH");
            requireThat(impact&&impact.tick>session.g.read().shots[0].tick,"Actual ordinary impact not observed");
            return {shot:session.g.read().shots[0],impact};
        }
        return {shot:session.g.read().shots[0]};
    };
    try{
        const old=setup(first),base=read(old.world),oldShot=fire(old,first),active=delta(read(old.world),base);
        // No elapsed presentation time during leave/rejoin. An undisposed
        // pulse would remain at full strength; we do not wait out its lifetime.
        const beforeReset=performance.now();
        await gs.onLeave();
        requireThat(gs.activeWorldScene===undefined&&gs.game===undefined&&gs.worldView===undefined&&engine.getScenes().length===1&&engine.getScenes()[0]===ui,"GameScreen did not detach old world");
        requireThat(!old.world.presentCameraFrame,"Old camera hook survived actual screen leave");
        const oldRemoved=true;
        release(old.mark);current=undefined;
        const next=setup(second),afterReset=read(next.world),elapsedAtReset=performance.now()-beforeReset;
        const distinct=next.world!==old.world&&next.world.camera!==old.world.camera&&next.g.game!==old.g.game;
        const nextShot=fire(next,second),activeNext=delta(read(next.world),afterReset);
        now+=181;const expired=delta(read(next.world),afterReset);
        return {base,active,oldShot,afterReset,resetDelta:delta(afterReset,base),activeNext,nextShot,expired,distinct,oldRemoved,elapsedAtReset};
    }finally{
        if(current){await gs.onLeave();release(current.mark);}
        release(uiMarker);gpu.dispose();
        MapRenderable.prototype.create3DObject=saved.map;RenderableFactory.prototype.create=saved.create;RenderableFactory.prototype.createTransientAnim=saved.anim;
        for(const [name,value] of oldResources)(Engine as any)[name]=value;
        if(ownNow)Object.defineProperty(performance,"now",ownNow);else delete (performance as any).now;
    }
}
Object.assign(window,{runCameraShakeReset:run});
