// A real paid reciprocal member held inside its delivering factory must not
// count as a visible addable pair match. No fixture writes to factory/actor.
import {expect,test} from "bun:test";
import {IniFile} from "@/data/IniFile";
import {MapFile} from "@/data/MapFile";
import {ObjectType} from "@/engine/type/ObjectType";
import {ActionType} from "@/game/action/ActionType";
import {EventType} from "@/game/event/EventType";
import {QueueType} from "@/game/player/production/ProductionQueue";
import {UnitSelectionHandler} from "@/gui/screen/game/worldInteraction/UnitSelectionHandler";
import {KeyboardHandler} from "@/gui/screen/game/worldInteraction/keyboard/KeyboardHandler";
import {KeyBinds} from "@/gui/screen/game/worldInteraction/keyboard/KeyBinds";
import {KeyCommandType} from "@/gui/screen/game/worldInteraction/keyboard/KeyCommandType";
import {SelectByTypeCmd} from "@/gui/screen/game/worldInteraction/keyboard/command/SelectTypeByCmd";
import {isNpatchUndeliveredFactoryVehicle} from "@/extensions/npatch/FactoryDeliverySelection";
import {startAuthoredNpatchSkirmish} from "../helpers/AuthoredNpatchSkirmish";
import {rules,art,solidOverlayPack} from "../helpers/AuthoredRelayContent";

