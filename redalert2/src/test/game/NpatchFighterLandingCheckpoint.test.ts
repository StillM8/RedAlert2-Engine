import {test,expect} from "bun:test";
import {IniFile} from "@/data/IniFile";
import {MapFile} from "@/data/MapFile";
import {OrderType} from "@/game/order/OrderType";
import {EventType} from "@/game/event/EventType";
import {ZoneType} from "@/game/gameobject/unit/ZoneType";
import {DockOrder} from "@/game/order/DockOrder";
import {DockableTrait} from "@/game/gameobject/trait/DockableTrait";
import {TerrainType} from "@/engine/type/TerrainType";
import {GameFactory} from "@/game/GameFactory";
import {GameModes} from "@/game/ini/GameModes";
import {BoxedVar} from "@/util/BoxedVar";
import {ActionsApi} from "@/game/api/ActionsApi";
import {ActionFactory} from "@/game/action/ActionFactory";
import {ActionFactoryReg} from "@/game/action/ActionFactoryReg";
import {ActionQueue} from "@/game/action/ActionQueue";
import {SoloPlayTurnManager} from "@/network/gamestate/SoloPlayTurnManager";
import {Replay} from "@/network/gamestate/Replay";
import {ReplayRecorder} from "@/network/gamestate/ReplayRecorder";
import {captureWorldState,restoreWorldState} from "@/game/state/WorldStateSnapshot";
import {captureExtensionState,restoreExtensionState} from "@/game/state/ExtensionStateSnapshot";
import {rules,art,solidOverlayPack} from "../helpers/AuthoredRelayContent";
import type {NpatchEdition} from "@/extensions/npatch/Edition";

