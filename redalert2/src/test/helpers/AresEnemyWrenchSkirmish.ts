import { Mesh, MeshBasicMaterial, Object3D, OrthographicCamera, PlaneGeometry, Scene, WebGLRenderer, WebGLRenderTarget } from "three";
import { IniFile } from "@/data/IniFile";
import { MapFile } from "@/data/MapFile";
import { Palette } from "@/data/Palette";
import { PipOverlay } from "@/engine/renderable/entity/PipOverlay";
import { Player } from "@/game/Player";
import { ActionFactory } from "@/game/action/ActionFactory";
import { ActionFactoryReg } from "@/game/action/ActionFactoryReg";
import { ActionQueue } from "@/game/action/ActionQueue";
import { ActionsApi } from "@/game/api/ActionsApi";
import { OrderType } from "@/game/order/OrderType";
import { SoloPlayTurnManager } from "@/network/gamestate/SoloPlayTurnManager";
import { RepairMode } from "@/gui/screen/game/worldInteraction/RepairMode";
import { art, rules, solidOverlayPack } from "./AuthoredRelayContent";
import { startAuthoredNpatchSkirmish } from "./AuthoredNpatchSkirmish";

export const wrenchCases=["default","yes","no","cloaked","temporal"] as const;
type Case=typeof wrenchCases[number];
// The marker is an authored stand-in for the user's own WRENCH art; the
// real PipOverlay creates, attaches, updates and disposes it. For Chromium,
// all other overlay meshes also come through real palette/atlas initialization.
function cueFactory(counters:{created:number;disposed:number;updated:number;stale:number}) {
    return (name:string)=>{
        if(name!=="WRENCH")throw Error("Unexpected overlay animation "+name);
        const cue=new Mesh(new PlaneGeometry(5,5),new MeshBasicMaterial({color:0xff00ff,depthTest:false,toneMapped:false}));cue.name="authored_wrench";
        let disposed=false;
        counters.created++;
        return {setRenderOrder(n:number){cue.renderOrder=n;},create3DObject(){},get3DObject:()=>cue,
            update(){counters.updated++;if(!cue.parent||disposed)counters.stale++;},
            dispose(){if(!disposed){disposed=true;counters.disposed++;cue.geometry.dispose();cue.material.dispose();}}};
    };
}
function authoredPips(){
    const frames=Array.from({length:24},(_,i)=>({width:4,height:4,x:0,y:0,imageData:new Uint8Array(16).fill(i+1)}));
    return {width:4,height:4,numImages:frames.length,getImage:(i:number)=>frames[i]};
}
export function enemyWrenchSkirmish(mode:Case) {
    const cloak=mode==="cloaked", temporal=mode==="temporal";
    const cfg=rules.clone(), graphics=art.clone();
    cfg.mergeWith(new IniFile(`[General]
RepairPercent=20%
RepairStep=1
RepairRate=1
CloakDelay=0.1
${mode==="default"?"":"EnemyWrench="+(mode==="no"?"no":"yes")}
[BuildingTypes]
1=TARGET
[TARGET]
Strength=500
Cost=1000
Owner=Indigo,Ochre
Repairable=yes
ClickRepairable=yes
Cloakable=${cloak?"yes":"no"}
Sight=12
[InfantryTypes]
1=PHASER
[PHASER]
Strength=100
Speed=6
Sight=14
Owner=Indigo,Ochre
MovementZone=Infantry
Locomotor={4A582744-9839-11d1-B709-00A024DDAFD1}
Primary=PhaseShot
CanPassiveAquire=no
[PhaseShot]
Damage=1
ROF=5
Range=15
Speed=100
Projectile=PhaseBolt
Warhead=PHASE
[PhaseBolt]
Inviso=yes
AG=yes
[Warheads]
1=PHASE
[PHASE]
Verses=100%,100%,100%,100%,100%,100%,100%,100%,100%,100%,100%
Temporal=yes`));
    graphics.mergeWith(new IniFile("[TARGET]\nFoundation=1x1\n[PHASER]"));
    const map=new MapFile().fromString(`[Basic]
Name=Repair cue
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
2=33023
[Structures]
0=Blue,TARGET,128,25,28,0,None,0,0,1,Guard,0,0,0,0,0
1=Amber,DEPOT,256,36,32,0,None,0,0,1,Guard,0,0,0,0,0
2=Azure,DEPOT,256,31,24,0,None,0,0,1,Guard,0,0,0,0,0
${temporal?"[Infantry]\n0=Amber,PHASER,256,29,28,1,Guard,0,None,0,0,0,0":""}`);
    const {game,local,actions,turns}=startAuthoredNpatchSkirmish(cfg,map,"none",graphics,true);
    const enemy=game.getPlayerByName("Amber"),ally=game.getPlayerByName("Azure"),observer=new Player("Observer");
    // Authored initial relationship: both remain hostile to Amber.
    game.alliances.forceAlliance(local,ally);
    const target=local.getOwnedObjects().find(o=>o.name==="TARGET")!;
    const targetObj=target as any;
    const factory=new ActionFactory(),enemyQueue=new ActionQueue();new ActionFactoryReg().register(factory,game,local.name);
    const enemyTurns=new SoloPlayTurnManager(game,enemy,enemyQueue,undefined,{recordActions(){}});enemyTurns.init();
    const enemyActions=new ActionsApi(game as any,factory,enemyQueue,enemy);
    const tick=(opponent=false)=>{const t=opponent?enemyTurns:turns;t.doGameTurn(game.currentTick*t.getTurnMillis());};
    const viewer={value:enemy as Player|undefined};
    const counters={created:0,disposed:0,updated:0,stale:0};
    const palette=new Palette(new Uint8Array(768).fill(32));
    const camera=new OrthographicCamera(-30,30,30,-30,0.01,1000);camera.position.z=50;camera.updateMatrixWorld();
    const pipFiles=new Map(["pipbrd","pips","pips2"].map(n=>[n,authoredPips()]));
    const finder={find:(name:string)=>{const file=pipFiles.get(name);if(!file)throw Error("Unexpected pip asset "+name);return file;}};
    const overlay=new PipOverlay(game.rules.general.paradrop,game.rules.audioVisual,targetObj,viewer,game.alliances,
        game.getUnitSelection().getOrCreateSelectionModel(target),finder,palette,camera,new Map(),{value:0},{value:false},{value:false},cueFactory(counters),false,false,
        game.rules.general.enemyWrench);
    const fullOverlay=typeof document!=="undefined";
    if(fullOverlay)overlay.create3DObject();
    else (overlay as any).rootObj=new Object3D(); // headless graph uses the genuine overlay update; canvas palette unavailable
    const scene=new Scene();scene.add(overlay.get3DObject()!);
    const renderer=fullOverlay?new WebGLRenderer({antialias:false}):undefined;
    const renderTarget=renderer?new WebGLRenderTarget(32,32):undefined;
    const pixel=new Uint8Array(4);let gpuSamples=0,gpuVisible=0,gpuMismatch=0;
    const wrench=()=>!!overlay.get3DObject()!.getObjectByName("authored_wrench");
    const view=(p:Player|undefined)=>{
        viewer.value=p;overlay.update(100);const visible=wrench();
        if(renderer&&renderTarget){
            renderer.setRenderTarget(renderTarget);renderer.render(scene,camera);
            renderer.readRenderTargetPixels(renderTarget,16,16,1,1,pixel);
            const rendered=pixel[0]>200&&pixel[1]<20&&pixel[2]>200;
            gpuSamples++;if(rendered)gpuVisible++;if(rendered!==visible)gpuMismatch++;
        }
        return visible;
    };
    const status=()=>({enabled:!targetObj.autoRepairTrait.isDisabled(),cloaked:!!targetObj.cloakableTrait?.isCloaked(),warped:targetObj.warpedOutTrait.isActive(),hp:targetObj.healthTrait.getHitPoints(),credits:local.credits});
    const ownerHash=()=>target.getHash()+":"+local.credits;
    const sample=()=>{const before=ownerHash();const state=status();const views={enemy:view(enemy),owner:view(local),ally:view(ally),observer:view(observer),unbound:view(undefined),enemyAgain:view(enemy)};
        return {state,views,presentationOnly:ownerHash()===before};};
    let clicks=0;
    const repair=new RepairMode(game,local,{},undefined,undefined);
    repair.onExecute.subscribe(o=>{clicks++;actions.toggleRepairWrench(o.id);});
    const click=()=>{repair.execute({tile:target.tile},false);tick();};
    try{
        for(let i=0;i<15;i++)tick();
        const initial=sample();click();const repairing=sample();
        let changed:any=null,recovered:any=null,alliance:any=null;
        if(mode==="no"){
            game.alliances.breakAlliance(local,ally);const hostile=view(ally);
            game.alliances.forceAlliance(local,ally);alliance={hostile,restored:view(ally)};
        }
        if(cloak){
            for(let i=0;i<200&&!targetObj.cloakableTrait.isCloaked();i++)tick();
            changed=sample();
        }else if(temporal){
            const shooter=enemy.getOwnedObjects().find(o=>o.name==="PHASER")!;
            enemyActions.orderUnits([shooter.id],OrderType.Attack,target.id);
            for(let i=0;i<140&&!targetObj.warpedOutTrait.isActive();i++)tick(true);
            changed=sample();
            enemyActions.orderUnits([shooter.id],OrderType.Stop);
            for(let i=0;i<100&&targetObj.warpedOutTrait.isActive();i++)tick(true);
            recovered=sample();
        }
        click();const cancelled=sample();
        return {initial,repairing,changed,recovered,cancelled,alliance,clicks,gpuSamples,gpuVisible,gpuMismatch,counters:{...counters},fullOverlay,allied:game.alliances.areAllied(local,ally),authoredFlag:game.rules.general.enemyWrench??null};
    }finally {overlay.dispose();renderer?.dispose();renderTarget?.dispose();enemyTurns.dispose();turns.dispose();game.dispose();}
}
