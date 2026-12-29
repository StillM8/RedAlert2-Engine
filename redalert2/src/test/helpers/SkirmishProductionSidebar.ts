import { IniFile } from "@/data/IniFile";
import { MapFile } from "@/data/MapFile";
import { OrderType } from "@/game/order/OrderType";
import { EventType } from "@/game/event/EventType";
import { GameStatus } from "@/game/Game";
import { QueueType } from "@/game/player/production/ProductionQueue";
import { CombatantUi } from "@/gui/screen/game/CombatantUi";
import { CombatantSidebarModel } from "@/gui/screen/game/component/hud/viewmodel/CombatantSidebarModel";
import { EventDispatcher } from "@/util/event";
import { rules,art,solidOverlayPack } from "./AuthoredRelayContent";
import { startAuthoredNpatchSkirmish } from "./AuthoredNpatchSkirmish";

export function startProductionSidebarGame(stock=false, attached=true) {
    const config=rules.clone().mergeWith(new IniFile(`[General]
BuildSpeed=0.15
MaximumQueuedObjects=10
[DEPOT]
Strength=100
TechLevel=-1
Sight=12
[BuildingTypes]
1=GARAGE
[GARAGE]
Strength=500
Power=0
Owner=Indigo,Ochre
Factory=UnitType
WeaponsFactory=yes
Sight=12
[VehicleTypes]
1=SCOUT
2=WORKER
3=EXTRA
[SCOUT]
Cost=100
Strength=100
Speed=6
Sight=12
ROT=12
Owner=Indigo,Ochre
Trainable=yes
TechLevel=1
BuildLimit=1
Prerequisite=GARAGE
Primary=FixtureHit
CanPassiveAquire=no
CanRetaliate=no
Locomotor={4A582741-9839-11d1-B709-00A024DDAFD1}
MovementZone=Normal
SpeedType=Track
[WORKER]
Cost=90
Strength=100
Speed=6
Sight=8
Owner=Indigo,Ochre
TechLevel=1
Prerequisite=GARAGE
CanPassiveAquire=no
CanRetaliate=no
Locomotor={4A582741-9839-11d1-B709-00A024DDAFD1}
MovementZone=Normal
SpeedType=Track
[EXTRA]
Cost=70
Strength=100
Speed=6
Sight=8
Owner=Indigo,Ochre
TechLevel=1
Prerequisite=GARAGE
CanPassiveAquire=no
CanRetaliate=no
Locomotor={4A582741-9839-11d1-B709-00A024DDAFD1}
MovementZone=Normal
SpeedType=Track
[MECHANIC]
Engineer=no
Sight=12
Primary=FixtureControl
CanPassiveAquire=no
CanRetaliate=no
[FixtureControl]
Range=10
ROF=15
Damage=1
Speed=100
Projectile=FixtureShot
Warhead=ControlWH
[ControlWH]
MindControl=yes
Verses=100%,100%,100%,100%,100%,100%,100%,100%,100%,100%,100%
[FixtureShot]
Inviso=yes
AG=yes
[FixtureHit]
Range=10
Damage=100
ROF=10
Speed=100
Projectile=FixtureShot
Warhead=DAMAGE
[Clear]
Track=100%
Wheel=100%
Foot=100%`));
    const graphics=art.clone().mergeWith(new IniFile("[GARAGE]\nFoundation=3x2\n[SCOUT]\nVoxel=yes\nCameo=scouticon\n[WORKER]\nVoxel=yes\nCameo=workericon\n[EXTRA]\nVoxel=yes\nCameo=extraicon"));
    const map=new MapFile().fromString(`[Basic]
Name=Authored production sidebar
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
1=30026
[Structures]
0=Blue,DEPOT,256,18,19,0,None,0,0,1,Guard,0,0,0,0,0
1=Blue,GARAGE,256,23,19,0,None,0,0,1,Guard,0,0,0,0,0
2=Amber,DEPOT,256,29,26,0,None,0,0,1,Guard,0,0,0,0,0
[Units]
0=Amber,SCOUT,256,23,23,0,Guard,None,0,0,0,0,0,0
1=Amber,WORKER,256,25,23,0,Guard,None,0,0,0,0,0,0
[Infantry]
0=Blue,MECHANIC,256,21,23,1,Guard,0,None,0,0,0,0,0`);
    const m=startAuthoredNpatchSkirmish(config,map,stock?"none":"extended-169",graphics);
    const {game,local,actions,turns,factory,queue}=m,other=game.getPlayerByName("Amber");
    const find=(name:string,owner:any)=>game.world.getAllObjects().find(o=>o.name===name&&o.owner===owner)!;
    const subject=find("SCOUT",other),alternate=find("WORKER",other),controller=find("MECHANIC",local),garage=find("GARAGE",local);
    const model=new CombatantSidebarModel(local,game);
    let lastCtrl=false;
    const renderer={onFrame:new EventDispatcher<any,any>()},sounds: string[]=[],announcements:string[][]=[];
    const noop=()=>{};
    const ui:any=new CombatantUi(game,local,true,queue,factory,model,renderer,{},{
        handleAvailableObjectsUpdate:(objects:any[])=>announcements.push(objects.map(o=>o.name).sort())
    },{}, {play:noop}, {play:(s:string)=>sounds.push(s)}, {}, {}, {}, {}, {}, {}, {}, {}, {},{});
    ui.worldInteraction={isEnabled:()=>true,getLastKeyModifiers:()=>({ctrlKey:lastCtrl})};
    if(attached)ui.initGameEventListeners();else model.updateAvailableObjects(game.art);
    const produced:any[]=[],owners:any[]=[];
    game.events.subscribe(EventType.FactoryProduceUnit,(e:any)=>{if(e.target.owner===local)produced.push({id:e.target.id,name:e.target.name,tick:game.currentTick});});
    game.events.subscribe(EventType.ObjectOwnerChange,(e:any)=>{if(e.target===subject||e.target===alternate)
        owners.push({name:e.target.name,old:e.prevOwner.name,owner:e.target.owner.name,tick:game.currentTick});});
    const q=local.production.getQueue(QueueType.Vehicles);
    const items=()=>model.tabs.flatMap(t=>t.items).filter(i=>i.target.rules.type!==undefined);
    const step=()=>turns.doGameTurn(game.currentTick*turns.getTurnMillis());
    const until=(p:()=>boolean,max=1000)=>{for(let n=0;n<max&&!p();n++)step();if(!p())throw Error("Timed out at "+game.currentTick+" "+JSON.stringify(read()));};
    const read=()=>({
        tick:game.currentTick,subject:subject.owner.name,alternate:alternate.owner.name,
        available:local.production.getAvailableObjects().map(o=>o.name).sort(),
        sidebar:items().map(i=>({name:i.target.rules.name,disabled:i.disabled,quantity:i.quantity,status:i.status})).sort((a,b)=>a.name.localeCompare(b.name)),
        credits:local.credits,queue:q.getAll().map(i=>({name:i.rules.name,quantity:i.quantity,spent:i.creditsSpent})),queueStatus:q.status,
        owners:[...owners],produced:[...produced],hash:game.getHash(),announcements:[...announcements],sounds:[...sounds],
        enemies:other.getOwnedObjects(true).map(o=>({name:o.name,id:o.id,spawned:o.isSpawned,hp:o.healthTrait?.health,tile:[o.tile.rx,o.tile.ry]})),
        victor:game.status===GameStatus.Ended&&!local.defeated&&other.defeated,
    });
    const capture=(name:"SCOUT"|"WORKER")=>{
        const unit=name==="SCOUT"?subject:alternate;
        actions.orderUnits([controller.id],OrderType.Attack,unit.id);
        until(()=>unit.owner===local);
    };
    const click=(name:string,button=0,ctrlKey=false,shiftKey=false,isTouch=false)=>{
        const item=items().find(i=>i.target.rules.name===name);
        if(!item||item.disabled)return false;
        ui.handleSidebarSlotClick({target:item.target,button,ctrlKey,shiftKey,isTouch});return true;
    };
    return {m,model,ui,read,q,step,until,capture,click,setCtrl:(v:boolean)=>{lastCtrl=v;},
        attackEnd:()=>{
            const paid=produced.find(o=>o.name==="SCOUT");
            if(!paid)throw Error("No paid Scout");
            const unit=game.getObjectById(paid.id);
            until(()=>garage.factoryTrait?.unitHasClearedFactory(unit,garage,game));
            // The ordinary skirmish start can include base units as well as
            // explicitly authored map pieces. Clear all live hostile assets by
            // actual orders rather than treating the depot's destruction as win.
            for(const enemy of other.getOwnedObjects(true).filter(o=>o.isSpawned&&!o.isDestroyed)){
                actions.orderUnits([paid.id],OrderType.Attack,enemy.id);
                until(()=>enemy.isDestroyed);
            }
            until(()=>game.status===GameStatus.Ended);
        },
        dispose(){ui.dispose();turns.dispose();game.dispose();}
    };
}