function start(edition:NpatchEdition="extended-169",resume?:Replay){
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
Name=Authored fighter landing checkpoint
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
    const terrain={getTileImage:()=>({terrainType:TerrainType.Clear,rampType:0,height:0}),isCliffTile:()=>false,isHighBridgeBoundaryTile:()=>false};
    const modes=new GameModes(new IniFile("[Battle]\n0=Battle,Landing,fixture.ini,standard,yes"),()=>cfg);
    const options={gameSpeed:5,gameMode:0,credits:1000,unitCount:0,maxSlots:2,shortGame:false,multiEngineer:true,cratesAppear:false,superWeapons:false,
        humanPlayers:["Blue","Amber"].map((name,i)=>({name,countryId:i,colorId:i,startPos:i,teamId:i})),aiPlayers:[]};
    const game=GameFactory.create(map as any,terrain,cfg,graphics,new IniFile(),new IniFile(),[],71,1,options as any,modes,true,{},undefined,new BoxedVar(false),new BoxedVar(-1),undefined,"legacy",edition);
    const local=game.getPlayerByName("Blue");game.init(local);game.start();
    const factory=new ActionFactory(),queue=new ActionQueue();new ActionFactoryReg().register(factory,game,local.name);
    const replay=new Replay();replay.name="Landing checkpoint";replay.gameOpts=options;if(resume)replay.actionRecords=resume.actionRecords.map(r=>({...r}));
    const recorder=new ReplayRecorder(game,replay);
    const restore=(world:unknown,extension?:unknown)=>{
        restoreWorldState(game,world,{strict:true,createObject:(t,n)=>game.createObject(t,n),spawnObject:(o,t)=>game.restoreSpawnedObject(o,t),unspawnObject:o=>game.restoreUnspawnedObject(o)});
        if(extension)restoreExtensionState(game,extension,{strict:true,superWeaponWorld:game});
    };
    const turns=new SoloPlayTurnManager(game,local,queue,undefined,recorder,resume?{records:resume.actionRecords,untilTick:resume.finishedTick,actionFactory:factory,worldState:resume.worldState,extensionState:resume.extensionState,
        restoreWorldState:s=>restore(s),restoreExtensionState:s=>restoreExtensionState(game,s,{strict:true,superWeaponWorld:game})}:undefined);
    turns.init();const actions=new ActionsApi(game as any,factory,queue,local);
    const flyer=local.getOwnedObjects().find(o=>o.name==="FIGHTER")!;
    const named=Object.fromEntries(local.getOwnedObjects().filter(o=>["PAD","ALT","PLAIN","REPAIR","YARD"].includes(o.name)).map(o=>[o.name,o]));
    const dockable=flyer.traits.find(DockableTrait)!;
    const lands:{tick:number,at:number[],id:number|null}[]=[];
    game.events.subscribe(EventType.ObjectLand,(e:any)=>{if(e.gameObject===flyer)lands.push({tick:game.currentTick,at:[flyer.tile.rx,flyer.tile.ry],id:dockable.dock?.id??null});});
    const read=()=>({tick:game.currentTick,hash:game.getHash(),tile:[flyer.tile.rx,flyer.tile.ry],position:flyer.position.worldPosition.toArray(),zone:flyer.zone,
        altitude:flyer.position.worldPosition.y,direction:flyer.direction,hp:flyer.healthTrait.getHitPoints(),dead:flyer.isDestroyed,
        dock:dockable.dock?.id??null,reserved:dockable.reservedDock?.id??null,preferred:flyer.airportBoundTrait.preferredAirport?.id??null,
        slots:Object.fromEntries(Object.values(named).filter(o=>o.dockTrait).map(o=>[o.name,o.dockTrait.captureState()])),
        tasks:flyer.unitOrderTrait.getTasks().map(t=>t.constructor.name)});
    const step=(n=1)=>{while(n-->0)turns.doGameTurn(game.currentTick*turns.getTurnMillis());};
    const wait=(p:()=>boolean,label:string,n=1000)=>{while(n-->0&&!p())step();if(!p())throw Error(label+" "+JSON.stringify(read()));};
    const dock=(name:string)=>{const target=named[name];const order=new DockOrder(game).set(flyer,game.createTarget(target,target.tile));
        if(!order.isValid())throw Error("Invalid authored dock order "+name);actions.orderUnits([flyer.id],OrderType.Dock,target.id);};
    const save=()=>{const r=new Replay();Object.assign(r,{name:replay.name,gameOpts:options,actionRecords:replay.actionRecords.map(a=>({...a})),
        worldState:captureWorldState(game),extensionState:captureExtensionState(game)});r.finish(game.currentTick);return r.serialize();};
    return {game,local,flyer,named,dockable,lands,read,step,wait,dock,save,restore,dispose(){turns.dispose();game.dispose();}};
}
function prepare(a:ReturnType<typeof start>){
    a.step(60);a.dock("PAD");a.wait(()=>a.read().dock===a.named.PAD.id&&a.flyer.zone===ZoneType.Ground,"Initial landing");
    a.dock("ALT");a.wait(()=>a.read().reserved===a.named.ALT.id&&a.flyer.zone===ZoneType.Air,"Active reservation");
    const approach=captureWorldState(a.game);
    a.wait(()=>a.read().dock===a.named.ALT.id&&a.flyer.zone===ZoneType.Air&&a.read().tasks.length===0,"Airborne descent");
    return approach;
}
for(const edition of ["extended-169","none"] as const)test(edition+" actual alternate helipad descent is cold-reconstructible; checkpoint returns displaced preferred airport",()=>{
    const a=start(edition);let b:typeof a|undefined;try{
        const approach=prepare(a);const saved=a.read(),world=captureWorldState(a.game),extension=captureExtensionState(a.game),replay=new Replay();replay.unserialize(a.save());
        const entry=world.objects.find(o=>o.id===a.flyer.id)!;
        expect(entry.core.airportLandingDescent).toEqual({version:1,padId:a.named.ALT.id});
        expect(entry.position?.worldY).toBe(saved.altitude);
        expect(approach.objects.find(o=>o.id===a.flyer.id)!.core.airportLandingDescent).toBeUndefined();
        console.log("saved",JSON.stringify(saved));
        expect(saved.zone).toBe(ZoneType.Air);expect(saved.altitude).toBeGreaterThan(0);expect(saved.preferred).toBe(a.named.ALT.id);
        b=start(edition,replay);b.step(saved.tick);expect(b.read()).toEqual(saved);
        expect(captureWorldState(b.game)).toEqual(world);expect(captureExtensionState(b.game)).toEqual(extension);
        expect(b.dockable.dock).toBe(b.named.ALT);expect(b.flyer.airportBoundTrait.preferredAirport).toBe(b.named.ALT);
        a.wait(()=>a.flyer.zone===ZoneType.Ground,"Land ALT");a.dock("PAD");a.wait(()=>a.read().dock===a.named.PAD.id&&a.flyer.zone===ZoneType.Ground,"Displaced PAD");
        const displaced=a.read();expect(displaced.preferred).toBe(a.named.PAD.id);
        a.restore(world,extension);const restored=a.read();console.log("displaced restore",JSON.stringify(restored));
        expect(restored).toEqual(saved);expect(a.dockable.dock).toBe(a.named.ALT);
        expect(a.flyer.airportBoundTrait.preferredAirport).toBe(a.named.ALT);
        const aLand=a.lands.length,bLand=b.lands.length;
        for(let i=0;i<40;i++){a.step();b.step();expect(a.read()).toEqual(b.read());}
        expect(a.lands.slice(aLand)).toEqual(b.lands.slice(bLand));expect(b.lands.slice(bLand)).toHaveLength(1);
        expect(a.read().zone).toBe(ZoneType.Ground);expect(a.read().dock).toBe(a.named.ALT.id);
        expect(captureWorldState(a.game)).toEqual(captureWorldState(b.game));expect(captureExtensionState(a.game)).toEqual(captureExtensionState(b.game));
        // A settled aircraft and ordinary ground mover retain old checkpoint shapes.
        expect(captureWorldState(a.game).objects.find(o=>o.id===a.flyer.id)!.core.airportLandingDescent).toBeUndefined();
        expect(captureWorldState(a.game).objects.find(o=>o.name==="SERVICER")!.core.airportLandingDescent).toBeUndefined();
        console.log("paired descent",edition,saved.tick,a.read().tick,a.lands.at(-1));
    }finally{a.dispose();b?.dispose();}
},60000);

