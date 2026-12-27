import {IniFile} from "@/data/IniFile";
import {MapFile} from "@/data/MapFile";
import {ObjectType} from "@/engine/type/ObjectType";
import {OrderType} from "@/game/order/OrderType";
import {QueueType,QueueStatus} from "@/game/player/production/ProductionQueue";
import {FactoryStatus} from "@/game/gameobject/trait/FactoryTrait";
import {ActionType} from "@/game/action/ActionType";
import {UpdateType} from "@/game/action/UpdateQueueAction";
import {Replay} from "@/network/gamestate/Replay";
import {ReplayRecorder} from "@/network/gamestate/ReplayRecorder";
import {SoloPlayTurnManager} from "@/network/gamestate/SoloPlayTurnManager";
import {captureWorldState} from "@/game/state/WorldStateSnapshot";
import {captureExtensionState,restoreExtensionState} from "@/game/state/ExtensionStateSnapshot";
import {EventType} from "@/game/event/EventType";
import {startAuthoredNpatchSkirmish} from "./AuthoredNpatchSkirmish";
import {rules,art,solidOverlayPack} from "./AuthoredRelayContent";
export type GroupProduct="SCOUT"|"TRUCK"|"OTHER";
export interface GroupConfig {
    stock?:boolean;npatch?:boolean;cap?:number;scoutFactor?:number;truckFactor?:number;asymmetric?:boolean;factorText?:string;groupExtra?:string;anyMatch?:string;routed?:boolean;wheel?:boolean;
    enemyTruck?:boolean;blockedExit?:boolean;smallFactory?:boolean;ordinaryLimit?:number;groupTypes?:string;groupNums?:string;queueMatch?:string;
}
export function buildLimitGroupBattle(cfg:GroupConfig={},resume?:Replay){
    const cap=cfg.cap??3,types=cfg.groupTypes??"SCOUT,TRUCK",nums=cfg.groupNums??String(cap);
    const group="BuildLimitGroup.Types="+types+"\nBuildLimitGroup.Nums="+nums+(cfg.queueMatch===undefined?"":"\nBuildLimitGroup.NotBuildableIfQueueMatch="+cfg.queueMatch)+(cfg.anyMatch===undefined?"":"\nBuildLimitGroup.ContentIfAnyMatch="+cfg.anyMatch)+(cfg.groupExtra===undefined?"":"\n"+cfg.groupExtra);
    const unit=(name:GroupProduct,cost:number,factor:number,groupTags:string)=>"["+name+"]\nStrength=300\nArmor=steel\nOwner=Indigo,Ochre\nTechLevel=1\nPrerequisite=DEPOT\nCost="+cost+"\nSpeed=7\nROT=10\nSight=10\nSpeedType="+(cfg.wheel?"Wheel":"Track")+"\nMovementZone=Normal\nLocomotor={4A582741-9839-11d1-B709-00A024DDAFD1}\nTrainable=no\nCanPassiveAquire=no\nCanRetaliate=no\nMoveToShroud=yes\nBuildLimitGroup.Factor="+(name==="SCOUT"&&cfg.factorText!==undefined?cfg.factorText:factor)+"\n"+groupTags+(name==="SCOUT"&&cfg.routed?"\nBuiltAt=FIELD":"");
    const cfgIni=rules.clone().mergeWith(new IniFile("[General]\nBuildSpeed=0.20\nMaximumQueuedObjects=6\nCloseEnough=0\n[BuildingTypes]\n1=FIELD\n2=BORDER\n[BORDER]\nStrength=200\nOwner=Indigo,Ochre\nTechLevel=-1\nSelectable=yes\n[DEPOT]\nPower=200\nSight=12\nStrength=3000\n[FIELD]\nFactory=UnitType\nWeaponsFactory=yes\nOwner=Indigo,Ochre\nStrength=500\nCost=100\nPower=100\nSight=12\n[VehicleTypes]\n1=SCOUT\n2=TRUCK\n3=OTHER\n"+
        unit("SCOUT",100,cfg.scoutFactor??1,group+(cfg.ordinaryLimit===undefined?"":"\nBuildLimit="+cfg.ordinaryLimit))+"\n"+
        unit("TRUCK",150,cfg.truckFactor??2,cfg.asymmetric?"":group)+"\n"+
        unit("OTHER",75,1,"")+"\n"+
        "[MECHANIC]\nEngineer=no\nPrimary=Control\nSight=15\nCanPassiveAquire=no\nCanRetaliate=no\n[Control]\nDamage=1\nROF=600\nRange=12\nSpeed=100\nProjectile=Flash\nWarhead=ControlWH\n[Flash]\nInviso=yes\nAG=yes\n[Warheads]\n80=ControlWH\n[ControlWH]\nMindControl=yes\nVerses=100%,100%,100%,100%,100%,100%,100%,100%,100%,100%,100%\n"+
        "[VAN]\nStrength=500\nPrimary=Probe\nSight=15\nROT=15\nCanPassiveAquire=no\nCanRetaliate=no\n[Probe]\nDamage=500\nROF=600\nRange=12\nSpeed=100\nProjectile=Flash\nWarhead=DAMAGE\nFireOnce=yes\n[DAMAGE]\nAffectsOwner=yes\nAffectsAllies=yes\n[Clear]\nTrack=100%\nWheel=100%\nFoot=100%"));
    const artwork=art.clone().mergeWith(new IniFile("[FIELD]\nFoundation="+(cfg.smallFactory?"1x1":"3x2")+"\n[BORDER]\nFoundation=1x1\n[SCOUT]\nVoxel=yes\n[TRUCK]\nVoxel=yes\n[OTHER]\nVoxel=yes"));
    const ring:number[][]=[];if(cfg.blockedExit){for(let x=22;x<=26;x++)ring.push([x,17],[x,20]);for(let y=18;y<=19;y++)ring.push([22,y],[26,y]);}
    const border=ring.map(([x,y],i)=>String(i+3)+"=Blue,BORDER,256,"+x+","+y+",0,None,0,0,1,Guard,0,0,0,0,0\n").join("");
    const map=new MapFile().fromString("[Basic]\nName=Authored aggregate production limit\nMultiplayerOnly=yes\n[Map]\nSize=0,0,32,32\nLocalSize=2,3,27,26\nTheater=SNOW\n[IsoMapPack5]\n[OverlayPack]\n1="+solidOverlayPack(255)+"\n[OverlayDataPack]\n1="+solidOverlayPack(0)+"\n[Waypoints]\n0=19019\n1=36036\n[Structures]\n0=Blue,FIELD,256,23,18,0,None,0,0,1,Guard,0,0,0,0,0\n1=Amber,DEPOT,256,36,36,0,None,0,0,1,Guard,0,0,0,0,0\n2=Blue,DEPOT,256,19,19,0,None,0,0,1,Guard,0,0,0,0,0\n"+border+"[Infantry]\n0=Blue,MECHANIC,256,20,22,1,Guard,0,None,0,0,0,0,0\n[Units]\n0=Blue,VAN,256,19,23,64,Guard,None,0,0,0,0,0\n"+(cfg.enemyTruck?"1=Amber,TRUCK,256,26,23,64,Guard,None,0,0,0,0,0\n":""));
    const b=startAuthoredNpatchSkirmish(cfgIni,map,cfg.npatch?"extended-169":"none",artwork,false,cfg.stock?"none":"0.4.0.2",3000);
    const {game,local,actions}=b;b.turns.dispose();
    const replay=new Replay();replay.gameOpts=game.gameOpts;if(resume)replay.actionRecords=resume.actionRecords.map(r=>({...r}));
    const turns=new SoloPlayTurnManager(game,local,b.queue,undefined,new ReplayRecorder(game,replay),resume?{
        records:resume.actionRecords,untilTick:resume.finishedTick,actionFactory:b.factory,worldState:resume.worldState,extensionState:resume.extensionState,
        restoreExtensionState:state=>restoreExtensionState(game,state,{strict:true})
    }:undefined);turns.init();
    const amber=game.getPlayerByName("Amber"),factory=local.getOwnedObjects().find(o=>o.name==="FIELD")!,controller=local.getOwnedObjects().find(o=>o.name==="MECHANIC")!,probe=local.getOwnedObjects().find(o=>o.name==="VAN")!;
    const enemy=amber.getOwnedObjects().find(o=>o.name==="TRUCK");
    const queue=local.production.getQueue(QueueType.Vehicles),events:any[]=[];
    const products=["SCOUT","TRUCK","OTHER"] as const;
    const groupRules=(name:GroupProduct)=>game.rules.getObject(name,ObjectType.Vehicle);
    const owned=(name:GroupProduct,house=local)=>house.getOwnedObjects(true).filter(o=>o.name===name&&!o.isDestroyed&&!o.isDisposed);
    const rosters=(house:any)=>products.flatMap(name=>owned(name,house).map((o:any)=>({id:o.id,name:o.name,owner:o.owner.name,paid:o.purchaseValue??null,hp:o.healthTrait.getHitPoints(),at:[o.tile.rx,o.tile.ry],spawned:o.isSpawned})));
    game.events.subscribe(EventType.ObjectSpawn,(e:any)=>{if(products.includes(e.gameObject?.name))events.push({kind:"spawn",tick:game.currentTick,id:e.gameObject.id,name:e.gameObject.name,owner:e.gameObject.owner.name});});
    game.events.subscribe(EventType.ObjectOwnerChange,(e:any)=>{if(products.includes(e.target?.name))events.push({kind:"owner",tick:game.currentTick,id:e.target.id,name:e.target.name,owner:e.target.owner.name});});
    game.events.subscribe(EventType.ObjectDestroy,(e:any)=>{if(products.includes(e.target?.name))events.push({kind:"destroy",tick:game.currentTick,id:e.target.id,name:e.target.name,owner:e.target.owner.name});});
    const budget=()=>Object.fromEntries(products.map(name=>[name,local.production.getPhobosBuildLimitGroupBudget?.(groupRules(name),true)??null]));
    const availability=()=>Object.fromEntries(products.map(name=>[name,local.production.isAvailableForProduction(groupRules(name))]));
    const read=()=>({tick:game.currentTick,wallet:local.credits,hash:game.getHash(),available:availability(),budget:budget(),units:rosters(local),enemy:rosters(amber),
        liveWeight:owned("SCOUT").length*(cfg.scoutFactor??1)+owned("TRUCK").length*(cfg.truckFactor??2),
        queuedWeight:queue.getAll().reduce((n,q)=>n+q.quantity*(q.rules.name==="SCOUT"?(cfg.scoutFactor??1):q.rules.name==="TRUCK"?(cfg.truckFactor??2):0),0),
        queue:QueueStatus[queue.status],items:queue.getAll().map(q=>({name:q.rules.name,quantity:q.quantity,paid:q.creditsSpent,cost:q.creditsEach,progress:q.progress})),
        delivery:{status:FactoryStatus[factory.factoryTrait.status],id:factory.factoryTrait.deliveringUnit?.id??null},events:[...events]});
    const step=(n=1)=>{while(n-->0)turns.doGameTurn(game.currentTick*turns.getTurnMillis());};
    const wait=(p:()=>boolean,max=1000)=>{for(let i=0;i<max&&!p();i++)step();if(!p())throw Error("Authored group fixture timeout "+JSON.stringify(read()));};
    const orderBuy=(name:GroupProduct,quantity=1)=>actions.queueForProduction(QueueType.Vehicles,ObjectType.Vehicle,name,quantity);
    const orderNext=(name:GroupProduct,quantity=1)=>{
        // Same encoded UpdateQueue action consumed by the ordinary turn queue.
        const action=b.factory.create(ActionType.UpdateQueue) as any;Object.assign(action,{queueType:QueueType.Vehicles,updateType:UpdateType.AddNext,item:groupRules(name),quantity,player:local});
        const decoded=b.factory.create(ActionType.UpdateQueue);decoded.unserialize(action.serialize());decoded.player=local;b.queue.push(decoded);
    };
    let parked=0;const parks=[[18,21],[19,25],[22,26],[25,26],[28,22],[27,25],[20,27],[23,27]];
    const park=(unit:any)=>{const [x,y]=parks[parked++%parks.length];actions.orderUnits([unit.id],OrderType.Move,x,y);step(1);wait(()=>!unit.unitOrderTrait.hasTasks(),600);};
    const awaitNew=(name:GroupProduct,prior:number[])=>{wait(()=>owned(name).some(o=>!prior.includes(o.id)));const unit=owned(name).find(o=>!prior.includes(o.id))!;wait(()=>!factory.factoryTrait.deliveringUnit);return unit;};
    const buy=(name:GroupProduct)=>{const prior=owned(name).map(o=>o.id);orderBuy(name);step();const unit=awaitNew(name,prior);park(unit);return unit;};
    return {...b,turns,replay,read,availability,budget,step,wait,orderBuy,orderNext,owned,queue,controller,enemy,factory,park,awaitNew,buy,
        snap(){const r=new Replay();Object.assign(r,{gameOpts:replay.gameOpts,actionRecords:replay.actionRecords.map(a=>({...a})),worldState:captureWorldState(game),extensionState:captureExtensionState(game)});r.finish(game.currentTick);return r.serialize();},
        state(){return {world:captureWorldState(game),extension:captureExtensionState(game),hash:game.getHash()};},
        capture(){if(!enemy)throw Error("No authored enemy truck");actions.orderUnits([controller.id],OrderType.Attack,enemy.id);wait(()=>enemy.owner===local,120);return read();},
        openExit(){const wall=local.getOwnedObjects().find(o=>o.name==="BORDER"&&o.tile.rx===26&&o.tile.ry===19)!;actions.orderUnits([probe.id],OrderType.ForceAttack,wall.id);wait(()=>wall.isDestroyed,120);return read();},
        destroyFirstScout(){const unit=owned("SCOUT")[0];if(!unit)throw Error("No paid scout");actions.orderUnits([probe.id],OrderType.ForceAttack,unit.id);wait(()=>unit.isDestroyed,120);return read();},
        destroyCaptured(){if(!enemy)throw Error("No authored enemy truck");actions.orderUnits([probe.id],OrderType.ForceAttack,enemy.id);wait(()=>enemy.isDestroyed,120);return read();},
        dispose(){turns.dispose();game.dispose();}
    };
}
