import {IniFile} from "@/data/IniFile";
import {MapFile} from "@/data/MapFile";
import {OrderType} from "@/game/order/OrderType";
import {EventType} from "@/game/event/EventType";
import {AttackOrder} from "@/game/order/AttackOrder";
import {DefaultActionHandler,ActionFilter} from "@/gui/screen/game/worldInteraction/DefaultActionHandler";
import {UnitSelectionHandler} from "@/gui/screen/game/worldInteraction/UnitSelectionHandler";
import {startAuthoredNpatchSkirmish} from "./AuthoredNpatchSkirmish";
import {rules,art,solidOverlayPack} from "./AuthoredRelayContent";
import type {NpatchEdition} from "@/extensions/npatch/Edition";
export interface SabotageOwnershipOptions {edition?:NpatchEdition;kind?:"capture"|"garrison"|"hostile"|"force-friendly"|"ordinary-capture"|"force-capture"|"attack-move-capture"|"ally-transfer"|"hostile-transfer"|"destroyed";}
/** Fictional game-only authored orders: an engineer or infantry occupies
 * the target before the previously hostile actor reaches it. All ownership,
 * game damage and object-removal events come from the real simulation. */
export function runSabotageOwnership({edition="extended-169",kind="capture"}:SabotageOwnershipOptions={}){
    const attackMove=kind==="attack-move-capture",force=kind==="force-friendly"||kind==="force-capture",capture=kind==="capture"||kind==="ordinary-capture"||kind==="force-capture"||attackMove,garrison=kind==="garrison",ordinary=kind==="ordinary-capture";
    const thirdHouse=kind==="ally-transfer"||kind==="hostile-transfer";
    const cfg=rules.clone(),graphics=art.clone();
    cfg.mergeWith(new IniFile(`[CombatDamage]
C4Delay=0.02
[BuildingTypes]
1=WORKS
[WORKS]
Strength=400
Cost=200
Armor=steel
Owner=Indigo,Ochre
Sight=5
CanC4=yes
Capturable=yes
${garrison?"CanBeOccupied=yes\nMaxNumberOccupants=1":""}
[InfantryTypes]
1=FIELDOP
2=GUARD
[FIELDOP]
Strength=100
Cost=100
Owner=Indigo,Ochre
Sight=10
Speed=6
ROT=8
MovementZone=Infantry
Locomotor={4A582744-9839-11d1-B709-00A024DDAFD1}
C4=${ordinary?"no":"yes"}
Primary=MARK
CanPassiveAquire=no
CanRetaliate=no
Selectable=yes
[MARK]
Damage=5
ROF=20
Range=1
Speed=100
Projectile=GAME_INSTANT
Warhead=DAMAGE
[GAME_INSTANT]
Inviso=yes
AG=yes
AA=no
[GUARD]
Strength=100
Cost=100
Owner=Indigo,Ochre
Sight=4
Speed=6
Occupier=yes
CanPassiveAquire=no
MovementZone=Infantry
Locomotor={4A582744-9839-11d1-B709-00A024DDAFD1}
[MECHANIC]
Strength=100
Cost=100
Engineer=yes
CanPassiveAquire=no
[Clear]
Foot=100%
Track=100%
Wheel=100%`));
    graphics.mergeWith(new IniFile("[WORKS]\nFoundation=1x1\n[FIELDOP]\n[GUARD]"));
    const owner=garrison?"Civilian":kind==="force-friendly"?"Blue":"Amber";
    const map=new MapFile().fromString(`[Basic]
Name=Authored game attack ownership change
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
${thirdHouse?"2=27028":""}
[Structures]
0=Blue,DEPOT,256,19,19,0,None,0,0,1,Guard,0,0,0,0,0
1=Amber,DEPOT,256,30,26,0,None,0,0,1,Guard,0,0,0,0,0
2=${owner},WORKS,128,25,22,0,None,0,0,1,Guard,0,0,0,0,0
${thirdHouse?"3=Azure,DEPOT,256,27,28,0,None,0,0,1,Guard,0,0,0,0,0":""}
[Infantry]
0=Blue,FIELDOP,256,19,22,1,Guard,0,None,0,0,0,0,0
1=Blue,${garrison?"GUARD":"MECHANIC"},256,24,22,1,Guard,0,None,0,0,0,0,0
`);
    const {game,local,actions,turns}=startAuthoredNpatchSkirmish(cfg,map,edition,graphics,thirdHouse);
    if(kind==="ally-transfer"){
        const alliance=game.alliances.forceAlliance(local,game.getPlayerByName("Azure"));
        game.onAllianceChange(alliance,local,true);
    }
    const target=game.world.getAllObjects().find(o=>o.name==="WORKS")!,actor=local.getOwnedObjects().find(o=>o.name==="FIELDOP")!,
        helper=local.getOwnedObjects().find(o=>o.name===(garrison?"GUARD":"MECHANIC"))!;
    if(!target||!actor||!helper||!target.c4ChargeTrait)throw Error("Missing authored ownership change fixture");
    const events:any[]=[],chargeTicks:number[]=[],actorInside:number[]=[],shots:any[]=[];
    game.events.subscribe(EventType.BuildingCapture,(e:any)=>{if(e.target===target)events.push({kind:"capture",tick:game.currentTick,oldOwner:e.oldOwner?.name??null,owner:target.owner.name});});
    game.events.subscribe(EventType.BuildingGarrison,(e:any)=>{if(e.target===target)events.push({kind:"garrison",tick:game.currentTick,owner:target.owner.name});});
    game.events.subscribe(EventType.EnterObject,(e:any)=>{if(e.target===target)events.push({kind:"entry",tick:game.currentTick,source:e.source.id,owner:target.owner.name});});
    game.events.subscribe(EventType.ObjectDestroy,(e:any)=>{if(e.target===target||e.target===helper)events.push({kind:"destroy",tick:game.currentTick,id:e.target.id,targetOwner:e.target.owner.name,
        by:e.attackerInfo?.player?.name??null,source:e.attackerInfo?.obj?.id??null});});
    game.events.subscribe(EventType.WeaponFire,(e:any)=>{if(e.gameObject===actor)shots.push({tick:game.currentTick,weapon:e.weapon.name});});
    const pos=(o:any)=>[o.tile.rx,o.tile.ry],subject=(o:any)=>({id:o.id,hp:o.healthTrait.getHitPoints(),owner:o.owner.name,owned:local.getOwnedObjects(true).includes(o),
        spawned:o.isSpawned,dead:o.isDestroyed,at:pos(o),task:o.unitOrderTrait.getCurrentTask()?.constructor.name??null});
    const read=()=>({tick:game.currentTick,building:{id:target.id,owner:target.owner.name,hp:target.healthTrait.getHitPoints(),dead:target.isDestroyed,
        present:game.world.hasObjectId(target.id),charged:target.c4ChargeTrait?.hasCharge()??false,roster:target.garrisonTrait?.getOccupantsInEntryOrder().map(o=>o.id)??[]},
        actor:subject(actor),helper:subject(helper),events:events.slice(),chargeTicks:chargeTicks.slice(),actorInside:actorInside.slice(),shots:shots.slice()});
    const step=(n=1)=>{while(n-->0){
        turns.doGameTurn(game.currentTick*turns.getTurnMillis());
        if(target.c4ChargeTrait?.hasCharge())chargeTicks.push(game.currentTick);
        if(target.isSpawned&&actor.isSpawned&&game.map.tileOccupation.isTileOccupiedBy(actor.tile,target))actorInside.push(game.currentTick);
    }};
    const wait=(p:()=>boolean,label:string,max=600)=>{for(let i=0;i<max&&!p();i++)step();if(!p())throw Error(label+" "+JSON.stringify(read()));};
    const model=game.getUnitSelection(),selector=new UnitSelectionHandler(undefined,undefined,local,model,undefined,2,edition,game);
    const mouse=DefaultActionHandler.factory({createTransientAnim:()=>{}},model,selector,local,game.map,game,game.rules.audioVisual);
    try{
        step(45);const initial=read(),clicks:any[]=[];
        if(force){
            const order=new AttackOrder(game,{forceAttack:true}).set(actor,game.createTarget(target,target.tile));
            if(!order.isValid()||!order.isAllowed())throw Error("Authored explicit force order was not valid");
            clicks.push({orderType:OrderType.ForceAttack,id:target.id});
            actions.orderUnits([actor.id],OrderType.ForceAttack,target.id);
        }else if(attackMove){
            clicks.push({orderType:OrderType.AttackMove,id:target.id});
            actions.orderUnits([actor.id],OrderType.AttackMove,target.id);
        }else{
            selector.selectSingleUnit(actor);const selected=selector.getSelectedUnits();
            mouse.onOrder.subscribe(({orderType,target}:any)=>{clicks.push({orderType,id:target.obj?.id??null});actions.orderUnits(selected.map(o=>o.id),orderType,target.obj.id);});
            const hover={gameObject:target,tile:target.tile};mouse.update(hover,selected,false,{});
            if(!mouse.execute(hover,selected,ActionFilter.All,false,false,{}))throw Error("Actual game attack click failed");
        }
        step();const begun=read(),descriptor=actor.unitOrderTrait.getCurrentTask()?.getDeterministicState()??null;
        let activeRestoreError:string|null=null,activeUnchanged=false;
        if(!ordinary){
            const state=actor.unitOrderTrait.captureState(),hash=game.getHash();
            try{actor.unitOrderTrait.restoreState(state,{strict:true,game,resolveObjectById:(id:number)=>game.getObjectById(id)});}
            catch(e){activeRestoreError=String(e);activeUnchanged=game.getHash()===hash&&JSON.stringify(actor.unitOrderTrait.captureState())===JSON.stringify(state);}
        }
        let changed:any=null;
        if(capture||garrison){
            actions.orderUnits([helper.id],capture?OrderType.Capture:OrderType.Occupy,target.id);
            wait(()=>target.owner===local,"Actual owner-changing command failed");
            changed=read();
            if(changed.building.charged||changed.chargeTicks.length||changed.building.dead)throw Error("Ownership change did not precede game charge placement");
        }
        if(thirdHouse||kind==="destroyed"){
            step(6);
            if(actor.unitOrderTrait.getCurrentTask()?.constructor.name!=="PlantC4Task"||actorInside.length||chargeTicks.length)throw Error("Race not in approach");
            if(thirdHouse){
                game.changeObjectOwner(target,game.getPlayerByName("Azure"));
                if(game.areFriendly(actor,target)!==(kind==="ally-transfer"))throw Error("Wrong third-house allegiance");
            }else game.destroyObject(target);
            changed=read();
        }
        step(250);
        const after=read();
        // A surviving actor must be controllable, not merely present in its house's list.
        actions.orderUnits([actor.id],OrderType.Move,21,23);
        wait(()=>actor.tile.rx===21&&actor.tile.ry===23&&!actor.unitOrderTrait.getCurrentTask(),"Follow-up move failed");
        const followUp=subject(actor);
        return {kind,initial,clicks,begun,descriptor,activeRestoreError,activeUnchanged,changed,after,followUp};
    }finally{turns.dispose();game.dispose();}
}
