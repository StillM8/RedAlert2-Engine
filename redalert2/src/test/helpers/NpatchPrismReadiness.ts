import {IniFile} from "@/data/IniFile";
import {MapFile} from "@/data/MapFile";
import {EventType} from "@/game/event/EventType";
import {OrderType} from "@/game/order/OrderType";
import {QueueType,QueueStatus} from "@/game/player/production/ProductionQueue";
import {ObjectType} from "@/engine/type/ObjectType";
import {BuildStatus} from "@/game/gameobject/BuildStatus";
import {PrismSupportFxHandler} from "@/engine/renderable/fx/handler/PrismSupportFxHandler";
import {LaserFx} from "@/engine/renderable/fx/LaserFx";
import {setMeshLineViewportResolution} from "@/engine/renderable/fx/MeshLineResolution";
import {startAuthoredNpatchSkirmish} from "./AuthoredNpatchSkirmish";
import {rules,art,solidOverlayPack} from "./AuthoredRelayContent";
import type {PrismReadinessCase} from "./NpatchPrismReadinessCases";
import * as THREE from "three";

type Draw=(scene:THREE.Scene,camera:THREE.OrthographicCamera,start:number[],end:number[])=>{count:number,nearStart:number,nearMid:number};
export function prismReadinessBattle(mode:PrismReadinessCase,draw?:Draw,render=true){
    const paid=["paid-lifecycle","stock-lifecycle","place-attack","sale-first","attack-first","assigned-sale"].includes(mode),
        lifecycle=mode.endsWith("lifecycle")||mode==="place-attack",stock=mode==="stock-lifecycle";
    const cfg=rules.clone(),graphics=art.clone();
    cfg.mergeWith(new IniFile(`[General]
BuildSpeed=0.08
BuildupTime=0.12
RefundPercent=50%
PrismType=BEACON
PrismSupportMax=3
PrismSupportModifier=150%
PrismSupportDelay=20
PrismSupportDuration=9
[DEPOT]
ConstructionYard=yes
Factory=BuildingType
BaseNormal=yes
Power=100
Sight=12
[BuildingTypes]
1=BEACON
2=GAUGE
[BEACON]
Strength=300
Armor=steel
Owner=Indigo,Ochre
Sight=10
Cost=120
TechLevel=1
BuildCat=Combat
Prerequisite=DEPOT
Adjacent=8
Power=0
Powered=no
Primary=SampleRay
CanPassiveAquire=no
CanRetaliate=no
[GAUGE]
Strength=1000
Armor=steel
Owner=Indigo,Ochre
Sight=1
Cost=0
[SampleRay]
Damage=40
ROF=20
Range=3
Speed=100
Projectile=SampleInstant
Warhead=DAMAGE
[SampleInstant]
Inviso=yes
AG=yes
AA=no`));
    graphics.mergeWith(new IniFile("[BEACON]\nFoundation=1x1\nPrimaryFireFLH=0,0,32\n[GAUGE]\nFoundation=1x1"));
    const providerX=mode==="out-of-range"?17:21;
    const map=new MapFile().fromString(`[Basic]
Name=Authored paid prism readiness
MultiplayerOnly=yes
[Map]
Size=0,0,24,24
LocalSize=2,3,19,18
Theater=SNOW
[IsoMapPack5]
[OverlayPack]
1=${solidOverlayPack(255)}
[OverlayDataPack]
1=${solidOverlayPack(0)}
[Waypoints]
0=19019
1=26026
[Structures]
0=Blue,DEPOT,256,19,19,0,None,0,0,1,Guard,0,0,0,0,0
1=Blue,BEACON,256,22,22,0,None,0,0,1,Guard,0,0,0,0,0
2=Amber,GAUGE,256,25,22,0,None,0,0,1,Guard,0,0,0,0,0
${paid||mode==="none"?"":"3="+(mode==="foreign"?"Amber":"Blue")+",BEACON,256,"+providerX+",22,0,None,0,0,1,Guard,0,0,0,0,0"}`);
    const {game,local,actions,turns}=startAuthoredNpatchSkirmish(cfg,map,stock?"none":"extended-169",graphics);
    const master=local.getOwnedObjects().find(o=>o.name==="BEACON")!;
    const target=game.getPlayerByName("Amber").getOwnedObjects().find(o=>o.name==="GAUGE")!;
    const q=local.production.getQueue(QueueType.Armory);
    let provider:any=game.world.getAllObjects().find(o=>o.name==="BEACON"&&o!==master);
    const beams:any[]=[],fires:any[]=[],hits:any[]=[],placements:any[]=[],statuses:any[]=[],sales:any[]=[],trace:any[]=[],visuals:any[]=[],phases:any[]=[];
    game.events.subscribe(EventType.BuildingPlace,(e:any)=>{
        if(e.target.name!=="BEACON"||e.target===master)return;
        provider=e.target;
        placements.push({tick:game.currentTick,id:provider.id,owner:provider.owner.name,status:provider.buildStatus,
            value:provider.purchaseValue,credits:local.credits,at:[provider.tile.rx,provider.tile.ry]});
    });
    game.events.subscribe(EventType.BuildStatusChange,(e:any)=>{if(e.target===provider)statuses.push({tick:game.currentTick,id:provider.id,status:e.status});});
    game.events.subscribe(EventType.ObjectSell,(e:any)=>{if(e.target===provider)sales.push({tick:game.currentTick,id:provider.id,credits:local.credits,spawned:provider.isSpawned});});
    game.events.subscribe(EventType.PrismSupportBeam,(e:any)=>{
        beams.push({tick:game.currentTick,source:e.source.id,receiver:e.target.id,status:e.source.buildStatus,
            receiverStatus:e.target.buildStatus,owner:e.source.owner.name,spawned:e.source.isSpawned,rof:e.profile.rof,
            sequence:e.sequenceId,src:e.source.position.worldPosition.toArray(),dst:e.target.position.worldPosition.toArray(),
            flh:[e.sourceFlh.forward,e.sourceFlh.lateral,e.sourceFlh.vertical]});
    });
    game.events.subscribe(EventType.WeaponFire,(e:any)=>{if(e.gameObject===master)fires.push({tick:game.currentTick,weapon:e.weapon.name,
        providerStatus:provider?.buildStatus??null,providerSpawned:provider?.isSpawned??null,providerDisabled:provider?.attackTrait?.isDisabled()??null,owner:provider?.owner.name??null});});
    game.events.subscribe(EventType.InflictDamage,(e:any)=>{if(e.target===target)hits.push({tick:game.currentTick,amount:e.damageHitPoints,owner:e.attacker?.player?.name});});
    const camera=new THREE.OrthographicCamera(-500,500,328,-328,1,5000);
    setMeshLineViewportResolution(camera,640,420);
    const scene=new THREE.Scene();
    const handler=render?new PrismSupportFxHandler(game,{addEffect(fx:any){
        if(!(fx instanceof LaserFx))throw Error("Unexpected actual prism support visual");
        const before=game.getHash();
        fx.create3DObject();
        const mesh=fx.get3DObject()!,positions=mesh.geometry.getAttribute("position"),endIndex=positions.count-1;
        const start=[positions.getX(0),positions.getY(0),positions.getZ(0)],end=[positions.getX(endIndex),positions.getY(endIndex),positions.getZ(endIndex)];
        const mid=new THREE.Vector3(...start as [number,number,number]).lerp(new THREE.Vector3(...end as [number,number,number]),.5);
        camera.position.copy(mid).add(new THREE.Vector3(250,1200,850));camera.lookAt(mid);camera.updateMatrixWorld();camera.updateProjectionMatrix();
        scene.add(mesh);
        try{visuals.push({event:beams.at(-1),name:mesh.name,start,end,points:positions.count,pixels:draw?.(scene,camera,start,end)});}
        finally{scene.remove(mesh);fx.dispose();}
        if(game.getHash()!==before)throw Error("Visual support changed game state");
    }},camera):undefined;
    handler?.init();
    const state=()=>({tick:game.currentTick,hash:game.getHash(),prng:game.prng.getHash(),credits:local.credits,hp:target.healthTrait.getHitPoints(),
        provider:provider?{id:provider.id,status:provider.buildStatus,spawned:provider.isSpawned,owner:provider.owner.name,
            disabled:provider.attackTrait?.isDisabled(),support:provider.prismSupportTrait?.captureState()}:null,
        masterSupport:master.prismSupportTrait.captureState(),fires:fires.length,beams:beams.length,hits:hits.length,
        q:{status:q.status,size:q.currentSize,spent:q.getFirst()?.creditsSpent??null}});
    const step=()=>{turns.doGameTurn(game.currentTick*turns.getTurnMillis());trace.push(state());};
    const until=(p:()=>boolean,message:string,max=1000)=>{for(let i=0;i<max&&!p();i++)step();if(!p())throw Error(message+" "+JSON.stringify(state()));};
    const phase=(label:string,queueAttack=true)=>{
        const before=state(),hp=before.hp,nbeams=beams.length,nfires=fires.length,nhits=hits.length;
        if(queueAttack)actions.orderUnits([master.id],OrderType.Attack,target.id);
        until(()=>target.healthTrait.getHitPoints()<hp,label+" actual shot did not land",80);
        const after=state();
        actions.orderUnits([master.id],OrderType.Stop);
        step();
        phases.push({label,before,after,beams:beams.slice(nbeams),fires:fires.slice(nfires),hits:hits.slice(nhits)});
    };
    const recharge=()=>{
        until(()=>master.primaryWeapon.getCooldownTicks()===0&&!master.prismSupportTrait.captureState().sequence,
            "Master did not finish cooldown");
        if(provider?.isSpawned)until(()=>provider.prismSupportTrait.captureState().supportCooldownTicks===0,
            "Provider did not finish cooldown");
        step();
    };
    try{
        until(()=>master.buildStatus===BuildStatus.Ready&&(!provider||provider.buildStatus===BuildStatus.Ready),"Initial towers not ready");
        for(let i=0;i<5;i++)step();
        let ticket:any;
        if(paid){
            actions.queueForProduction(QueueType.Armory,ObjectType.Building,"BEACON",1);
            until(()=>q.status===QueueStatus.Ready,"Real paid armory ticket never ready");
            ticket={tick:game.currentTick,credits:local.credits,spent:q.getFirst()?.creditsSpent,progress:q.getFirst()?.progress,size:q.currentSize};
            const beforePlacement=state();
            actions.placeBuilding("BEACON",providerX,22);
            if(mode==="place-attack")actions.orderUnits([master.id],OrderType.Attack,target.id);
            until(()=>!!provider,"Actual placement failed",50);
            if(provider.buildStatus!==BuildStatus.BuildUp)throw Error("Paid provider not in BuildUp");
            if(mode==="place-attack"){
                until(()=>target.healthTrait.getHitPoints()<beforePlacement.hp,"Same-turn placement shot did not land",80);
                const after=state();actions.orderUnits([master.id],OrderType.Stop);step();
                phases.push({label:"placing-and-attacking",before:beforePlacement,after,beams:beams.slice(),fires:fires.slice(),hits:hits.slice()});
                recharge();
            }else if(lifecycle){phase("building");recharge();}
            until(()=>provider.buildStatus===BuildStatus.Ready&&!provider.attackTrait?.isDisabled(),"Provider never completed actual buildup and ordinary weapon readiness");
            if(lifecycle){
                phase("ready");recharge();
                actions.sellBuilding(provider.id);until(()=>provider.buildStatus===BuildStatus.BuildDown,"Actual sell not packing",10);
                if(!provider.isSpawned)throw Error("Sale completed too early to test readiness");
                phase("selling");
            }else if(mode==="assigned-sale"){
                const before=state();actions.orderUnits([master.id],OrderType.Attack,target.id);
                until(()=>beams.length===1,"Actual assigned provider never emitted",20);
                const assigned=state();
                if(assigned.hp!==before.hp||!assigned.provider?.support?.supportMasterId)throw Error("No genuine pending assigned window "+JSON.stringify(assigned));
                actions.sellBuilding(provider.id);
                until(()=>provider.buildStatus===BuildStatus.BuildDown,"Assigned provider did not pack",10);
                until(()=>target.healthTrait.getHitPoints()<before.hp,"Master did not complete after pending sale",30);
                const after=state();actions.orderUnits([master.id],OrderType.Stop);step();
                phases.push({label:"assigned-sale",before,assigned,after,beams:beams.slice(),fires:fires.slice(),hits:hits.slice()});
            }else{
                // Both commands enter the same actual queued turn, in either order.
                const before=state();
                if(mode==="sale-first"){actions.sellBuilding(provider.id);actions.orderUnits([master.id],OrderType.Attack,target.id);}
                else{actions.orderUnits([master.id],OrderType.Attack,target.id);actions.sellBuilding(provider.id);}
                until(()=>provider.buildStatus===BuildStatus.BuildDown,"Same-turn sale did not pack",10);
                until(()=>target.healthTrait.getHitPoints()<before.hp,"Same-turn master did not attack",80);
                const after=state();actions.orderUnits([master.id],OrderType.Stop);step();
                phases.push({label:mode,before,after,beams:beams.slice(),fires:fires.slice(),hits:hits.slice()});
            }
            until(()=>sales.length===1&&!provider.isSpawned,"Actual paid provider did not finish resale",200);
            for(let i=0;i<5;i++)step();
        }else{phase(mode);for(let i=0;i<5;i++)step();}
        return {mode,ticket,placements,statuses,sales,beams,fires,hits,phases,trace,visuals,final:state(),
            master:master.id,provider:provider?.id??null,target:target.id};
    }finally{handler?.dispose();turns.dispose();game.dispose();}
}