const clone=<T,>(v:T):T=>JSON.parse(JSON.stringify(v));
test("airport descent forged Y, owner, pad/slot/backref, stripped marker and unrelated states reject before mutation",()=>{
    const a=start();try{
        const approach=prepare(a),world=captureWorldState(a.game),extension=captureExtensionState(a.game),saved=a.read();
        const flyer=(s:any)=>s.objects.find(o=>o.id===a.flyer.id),pad=(s:any)=>s.objects.find(o=>o.id===a.named.ALT.id);
        const dock=(s:any,name:string)=>s.objects.find(o=>o.id===a.named[name].id).traits.find(t=>t.key==="DockTrait").state;
        const cases:[string,(s:any)=>void][]=[
            ["wrong altitude",s=>{flyer(s).position.worldY+=1;}],
            ["wrong relative height",s=>{flyer(s).position.tileElevation+=1;}],
            ["nonfinite worldY",s=>{flyer(s).position.worldY=Infinity;}],
            ["marker absent",s=>{delete flyer(s).core.airportLandingDescent;}],
            ["bad marker version",s=>{flyer(s).core.airportLandingDescent.version=2;}],
            ["unexpected marker field",s=>{flyer(s).core.airportLandingDescent.extra=true;}],
            ["wrong valid pad",s=>{flyer(s).core.airportLandingDescent.padId=a.named.PAD.id;}],
            ["repair pad",s=>{flyer(s).core.airportLandingDescent.padId=a.named.REPAIR.id;}],
            ["pad owner",s=>{pad(s).ownerIndex=a.game.getPlayerByName("Amber").playerListIndex;}],
            ["pad cell moved",s=>{pad(s).position.rx+=1;}],
            ["pad slot removed",s=>{dock(s,"ALT").docked[0]=null;}],
            ["duplicate pad claim",s=>{dock(s,"PAD").docked[0]=a.flyer.id;}],
            ["inconsistent reservation",s=>{dock(s,"REPAIR").reserved[0]=a.flyer.id;}],
            ["occupied berth also reserved",s=>{dock(s,"ALT").reserved[0]=s.objects.find(o=>o.name==="SERVICER").id;}],
            ["wrong actor cell",s=>{flyer(s).position.rx+=1;}],
            ["wrong actor offset",s=>{flyer(s).position.tileOffset[0]+=1;}],
            ["wrong pad offset",s=>{pad(s).position.tileOffset[0]+=1;}],
            ["ground phase",s=>{flyer(s).core.zone=ZoneType.Ground;}],
            ["unrelated object marker",s=>{s.objects.find(o=>o.name==="SERVICER").core.airportLandingDescent=clone(flyer(s).core.airportLandingDescent);}],
        ];
        for(const [label,change] of cases){
            const bad=clone(world);change(bad);bad.players.find(p=>p.index===a.local.playerListIndex)!.credits+=19;
            const game=a.game as any,draw=game.generateRandom,drawInt=game.generateRandomInt;let rng=0;
            game.generateRandom=function(){rng++;return draw.call(this);};game.generateRandomInt=function(...args:any[]){rng++;return drawInt.apply(this,args);};
            try{expect(()=>a.restore(bad)).toThrow();}finally{game.generateRandom=draw;game.generateRandomInt=drawInt;}
            expect(rng).toBe(0);expect(a.read()).toEqual(saved);expect(captureWorldState(a.game)).toEqual(world);
            expect(captureExtensionState(a.game)).toEqual(extension);expect(a.dockable.dock).toBe(a.named.ALT);console.log("Rejected",label);
        }
        // Strict restoration of a real reserved airborne approach still
        // refuses an unclassified task; no callback reconstruction added.
        expect(approach.objects.find(o=>o.id===a.flyer.id)!.traits.find(t=>t.key==="UnitOrderTrait")?.state).toMatchObject({
            tasks:[{type:"unclassified-task"}]
        });
    }finally{a.dispose();}
},60000);
test("actual airborne reserved docking approach still fails strict cold restore",()=>{
    const a=start(),bHolder:{b?:ReturnType<typeof start>}={};try{
        a.step(60);a.dock("PAD");a.wait(()=>a.read().dock===a.named.PAD.id&&a.flyer.zone===ZoneType.Ground,"Home landed");
        a.dock("ALT");a.wait(()=>a.read().reserved===a.named.ALT.id&&a.flyer.zone===ZoneType.Air,"Live reserved approach");
        const save=new Replay();save.unserialize(a.save());const b=bHolder.b=start("extended-169",save);
        expect(()=>b.step(a.read().tick)).toThrow(/Cannot restore unit order task unclassified-task/);
    }finally{a.dispose();bHolder.b?.dispose();}
},60000);