test("F01 actual held paid reciprocal member does not prevent immediate map fallback; delivered member joins",()=>{
    const forms=[["FORM_A","FORM_B", -1],["FORM_B","FORM_A",1]] as const;
    const cfg=rules.clone().mergeWith(new IniFile(`[General]
BuildSpeed=0.03
MaximumQueuedObjects=4
[DEPOT]
ConstructionYard=yes
Factory=BuildingType
BaseNormal=yes
TechLevel=-1
Power=100
Sight=12
[BuildingTypes]
1=FIELD
[FIELD]
Factory=UnitType
WeaponsFactory=yes
Owner=Indigo,Ochre
Strength=300
Cost=150
TechLevel=-1
Sight=7
DeployTime=0.1
[VehicleTypes]
1=FORM_A
2=FORM_B
${forms.map(([name,other,tech])=>`[${name}]
Strength=100
Cost=100
Speed=7
ROT=8
TechLevel=${tech}
Owner=Indigo,Ochre
MovementZone=Normal
SpeedType=Track
Locomotor={4A582741-9839-11d1-B709-00A024DDAFD1}
Selectable=yes
CanPassiveAquire=no
CanRetaliate=no
Trainable=no
IsSimpleDeployer=yes
TrueConversion=yes
UnloadingClass=${other}
UndeploysInto=${other}`).join("\n")}
[Clear]
Track=100%
Wheel=100%
`));
    const graphics=art.clone().mergeWith(new IniFile("[FIELD]\nFoundation=3x2\n[FORM_A]\nVoxel=yes\n[FORM_B]\nVoxel=yes"));
    const map=new MapFile().fromString(`[Basic]
Name=Authored held reciprocal delivery selection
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
0=Blue,DEPOT,256,19,19,0,None,0,0,1,Guard,0,0,0,0,0
1=Blue,FIELD,256,23,22,0,None,0,0,1,Guard,0,0,0,0,0
2=Amber,DEPOT,256,30,26,0,None,0,0,1,Guard,0,0,0,0,0
[Units]
0=Blue,FORM_A,256,20,20,0,Guard,None,0,0,0,0,0,0
1=Blue,FORM_A,256,29,24,0,Guard,None,0,0,0,0,0,0
2=Blue,FORM_B,256,29,25,0,Guard,None,0,0,0,0,0,0
`);
    const {game,local,actions,turns,factory,queue}=startAuthoredNpatchSkirmish(cfg,map,"extended-169",graphics);
    const field=local.getOwnedObjects().find(o=>o.name==="FIELD")!;
    const seed=local.getOwnedObjects().find(o=>o.name==="FORM_A"&&o.tile.rx===20)!;
    const offA=local.getOwnedObjects().find(o=>o.name==="FORM_A"&&o.tile.rx===29)!;
    const offB=local.getOwnedObjects().find(o=>o.name==="FORM_B"&&o.tile.rx===29)!;
    expect([field,seed,offA,offB].every(o=>o?.owner===local&&o.isSpawned)).toBe(true);
    expect(game.localPlayer).toBe(local);
    const actualProduced:any[]=[];
    game.events.subscribe(EventType.FactoryProduceUnit,(e:any)=>{
        if(e.target.owner===local&&e.target.name==="FORM_B")actualProduced.push({tick:game.currentTick,id:e.target.id,value:e.target.purchaseValue});
    });
    const step=()=>turns.doGameTurn(game.currentTick*turns.getTurnMillis());
    const until=(fn:()=>boolean,max=900)=>{for(let i=0;i<max&&!fn();i++)step();if(!fn())throw Error("Authored factory wait timed out");};
    const visible=()=>game.world.getAllObjects().filter(o=>o.isSpawned&&!o.isDestroyed&&!o.isDisposed&&o.tile.rx<28);
    const selector=new UnitSelectionHandler({viewport:{x:0,y:0,width:100,height:100}},undefined,local,game.getUnitSelection(),
        {getEntitiesAtScreenBox:()=>visible().map(gameObject=>({gameObject}))},2,game.rules.npatchEdition,game);
    const keys=new KeyboardHandler(new KeyBinds(undefined,"",new IniFile("[Hotkey]")).loadHotKeys(new IniFile("[Hotkey]\nTypeSelect=84")),false);
    const cmd=new SelectByTypeCmd(selector);cmd.init();keys.registerCommand(KeyCommandType.TypeSelect,cmd);
    const ids=()=>selector.getSelectedUnits().map(o=>o.id),context=factory.getRegisteredOrderActionContext()!;
    const onSelection=()=>{
        const a=factory.create(ActionType.SelectUnits);a.player=local;a.unitIds=ids();queue.push(a);
    };
    const updates:any[]=[],onUpdate=(e:any)=>updates.push({query:e.queryType,ids:e.selection.map((o:any)=>o.id)});
    selector.onUserSelectionChange.subscribe(onSelection);selector.onUserSelectionUpdate.subscribe(onUpdate);
    const canonical=()=>context.getCanonicalSelectionState(game.getAllPlayers())[local.playerListIndex][1];
    const flush=()=>{step();expect(canonical()).toEqual(ids());};
    const press=()=>{
        const start=updates.length,prior=canonical(),tick=game.currentTick,rng=game.prng.getHash();
        const e={key:"t",keyCode:84,repeat:false,altKey:false,ctrlKey:false,shiftKey:false,metaKey:false,preventDefault(){},stopPropagation(){}} as KeyboardEvent;
        keys.handleKeyDown(e);keys.handleKeyUp(e);
        expect(game.currentTick).toBe(tick);expect(game.prng.getHash()).toBe(rng);expect(canonical()).toEqual(prior);
        const selected=ids(),result=updates.slice(start),wire=queue.peekAll().map(a=>({type:(a as any).actionType,data:Array.from(a.serialize())}));
        expect(result).toHaveLength(1);expect(result[0].ids).toEqual(selected);
        if(wire.length){
            expect(wire).toHaveLength(1);expect(wire[0].type).toBe(ActionType.SelectUnits);
            const decoded=factory.create(ActionType.SelectUnits);decoded.unserialize(Uint8Array.from(wire[0].data));
            expect(decoded.unitIds).toEqual(selected);
        }
        flush();
        return {actual:selected,query:result[0].query,wire,canonical:canonical()};
    };
    const inside=(u:any)=>field.factoryTrait.unitIsInsideFactory(u,field,game);
    const prime=()=>{selector.deselectAll();selector.selectSingleUnit(seed);expect(ids()).toEqual([seed.id]);flush();};
    const mapOrder=(starting:number[],exclude:number)=>[...new Set([...starting,...local.getOwnedObjects()
        .filter(o=>["FORM_A","FORM_B"].includes(o.name)&&o.id!==exclude).map(o=>o.id)])];
    try{
        for(let i=0;i<45;i++)step();
        const credits=local.credits;actions.queueForProduction(QueueType.Vehicles,ObjectType.Vehicle,"FORM_B",1);
        until(()=>!!field.factoryTrait.deliveringUnit);
        const paid=field.factoryTrait.deliveringUnit!;
        expect(paid.name).toBe("FORM_B");expect(paid.owner).toBe(local);expect(paid.purchaseValue).toBe(100);
        expect(local.credits).toBe(credits-100);expect(actualProduced).toEqual([{tick:game.currentTick-1,id:paid.id,value:100}]);
        expect(paid.isSpawned).toBe(true);expect(inside(paid)).toBe(true);expect(visible()).toContain(paid);
        expect(isNpatchUndeliveredFactoryVehicle("extended-169",paid,game)).toBe(true);
        expect(visible()).toContain(seed);expect(visible()).not.toContain(offA);expect(visible()).not.toContain(offB);
        prime();
        expect(field.factoryTrait.deliveringUnit).toBe(paid);expect(inside(paid)).toBe(true);
        const heldTick=game.currentTick,heldWant=mapOrder([seed.id],paid.id),held=press();
        expect(inside(paid)).toBe(true);expect(held.actual).not.toContain(paid.id);
        // Continue the normal delivery before checking the held desired
        // result, so the just-added test's red also proves the old delivered
        // control, not only a guessed assertion location.
        selector.deselectAll();flush();until(()=>!inside(paid));
        expect(paid.isSpawned).toBe(true);expect(isNpatchUndeliveredFactoryVehicle("extended-169",paid,game)).toBe(false);
        expect(visible()).toContain(paid);expect(paid.purchaseValue).toBe(100);
        prime();
        const exitTick=game.currentTick,deliveredFirstWant=[seed.id,paid.id],deliveredFirst=press(),deliveredSecond=press();
        const deliveredSecondWant=mapOrder(deliveredFirstWant,-1);
        expect(deliveredFirst.query).toBe(1);expect(deliveredFirst.actual).toEqual(deliveredFirstWant);
        expect(deliveredSecond.query).toBe(2);expect(deliveredSecond.actual).toEqual(deliveredSecondWant);
        expect(local.credits).toBe(credits-100);expect(actualProduced).toHaveLength(1);
        console.log("F01_TYPE_SELECT_DELIVERY "+JSON.stringify({seed:seed.id,offscreen:[offA.id,offB.id],paid:paid.id,paidValue:paid.purchaseValue,factory:field.id,actualProduced,
            heldTick,heldWant,held,exitTick,deliveredFirstWant,deliveredFirst,deliveredSecondWant,deliveredSecond}));
        // The first call should fall directly through to the on-map query
        // because the sole additional on-screen alias was not selectable.
        expect(held.query).toBe(2);expect(held.actual).toEqual(heldWant);
    }finally{selector.onUserSelectionChange.unsubscribe(onSelection);selector.onUserSelectionUpdate.unsubscribe(onUpdate);
        cmd.dispose();keys.dispose();selector.dispose();turns.dispose();game.dispose();}
},60000);
