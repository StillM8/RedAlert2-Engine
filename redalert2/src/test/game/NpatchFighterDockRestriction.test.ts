import {test,expect} from "bun:test";
import {IniFile} from "@/data/IniFile";
import {MapFile} from "@/data/MapFile";
import {OrderType} from "@/game/order/OrderType";
import {EventType} from "@/game/event/EventType";
import {ZoneType} from "@/game/gameobject/unit/ZoneType";
import {DockOrder} from "@/game/order/DockOrder";
import {DockableTrait} from "@/game/gameobject/trait/DockableTrait";
import {PointerType} from "@/engine/type/PointerType";
import {ActionFilter,DefaultActionHandler} from "@/gui/screen/game/worldInteraction/DefaultActionHandler";
import {UnitSelectionHandler} from "@/gui/screen/game/worldInteraction/UnitSelectionHandler";
import {startAuthoredNpatchSkirmish} from "../helpers/AuthoredNpatchSkirmish";
import {rules,art,solidOverlayPack} from "../helpers/AuthoredRelayContent";
import type {NpatchEdition} from "@/extensions/npatch/Edition";

function run(edition:NpatchEdition){
    const cfg=rules.clone().mergeWith(new IniFile(`[General]
FlightLevel=256
[BuildingTypes]
1=PAD
2=ALT
3=PLAIN
4=REPAIR
5=YARD
[PAD]
Strength=500
Owner=Indigo,Ochre
Sight=20
Helipad=yes
NumberOfDocks=1
[ALT]
Strength=500
Owner=Indigo,Ochre
Sight=20
Helipad=yes
NumberOfDocks=1
[PLAIN]
Strength=500
Owner=Indigo,Ochre
Sight=20
[REPAIR]
Strength=500
Owner=Indigo,Ochre
Sight=20
UnitRepair=yes
NumberOfDocks=1
[YARD]
Strength=500
Owner=Indigo,Ochre
Sight=20
Naval=yes
NumberOfDocks=1
[VehicleTypes]
1=SERVICER
[SERVICER]
Strength=300
Armor=steel
Owner=Indigo,Ochre
Sight=8
Speed=10
ROT=10
Dock=REPAIR
MovementZone=Normal
SpeedType=Track
Locomotor={4A582741-9839-11d1-B709-00A024DDAFD1}
[AircraftTypes]
0=FIGHTER
[FIGHTER]
Strength=200
Armor=steel
Owner=Indigo,Ochre
Sight=12
Speed=16
ROT=15
Landable=yes
AirportBound=yes
Dock=PAD,ALT
MovementZone=Fly
Locomotor={4A582746-9839-11d1-B709-00A024DDAFD1}
SpeedType=Winged
MoveToShroud=yes
IsSelectableCombatant=yes
CanPassiveAquire=no
[Clear]
Foot=100%
Track=100%
Wheel=100%
Winged=100%
Amphibious=100%`));
    const graphics=art.clone().mergeWith(new IniFile("[FIGHTER]\nVoxel=yes\n[SERVICER]\nVoxel=yes\n"+["PAD","ALT","PLAIN","REPAIR","YARD"].map(n=>"["+n+"]\nFoundation=1x1\nDockingOffset0="+(n==="REPAIR"?"-256":"0")+",0,0").join("\n")));
    const map=new MapFile().fromString(`[Basic]
Name=Authored fighter landing controls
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
0=Blue,DEPOT,256,18,18,0,None,0,0,1,Guard,0,0,0,0,0
1=Amber,DEPOT,256,30,26,0,None,0,0,1,Guard,0,0,0,0,0
2=Blue,PAD,256,21,21,0,None,0,0,1,Guard,0,0,0,0,0
3=Blue,ALT,256,25,24,0,None,0,0,1,Guard,0,0,0,0,0
4=Blue,PLAIN,256,27,22,0,None,0,0,1,Guard,0,0,0,0,0
5=Blue,REPAIR,256,27,24,0,None,0,0,1,Guard,0,0,0,0,0
6=Blue,YARD,256,25,21,0,None,0,0,1,Guard,0,0,0,0,0
[Units]
0=Blue,SERVICER,128,24,25,0,Guard,None,0,0,0,0,0,0
[Aircraft]
0=Blue,FIGHTER,128,22,21,0,None,None,0,0,0,Guard,None,0
`);
    const {game,local,actions,turns}=startAuthoredNpatchSkirmish(cfg,map,edition,graphics);
    const flyer=local.getOwnedObjects().find(o=>o.name==="FIGHTER")!, servicer=local.getOwnedObjects().find(o=>o.name==="SERVICER")!;
    const named=Object.fromEntries(local.getOwnedObjects().filter(o=>["PAD","ALT","PLAIN","REPAIR","YARD"].includes(o.name)).map(o=>[o.name,o]));
    const pad=named.PAD,alt=named.ALT;
    const dockable=flyer.traits.find(DockableTrait);
    const model=game.getUnitSelection(),handler=new UnitSelectionHandler({}, {},local,model,{},2,edition,game);
    const pointer=DefaultActionHandler.factory({createTransientAnim(){}},model,handler,local,game.map,game,game.rules.audioVisual);
    const emitted:{order:OrderType,target?:number,typed:number}[]=[],lands:{tick:number,at:number[],dock:string|null}[]=[];
    pointer.onOrder.subscribe((e:any)=>{
        emitted.push({order:e.orderType,target:e.target.obj?.id,typed:e.feedbackType});
        if(e.target.obj)actions.orderUnits([flyer.id],e.orderType,e.target.obj.id);
        else actions.orderUnits([flyer.id],e.orderType,e.target.tile.rx,e.target.tile.ry);
    });
    game.events.subscribe(EventType.ObjectLand,(e:any)=>{if(e.gameObject===flyer)lands.push({tick:game.currentTick,at:[flyer.tile.rx,flyer.tile.ry],dock:dockable.dock?.name??null});});
    const pos=()=>[flyer.tile.rx,flyer.tile.ry];
    const read=(includeHash=true)=>({tick:game.currentTick,hash:includeHash?game.getHash():null,hp:flyer.healthTrait.getHitPoints(),tile:pos(),zone:flyer.zone,altitude:flyer.position.worldPosition.y,dead:flyer.isDestroyed,
        dock:dockable.dock?.name??null,reserved:dockable.reservedDock?.name??null,preferred:flyer.airportBoundTrait.preferredAirport?.name??null,
        slots:Object.fromEntries(Object.values(named).filter(o=>o.dockTrait).map(o=>[o.name,{docked:o.dockTrait.isDocked(flyer),reserved:o.dockTrait.hasReservedDockForUnit(flyer)}])),
        lands:lands.slice(),tasks:flyer.unitOrderTrait.getTasks().map(t=>t.constructor.name)});
    const step=()=>turns.doGameTurn(game.currentTick*turns.getTurnMillis());
    const wait=(p:()=>boolean,n=1200)=>{while(n-->0&&!p())step();if(!p())throw Error("Dock flight timeout "+JSON.stringify(read()));};
    const click=(target:any,force:boolean)=>{
        model.deselectAll();handler.selectSingleUnit(flyer);
        const hover={gameObject:target?.isBuilding?.()?target:undefined,tile:target?.tile??target};
        pointer.update(hover,handler.getSelectedUnits(),false,{altKey:force},false);
        const cur=pointer.getPointerType(false);
        const accepted=pointer.execute(hover,handler.getSelectedUnits(),ActionFilter.All,false,false,{altKey:force});
        return {cur,accepted,order:emitted.at(-1)};
    };
    const sample=(name:string,force=true,rawDock=false)=>{
        const target=named[name],start=read();
        const cmd=rawDock?(actions.orderUnits([flyer.id],OrderType.Dock,target.id),{cur:null,accepted:true,order:{order:OrderType.Dock,target:target.id,typed:null}}):click(target,force);
        let airborne=false,visitedAir=false,invalid=false,release=false,validReserved=false;
        const history:any[]=[];
        for(let i=0;i<(rawDock?40:450);i++){
            step();const s=read(i%30===0);if(s.zone===ZoneType.Air)airborne=true;
            if(s.tile[0]===target.tile.rx&&s.tile[1]===target.tile.ry){
                if(s.zone===ZoneType.Air)visitedAir=true;
                if(s.zone!==ZoneType.Air&&!target.helipadTrait)invalid=true;
            }
            if(!target.helipadTrait&&(s.dock===name||s.reserved===name||s.slots[name]?.docked||s.slots[name]?.reserved))invalid=true;
            if(["REPAIR","YARD"].some(k=>s.dock===k||s.reserved===k||s.slots[k]?.docked||s.slots[k]?.reserved))invalid=true;
            if(target.helipadTrait&&s.slots[name]?.reserved)validReserved=true;
            if(s.dock!==start.dock)release=true;
            if(i%30===0)history.push(s);
            if(airborne&&s.zone===ZoneType.Ground&&s.dock&&s.tasks.length===0)break;
        }
        const end=read();return {name,cmd,start,end,airborne,visitedAir,invalid,release,validReserved,history};
    };
    try{
        for(let i=0;i<60;i++)step();const d=new DockOrder(game).set(flyer,game.createTarget(pad,pad.tile));console.log(JSON.stringify({valid:d.isValid(),dockRules:flyer.rules.dock,unit:flyer.isUnit(),naval:flyer.rules.naval,padNaval:pad.rules.naval,build:pad.buildStatus,validUnit:pad.dockTrait.isValidUnitForDock(flyer),spawn:flyer.isSpawned,available:pad.dockTrait.getAvailableDockCount()}));
        actions.orderUnits([flyer.id],OrderType.Dock,pad.id);wait(()=>pad.dockTrait.isDocked(flyer)&&flyer.zone===ZoneType.Ground&&flyer.unitOrderTrait.getTasks().length===0);
        const initial=read();const trials=["PLAIN","REPAIR","YARD"].map(n=>sample(n));
        const raw=["PLAIN","REPAIR","YARD"].map(n=>sample(n,false,true));
        const alternate=sample("ALT",false);
        const ground=game.map.tiles.getByMapCoords(24,22)!;const groundClick=click(ground,true);
        let flew=false,visitedGroundAir=false;
        for(let i=0;i<450;i++){step();const s=read(false);if(s.zone===ZoneType.Air)flew=true;
            if(s.zone===ZoneType.Air&&s.tile[0]===24&&s.tile[1]===22)visitedGroundAir=true;
            if(flew&&s.zone===ZoneType.Ground&&s.dock==="ALT"&&s.tasks.length===0)break;}
        const end=read(),repair=named.REPAIR,dockLegality=Object.fromEntries(Object.values(named).map(o=>[o.name,new DockOrder(game).set(flyer,game.createTarget(o,o.tile)).isValid()]));
        const groundDock=new DockOrder(game).set(servicer,game.createTarget(repair,repair.tile));
        const groundRepairAllowed=groundDock.isValid(),groundHp=servicer.healthTrait.getHitPoints();
        actions.orderUnits([servicer.id],OrderType.Dock,repair.id);wait(()=>repair.dockTrait.isDocked(servicer));
        return {initial,trials,raw,alternate,groundClick,flew,visitedGroundAir,end,dockLegality,groundRepairAllowed,groundHp,groundRepairDocked:repair.dockTrait.isDocked(servicer)};
    }finally{turns.dispose();game.dispose();}
}
test("B50 force-move fighter traverses but never docks at a plain structure, repair depot or naval yard",()=>{
    for(const edition of ["extended-169","none"] as const){
        const r=run(edition);console.log(JSON.stringify({...r,trials:r.trials.map(({history,...t})=>t),raw:r.raw.map(({history,...t})=>t),alternate:{...r.alternate,history:undefined}}));
        expect(r.initial.dock).toBe("PAD");expect(r.initial.zone).toBe(ZoneType.Ground);expect(r.initial.hp).toBe(100);
        for(const p of r.trials){
            expect(p.cmd.cur).toBe(PointerType.Move);expect(p.cmd.accepted).toBe(true);expect(p.cmd.order?.order).toBe(OrderType.ForceMove);
            expect(p.airborne).toBe(true);expect(p.visitedAir).toBe(true);expect(p.release).toBe(true);expect(p.invalid).toBe(false);
            expect(p.end.dock).toBe("PAD");expect(p.end.zone).toBe(ZoneType.Ground);expect(p.end.dead).toBe(false);
            expect(p.end.lands.length-p.start.lands.length).toBe(1);
        }
        for(const raw of r.raw){expect(raw.invalid).toBe(false);expect(raw.end.dock).toBe("PAD");expect(raw.airborne).toBe(false);}
        expect(r.alternate.cmd.cur).toBe(PointerType.Occupy);expect(r.alternate.cmd.order?.order).toBe(OrderType.Dock);expect(r.alternate.validReserved).toBe(true);
        expect(r.alternate.end.dock).toBe("ALT");expect(r.alternate.end.zone).toBe(ZoneType.Ground);expect(r.alternate.end.preferred).toBe("ALT");
        expect(r.groundClick.cur).toBe(PointerType.Move);expect(r.groundClick.order?.order).toBe(OrderType.ForceMove);expect(r.flew).toBe(true);expect(r.visitedGroundAir).toBe(true);
        expect(r.end.dock).toBe("ALT");expect(r.end.dead).toBe(false);expect(r.end.hp).toBe(r.initial.hp);
        expect(r.end.lands.every(l=>l.dock==="PAD"||l.dock==="ALT")).toBe(true);
        for(const n of ["PLAIN","REPAIR","YARD"])expect(r.dockLegality[n]).toBe(false);
        expect(r.groundRepairAllowed).toBe(true);expect(r.groundRepairDocked).toBe(true);expect(r.groundHp).toBe(150);
    }
});
test("B50 identical actual flight orders repeat sampled game hashes",()=>{expect(run("extended-169")).toEqual(run("extended-169"));});
