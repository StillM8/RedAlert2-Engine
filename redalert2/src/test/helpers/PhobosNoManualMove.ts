import {IniFile} from "@/data/IniFile";
import {ObjectType} from "@/engine/type/ObjectType";
import {OrderType} from "@/game/order/OrderType";
import {ActionType} from "@/game/action/ActionType";
import {QueueType} from "@/game/player/production/ProductionQueue";
import {Replay} from "@/network/gamestate/Replay";
import {captureWorldState} from "@/game/state/WorldStateSnapshot";
import {captureExtensionState} from "@/game/state/ExtensionStateSnapshot";
import {startBranchingCampaign} from "./BranchingCampaign";
import {DefaultActionHandler,ActionFilter} from "@/gui/screen/game/worldInteraction/DefaultActionHandler";
import {UnitSelectionHandler} from "@/gui/screen/game/worldInteraction/UnitSelectionHandler";
import {PointerType} from "@/engine/type/PointerType";
import {OrderFeedbackType} from "@/game/order/OrderFeedbackType";

export interface NoManualMoveConfig {tag?:string;stock?:boolean}
export function noManualMoveBattle(cfg:NoManualMoveConfig={},resume?:Replay) {
    const tag=cfg.tag===undefined?"":"NoManualMove="+cfg.tag;
    const infantry=`Strength=500
Armor=steel
Speed=6
Sight=10
Owner=Indigo,Ochre
MovementZone=Infantry
Locomotor={4A582744-9839-11d1-B709-00A024DDAFD1}
Primary=ShortPulse
CanPassiveAquire=no
Cost=160
TechLevel=1
Prerequisite=DEPOT`;
    const vehicle=`Strength=500
Armor=steel
Speed=6
Sight=10
Owner=Indigo,Ochre
MovementZone=Normal
Locomotor={4A582741-9839-11d1-B709-00A024DDAFD1}
Primary=ShortPulse
ROT=15
CanPassiveAquire=no`;
    const overlay=new IniFile(`[General]
BuildSpeed=0.5
MaximumQueuedObjects=5
[InfantryTypes]
1=LOCKFOOT
[LOCKFOOT]
${infantry}
${tag}
[VehicleTypes]
1=LOCKTANK
2=FREETANK
3=TARGET
[LOCKTANK]
${vehicle}
${tag}
[FREETANK]
${vehicle}
[TARGET]
${vehicle}
Strength=4000
Primary=
[ShortPulse]
Range=1.5
Damage=25
ROF=1000
Speed=100
Projectile=PulseProjectile
Warhead=PulseWH
[PulseProjectile]
Inviso=yes
AG=yes
[Warheads]
80=PulseWH
[PulseWH]
Verses=100%,100%,100%,100%,100%,100%,100%,100%,100%,100%,100%
[DEPOT]
Factory=InfantryType
Strength=4000
Power=0
Cost=500`);
    const b=startBranchingCampaign(resume,undefined,1,s=>s
        .replace("Credits=10","Credits=1000\nTechLevel=10")
        .replace("[Tags]","[Tags]\nPRODTAG=0,Start production,PROD")
        .replace("[Triggers]","[Triggers]\nPROD=Lead,<none>,Enable production,0,1,1,1,0")
        .replace("[Events]","[Events]\nPROD=1,8,0,0")
        .replace("[Actions]","[Actions]\nPROD=1,3,0,Lead,0,0,0,0,0")
        .replace("[Structures]","[Structures]\n1=Lead,DEPOT,256,18,18,0,None,0,0,1,Guard,0,0,0,0,0")
        .replace("[Infantry]","[Infantry]\n2=Lead,LOCKFOOT,256,20,23,1,Guard,0,None,0,0,0,0")
        +"\n[Units]\n0=Lead,LOCKTANK,256,19,23,64,Guard,None,0,-1,0,0,0,-1,None,None,None,0\n1=Lead,FREETANK,256,20,24,64,Guard,None,0,-1,0,0,0,-1,None,None,None,0\n2=Guard,TARGET,256,26,23,64,Guard,None,0,-1,0,0,0,-1,None,None,None,0",
        {edition:cfg.stock?"none":"0.4.0.2",rulesOverlay:overlay,artOverlay:new IniFile("[LOCKTANK]\nVoxel=yes\n[FREETANK]\nVoxel=yes\n[TARGET]\nVoxel=yes")});
    if(resume)b.replay.actionRecords=resume.actionRecords.map(r=>({...r}));
    const objects=()=>b.game.world.getAllObjects() as any[];
    const tank=objects().find(o=>o.name==="LOCKTANK"),foot=objects().find(o=>o.name==="LOCKFOOT"),
        free=objects().find(o=>o.name==="FREETANK"),enemy=objects().find(o=>o.name==="TARGET"),
        factory=objects().find(o=>o.name==="DEPOT"&&o.owner===b.local);
    if(!tank||!foot||!free||!enemy||!factory)throw Error("Missing authored units");
    const initial=[tank,foot,free],queue=b.local.production.getQueue(QueueType.Infantry);
    const select=(indices:number[])=>indices.map(i=>initial[i]);
    const describe=(o:any)=>({id:o.id,name:o.name,cell:[o.tile.rx,o.tile.ry],
        pos:[o.position.worldPosition.x,o.position.worldPosition.y,o.position.worldPosition.z],
        hp:o.healthTrait.getHitPoints(),owner:o.owner.name,orders:o.unitOrderTrait.captureState().orders.length,
        waypointPath:o.unitOrderTrait.captureState().waypointPath,
        taskTypes:o.unitOrderTrait.captureState().tasks.map((t:any)=>t.type)});
    const read=()=>({tick:b.game.currentTick,hash:b.game.getHash(),subjects:initial.map(describe),enemy:describe(enemy),
        credits:b.local.credits,queue:queue.getFirst()?{spent:queue.getFirst()!.creditsSpent,progress:queue.getFirst()!.progress}:null,
        produced:objects().filter(o=>o.name==="LOCKFOOT"&&o.id!==foot.id).map(describe),
        rally:factory.rallyTrait.getRallyPoint()?[factory.rallyTrait.getRallyPoint().rx,factory.rallyTrait.getRallyPoint().ry]:null});
    return {...b,read,
        move(indices:number[],x=24,y=25,force=false){b.actions.orderUnits(select(indices).map(o=>o.id),force?OrderType.ForceMove:OrderType.Move,x,y);},
        explicitMoveToEnemy(i:number,force=false){b.actions.orderUnits([initial[i].id],force?OrderType.ForceMove:OrderType.Move,enemy.id);},
        queuedMove(indices:number[],force=false){
            // Send the actual queued OrderUnits action format through the
            // same ActionsApi-owned turn manager rather than add a task.
            const enqueue=(b.actions as any).createAndPushAction.bind(b.actions);
            enqueue(ActionType.SelectUnits,(a:any)=>{a.unitIds=select(indices).map(o=>o.id);});
            enqueue(ActionType.OrderUnits,(a:any)=>{
                a.orderType=force?OrderType.ForceMove:OrderType.Move;
                a.target=b.game.createTarget(undefined,b.game.map.tiles.getByMapCoords(24,25)!);
                a.queue=true;
            });
        },
        attack(i:number){b.actions.orderUnits([initial[i].id],OrderType.Attack,enemy.id);},
        stop(i:number){b.actions.orderUnits([initial[i].id],OrderType.Stop);},
        cursor(indices:number[],force=false,minimap=false,execute=false){
            const units=select(indices),selection=b.game.getUnitSelection();
            const selector=new UnitSelectionHandler(undefined,undefined,b.local,selection,undefined,2);
            selector.selectSingleUnit(units[0]);
            // Cursor handling and dispatch use the shipping DefaultActionHandler.
            // The neutral animation sink only absorbs an authored move-flash.
            const mouse=DefaultActionHandler.factory({createTransientAnim(){}},selection,selector,b.local,b.game.map,b.game,b.game.rules.audioVisual);
            const tile=b.game.map.tiles.getByMapCoords(24,25),hover={tile},key=force?{altKey:true}:{};
            let delivered:{type:number;feedback:number}|null=null;
            mouse.onOrder.subscribe((e)=>{
                delivered={type:e.orderType,feedback:e.feedbackType};
                const t=e.target;b.actions.orderUnits(units.map(o=>o.id),e.orderType,t.tile.rx,t.tile.ry);
            });
            mouse.update(hover,units,false,key,minimap);
            const pointer=mouse.getPointerType(minimap);
            if(execute)mouse.execute(hover,units,ActionFilter.All,false,false,key,minimap);
            return {pointer:PointerType[pointer],delivered,feedbackNone:OrderFeedbackType.None};
        },
        produce(){b.actions.orderUnits([factory.id],OrderType.Move,22,18);b.step();b.actions.queueForProduction(QueueType.Infantry,ObjectType.Infantry,"LOCKFOOT",1);},
        moveProduced(){const p=objects().find(o=>o.name==="LOCKFOOT"&&o.id!==foot.id);if(!p)throw Error("Missing paid infantry");b.actions.orderUnits([p.id],OrderType.Move,25,19);},
        until(predicate:()=>boolean,max=600){for(let i=0;i<max&&!predicate();i++)b.step();if(!predicate())throw Error("Authored condition timeout "+JSON.stringify(read()));},
        snapshot(){const r=new Replay();Object.assign(r,{gameOpts:b.replay.gameOpts,actionRecords:b.replay.actionRecords.map(a=>({...a})),
            worldState:captureWorldState(b.game),extensionState:captureExtensionState(b.game)});r.finish(b.game.currentTick);return r.serialize();}
    };
}
