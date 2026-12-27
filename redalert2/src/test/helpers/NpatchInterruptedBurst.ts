import {IniFile} from "@/data/IniFile";
import {MapFile} from "@/data/MapFile";
import {TerrainType} from "@/engine/type/TerrainType";
import {GameFactory} from "@/game/GameFactory";
import {GameModes} from "@/game/ini/GameModes";
import {EventType} from "@/game/event/EventType";
import {ActionFactory} from "@/game/action/ActionFactory";
import {ActionFactoryReg} from "@/game/action/ActionFactoryReg";
import {ActionQueue} from "@/game/action/ActionQueue";
import {ActionsApi} from "@/game/api/ActionsApi";
import {ActionType} from "@/game/action/ActionType";
import {SoloPlayTurnManager} from "@/network/gamestate/SoloPlayTurnManager";
import {BoxedVar} from "@/util/BoxedVar";
import {OrderType} from "@/game/order/OrderType";
import {AttackState} from "@/game/gameobject/trait/AttackTrait";
import {rules,art,solidOverlayPack} from "./AuthoredRelayContent";
export type InterruptedBurstKind="vehicle"|"infantry";
export type InterruptedBurstMode="stop"|"self-kill"|"other-kill"|"continue"|"other-stop";
export function runInterruptedBurst(stock=false,kind:InterruptedBurstKind="vehicle",mode:InterruptedBurstMode="stop"){
    const infantry=kind==="infantry";
    const cfg=rules.clone().mergeWith(new IniFile(`[General]
NormalTargetingDelay=1
GuardAreaTargetingDelay=1
[DEPOT]
Strength=1000
ConstructionYard=yes
Factory=BuildingType
Sight=15
TechLevel=-1
[VehicleTypes]
1=FINISHER
2=MARKER
3=OTHER
${infantry?"[InfantryTypes]\n1=BURSTER":"[VehicleTypes]\n4=BURSTER"}
[BURSTER]
Strength=300
Armor=steel
Owner=Indigo,Ochre
Primary=BURSTPROBE
Speed=8
ROT=15
Sight=15
TechLevel=-1
${infantry?"MovementZone=Infantry\nSpeedType=Foot\nLocomotor={4A582744-9839-11d1-B709-00A024DDAFD1}":"MovementZone=Normal\nSpeedType=Track\nTurret=yes\nLocomotor={4A582741-9839-11d1-B709-00A024DDAFD1}"}
CanPassiveAquire=no
CanRetaliate=no
BurstDelay0=10
BurstDelay1=9
BurstDelay2=8
BurstDelay3=7
[FINISHER]
Strength=300
Armor=steel
Owner=Indigo,Ochre
Primary=FINISHPROBE
Speed=6
ROT=15
Sight=15
TechLevel=-1
MovementZone=Normal
SpeedType=Track
Turret=yes
Locomotor={4A582741-9839-11d1-B709-00A024DDAFD1}
CanPassiveAquire=no
CanRetaliate=no
[MARKER]
Strength=${mode==="self-kill"?25:mode==="other-kill"?60:1000}
Armor=steel
Owner=Indigo,Ochre
Speed=6
ROT=15
Sight=6
TechLevel=-1
MovementZone=Normal
SpeedType=Track
Locomotor={4A582741-9839-11d1-B709-00A024DDAFD1}
CanPassiveAquire=no
CanRetaliate=no
[OTHER]
Strength=1000
Armor=steel
Owner=Indigo,Ochre
Speed=6
ROT=15
Sight=6
TechLevel=-1
MovementZone=Normal
SpeedType=Track
Locomotor={4A582741-9839-11d1-B709-00A024DDAFD1}
CanPassiveAquire=no
CanRetaliate=no
[BURSTPROBE]
Damage=10
ROF=30
Burst=5
Range=8
Speed=100
Projectile=PROBEMARK
Warhead=DAMAGE
[FINISHPROBE]
Damage=60
ROF=30
Range=8
Speed=100
FireOnce=yes
Projectile=PROBEMARK
Warhead=DAMAGE
[PROBEMARK]
Inviso=yes
AG=yes
AA=no
[Clear]
Foot=100%
Track=100%
Wheel=100%`));
    const graphics=art.clone().mergeWith(new IniFile(`[BURSTER]
${infantry?"":"Voxel=yes"}
[FINISHER]
Voxel=yes
[MARKER]
Voxel=yes
[OTHER]
Voxel=yes`));
    const map=new MapFile().fromString(`[Basic]
Name=Authored ordinary interrupted burst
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
1=26030
[Structures]
0=Blue,DEPOT,256,19,19,0,None,0,0,1,Guard,0,0,0,0,0
1=Amber,DEPOT,256,30,25,0,None,0,0,1,Guard,0,0,0,0,0
[Units]
0=Blue,FINISHER,256,26,24,64,Guard,None,0,0,0,0,0,0
1=Amber,MARKER,256,27,22,64,Guard,None,0,0,0,0,0,0
2=Amber,OTHER,256,27,25,64,Guard,None,0,0,0,0,0,0
${infantry?"":"3=Blue,BURSTER,256,22,22,64,Guard,None,0,0,0,0,0,0"}
${infantry?"[Infantry]\n0=Blue,BURSTER,256,22,22,1,Guard,0,None,0,0,0,0,0":""}
`);
    const terrain={getTileImage:()=>({terrainType:TerrainType.Clear,rampType:0,height:0}),isCliffTile:()=>false,isHighBridgeBoundaryTile:()=>false};
    const modes=new GameModes(new IniFile("[Battle]\n0=Battle,Interrupted burst,fixture.ini,standard,yes"),()=>cfg);
    const game=GameFactory.create(map as any,terrain,cfg,graphics,new IniFile(),new IniFile(),[],71,1,
        {gameSpeed:5,gameMode:0,credits:1000,unitCount:0,maxSlots:2,shortGame:false,multiEngineer:true,cratesAppear:false,superWeapons:false,
            humanPlayers:["Blue","Amber"].map((name,i)=>({name,countryId:i,colorId:i,startPos:i,teamId:i})),aiPlayers:[]} as any,
        modes,true,{},undefined,new BoxedVar(false),new BoxedVar(-1),undefined,"legacy",stock?"none":"extended-169");
    const local=game.getPlayerByName("Blue"),enemy=game.getPlayerByName("Amber");
    game.init(local);game.start();
    const source=local.getOwnedObjects().find(o=>o.name==="BURSTER")!,finisher=local.getOwnedObjects().find(o=>o.name==="FINISHER")!,
        target=enemy.getOwnedObjects().find(o=>o.name==="MARKER")!,other=enemy.getOwnedObjects().find(o=>o.name==="OTHER")!;
    const ids={source:source.id,finisher:finisher.id,target:target.id,other:other.id};
    const factory=new ActionFactory(),queue=new ActionQueue();new ActionFactoryReg().register(factory,game,local.name);
    const records:any[]=[];
    const turns=new SoloPlayTurnManager(game,local,queue,undefined,{recordActions(tick,actions){
        records.push(...actions.map(a=>({tick,who:a.player.name,type:(a as any).actionType,print:a.print(),bytes:Array.from(a.serialize())})));
    }});turns.init();
    const api=new ActionsApi(game as any,factory,queue,local);
    const members=[source,finisher],targets=[target,other],shots:any[]=[],hits:any[]=[],deaths:any[]=[];
    game.events.subscribe(EventType.WeaponFire,(e:any)=>{
        if(!members.includes(e.gameObject))return;
        shots.push({tick:game.currentTick,source:e.gameObject.id,target:e.gameObject.attackTrait.captureState().currentTargetId,
            weapon:e.weapon.rules.name,burst:e.weapon.captureState(),owner:e.gameObject.owner.name});
    });
    game.events.subscribe(EventType.InflictDamage,(e:any)=>{
        if(!targets.includes(e.target)||!members.includes(e.attacker?.obj))return;
        hits.push({tick:game.currentTick,source:e.attacker.obj.id,target:e.target.id,weapon:e.attacker.weapon?.rules.name,
            damage:e.damageHitPoints,hp:e.target.healthTrait.getHitPoints()});
    });
    game.events.subscribe(EventType.ObjectDestroy,(e:any)=>{
        if(targets.includes(e.target))deaths.push({tick:game.currentTick,target:e.target.id,killer:e.attackerInfo?.obj?.id??null});
    });
    const point=(o:any)=>o.tile?[o.tile.rx,o.tile.ry]:null;
    const sample=()=>({tick:game.currentTick,hash:game.getHash(),prng:game.prng.getHash(),at:point(source),
        hp:source.healthTrait.getHitPoints(),state:source.attackTrait.attackState,firing:!!source.isFiring,
        activeTarget:source.attackTrait.captureState().currentTargetId,weapon:source.primaryWeapon.captureState(),
        tasks:source.unitOrderTrait.captureState(),task:source.unitOrderTrait.getCurrentTask()?.constructor.name??null,
        target:{hp:target.healthTrait.getHitPoints(),spawned:target.isSpawned,destroyed:target.isDestroyed},
        other:{hp:other.healthTrait.getHitPoints(),spawned:other.isSpawned,destroyed:other.isDestroyed},
        finisher:{task:finisher.unitOrderTrait.getCurrentTask()?.constructor.name??null,at:point(finisher)},
        emitted:shots.filter(s=>s.source===source.id).length,impacts:hits.filter(h=>h.source===source.id).length});
    const trace:ReturnType<typeof sample>[]=[];
    const step=()=>{turns.doGameTurn(game.currentTick*turns.getTurnMillis());trace.push(sample());};
    const until=(p:()=>boolean,label:string,limit=250)=>{for(let i=0;i<limit&&!p();i++)step();if(!p())throw Error(label+" "+JSON.stringify(sample()));};
    const dispatch=(units:number[],order:OrderType,x?:number,y?:number)=>{
        api.orderUnits(units,order,x,y);
        for(const out of queue.dequeueAll()){
            const input=factory.create((out as any).actionType);input.unserialize(out.serialize());queue.push(input);
        }
    };
    const canon=()=>(factory.create(ActionType.OrderUnits) as any).orderActionContext.getOrCreateSelection(local).getSelectedUnits().map((o:any)=>o.id);
    const ownShots=()=>shots.filter(s=>s.source===source.id);
    const settled=()=>source.unitOrderTrait.isIdle()&&source.attackTrait.attackState===AttackState.Idle&&!source.isFiring&&!source.primaryWeapon.hasBurstsLeft();
    try{
        const meta={sourceOwner:source.owner.name,finisherOwner:finisher.owner.name,targetOwner:target.owner.name,otherOwner:other.owner.name,
            infantry:source.isInfantry(),vehicle:source.isVehicle(),burst:source.primaryWeapon.rules.burst,rof:source.primaryWeapon.rules.rof,
            delays:source.rules.burstDelay,primary:source.primaryWeapon.rules.name,passive:source.rules.canPassiveAquire,
            initialHp:[target.healthTrait.getHitPoints(),other.healthTrait.getHitPoints()],zone:source.zone};
        for(let i=0;i<35;i++)step();
        const firstOrderAt=game.currentTick;
        dispatch([source.id],OrderType.Attack,target.id);
        until(()=>ownShots().length===2,"No live second shot");
        const live=sample(),activeSelection=canon();
        if(!source.primaryWeapon.hasBurstsLeft()||source.attackTrait.captureState().currentTargetId!==target.id)throw Error("No genuine partial burst");
        const interruptedAt=game.currentTick;
        if(mode==="stop")dispatch([source.id],OrderType.Stop);
        else if(mode==="other-stop")dispatch([finisher.id],OrderType.Stop);
        else if(mode==="other-kill")dispatch([finisher.id],OrderType.Attack,target.id);
        const actionPostTick=()=>{
            step();return {state:sample(),canonical:canon()};
        };
        const post=actionPostTick();
        if(mode==="self-kill"||mode==="other-kill")until(()=>target.isDestroyed,"Actual target destruction");
        if(mode==="stop"||mode==="self-kill"||mode==="other-kill")until(settled,"Interrupted burst did not settle");
        let stopped=sample();
        // Wait multiple ordinary complete-burst opportunities. The live
        // uninterrupted/wrong-unit controls must continue actual normal fire.
        for(let i=0;i<100;i++)step();
        const observed=sample();
        if(mode==="continue"||mode==="other-stop"){
            dispatch([source.id],OrderType.Stop);until(settled,"Legitimate control Stop did not settle");stopped=sample();
        }
        const moveAt=game.currentTick,preMove=sample();
        dispatch([source.id],OrderType.Move,22,24);
        until(()=>source.tile.rx===22&&source.tile.ry===24&&source.unitOrderTrait.isIdle(),"Actual post-burst movement did not settle");
        const moved=sample();
        const nextAt=game.currentTick,nextStart=ownShots().length;
        dispatch([source.id],OrderType.Attack,other.id);
        until(()=>ownShots().length===nextStart+5,"Fresh complete burst did not finish");
        const fresh=sample();
        dispatch([source.id],OrderType.Stop);until(settled,"Fresh burst Stop did not settle");
        const finalStop=sample();
        for(let i=0;i<70;i++)step();
        return {stock,kind,mode,ids,meta,firstOrderAt,live,activeSelection,interruptedAt,post,stopped,observed,moveAt,preMove,moved,nextAt,nextStart,fresh,finalStop,
            shots,hits,deaths,records,trace,after:sample()};
    }finally{turns.dispose();game.dispose();}
}
