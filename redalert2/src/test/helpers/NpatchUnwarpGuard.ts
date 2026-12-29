import {IniFile} from "@/data/IniFile";
import {MapFile} from "@/data/MapFile";
import {OrderType} from "@/game/order/OrderType";
import {EventType} from "@/game/event/EventType";
import {PointerType} from "@/engine/type/PointerType";
import {ActionFilter,DefaultActionHandler} from "@/gui/screen/game/worldInteraction/DefaultActionHandler";
import {UnitSelectionHandler} from "@/gui/screen/game/worldInteraction/UnitSelectionHandler";
import {startAuthoredNpatchSkirmish} from "./AuthoredNpatchSkirmish";
import {rules,art,solidOverlayPack} from "./AuthoredRelayContent";

export interface UnwarpCase {stock?:boolean;enemy?:boolean;plainCtrl?:boolean;plainAlt?:boolean;minimap?:boolean;normal?:boolean;infantry?:boolean;allied?:boolean;noClick?:boolean;selectClick?:boolean}
export function runUnwarpGuard(cfg:UnwarpCase={}){
    const defs=rules.clone().mergeWith(new IniFile(`[MultiplayerDialogSettings]
AlliesAllowed=yes
[General]
ChronoTrigger=yes
ChronoRangeMinimum=10000
ChronoMinimumDelay=40
ChronoDistanceFactor=32
[VehicleTypes]
1=TELEPORTER
2=FRIEND
[InfantryTypes]
1=TELEPORTINF
[TELEPORTER]
Strength=200
Owner=Indigo,Ochre
Speed=6
Sight=12
ROT=20
SpeedType=Track
MovementZone=Normal
Locomotor=${cfg.normal?"{4A582741-9839-11d1-B709-00A024DDAFD1}":"{4A582747-9839-11d1-B709-00A024DDAFD1}"}
Primary=TESTSHOT
CanPassiveAquire=no
CanRetaliate=no
[TELEPORTINF]
Strength=200
Owner=Indigo,Ochre
Speed=6
Sight=12
SpeedType=Foot
MovementZone=Infantry
Locomotor={4A582747-9839-11d1-B709-00A024DDAFD1}
Primary=TESTSHOT
CanPassiveAquire=no
CanRetaliate=no
[FRIEND]
Strength=500
Owner=Indigo,Ochre
Speed=6
Sight=8
SpeedType=Track
MovementZone=Normal
Locomotor={4A582741-9839-11d1-B709-00A024DDAFD1}
CanPassiveAquire=no
CanRetaliate=no
[TESTSHOT]
Damage=10
ROF=10
Range=10
Speed=100
FireOnce=yes
Projectile=SPARK
Warhead=DAMAGE
[SPARK]
Inviso=yes
AG=yes
[Clear]
Track=100%
Foot=100%`));
    const map=new MapFile().fromString(`[Basic]
Name=Authored unwarp guard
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
2=26026
[Structures]
0=Blue,DEPOT,256,18,18,0,None,0,0,1,Guard,0,0,0,0,0
1=Amber,DEPOT,256,30,26,0,None,0,0,1,Guard,0,0,0,0,0
${cfg.allied?"2=Azure,DEPOT,256,26,26,0,None,0,0,1,Guard,0,0,0,0,0":""}
[Units]
0=${cfg.enemy?"Amber":cfg.allied?"Azure":"Blue"},FRIEND,256,26,22,0,Guard,None,0,0,0,0,0,0
${cfg.infantry?"[Infantry]\n0=Blue,TELEPORTINF,256,20,22,1,Guard,0,None,0,0,0,0,0":"1=Blue,TELEPORTER,256,20,22,0,Guard,None,0,0,0,0,0,0"}
`);
    const {game,local,actions,turns}=startAuthoredNpatchSkirmish(defs,map,cfg.stock?"none":"extended-169",art.clone().mergeWith(new IniFile("[TELEPORTER]\nVoxel=yes\n[FRIEND]\nVoxel=yes\n[TELEPORTINF]")),cfg.allied);
    const actor=local.getOwnedObjects().find(o=>o.name===(cfg.infantry?"TELEPORTINF":"TELEPORTER"))!,target=game.world.getAllObjects().find(o=>o.name==="FRIEND")!;
    const teleports:number[]=[],shots:number[]=[],orders:number[]=[];
    game.events.subscribe(EventType.ObjectTeleport,(e:any)=>{if(e.target===actor)teleports.push(game.currentTick);});
    game.events.subscribe(EventType.WeaponFire,(e:any)=>{if(e.gameObject===actor)shots.push(game.currentTick);});
    const step=()=>turns.doGameTurn(game.currentTick*turns.getTurnMillis());
    const wait=(predicate:()=>boolean,max=200)=>{for(let i=0;i<max&&!predicate();i++)step();if(!predicate())throw Error("Condition timed out "+JSON.stringify(read()));};
    const read=()=>({tick:game.currentTick,at:[actor.tile.rx,actor.tile.ry],active:actor.warpedOutTrait.isActive(),
        invulnerable:actor.warpedOutTrait.isInvulnerable(),guard:!!actor.guardMode,hp:target.healthTrait.getHitPoints(),
        tasks:actor.unitOrderTrait.getTasks().map((t:any)=>t.constructor.name),hash:game.getHash()});
    try{
        actions.orderUnits([actor.id],OrderType.Move,23,22);
        wait(()=>actor.tile.rx===23&&actor.tile.ry===22&&(cfg.normal?actor.moveTrait.isIdle():actor.warpedOutTrait.isActive()));
        const before=read(),selection=game.getUnitSelection();
        const selector=new UnitSelectionHandler(undefined,undefined,local,selection,undefined,2,game.rules.npatchEdition,game);
        selector.selectSingleUnit(actor);
        const handler=DefaultActionHandler.factory({createTransientAnim(){}},selection,selector,local,game.map,game,game.rules.audioVisual);
        handler.onOrder.subscribe(({orderType,target:ref})=>{
            orders.push(orderType);
            const ids=selector.getSelectedUnits().map(o=>o.id);
            if(ref.obj)actions.orderUnits(ids,orderType,ref.obj.id);
            else actions.orderUnits(ids,orderType,ref.tile.rx,ref.tile.ry);
        });
        const hover={tile:target.tile,gameObject:target},mods=cfg.plainCtrl?{ctrlKey:true}:cfg.plainAlt?{altKey:true}:{ctrlKey:true,altKey:true};
        const current=()=>selector.getSelectedUnits();
        if(current().length!==1||current()[0]!==actor)throw Error("Actual selection unavailable");
        handler.update(hover,current(),false,mods,!!cfg.minimap);
        const pointer=handler.getPointerType(!!cfg.minimap),accepted=cfg.noClick?false:handler.execute(hover,current(),cfg.selectClick?ActionFilter.All:ActionFilter.NoSelect,false,false,mods,!!cfg.minimap);
        const selectedAfter=current().map(o=>o.id);
        step();
        const afterClick=read(),earlyShots=shots.slice(),earlyOrders=orders.slice();
        // A raw queued force command cannot bypass the active unwarp gate.
        if(!cfg.normal){actions.orderUnits([actor.id],OrderType.ForceAttack,target.id);step();}
        const afterRaw=read(),rawShots=shots.slice();
        wait(()=>!actor.warpedOutTrait.isActive());
        const expired=read(),settledMods={ctrlKey:true,altKey:true};
        selector.selectSingleUnit(actor);handler.update(hover,current(),false,settledMods,false);
        const settledPointer=handler.getPointerType(false);
        const settledAccepted=handler.execute(hover,current(),ActionFilter.NoSelect,false,false,settledMods,false);
        const hashes:number[]=[];for(let i=0;i<12;i++){step();hashes.push(game.getHash());}
        return {friendly:game.areFriendly(actor,target),before,afterClick,afterRaw,expired,teleports,earlyOrders,earlyShots,rawShots,pointer,accepted,selectedAfter,actorId:actor.id,
            settledPointer,settledAccepted,settledOrders:orders.slice(earlyOrders.length),after:read(),hashes};
    }finally{turns.dispose();game.dispose();}
}
