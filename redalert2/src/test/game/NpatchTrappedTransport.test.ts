import {test,expect} from "bun:test";
import {IniFile} from "@/data/IniFile";
import {MapFile} from "@/data/MapFile";
import {TerrainType} from "@/engine/type/TerrainType";
import {GameFactory} from "@/game/GameFactory";
import {GameModes} from "@/game/ini/GameModes";
import {BoxedVar} from "@/util/BoxedVar";
import {ActionsApi} from "@/game/api/ActionsApi";
import {ActionFactory} from "@/game/action/ActionFactory";
import {ActionFactoryReg} from "@/game/action/ActionFactoryReg";
import {ActionQueue} from "@/game/action/ActionQueue";
import {EnterTransportOrder} from "@/game/order/EnterTransportOrder";
import {PointerType} from "@/engine/type/PointerType";
import {OrderType} from "@/game/order/OrderType";
import {SoloPlayTurnManager} from "@/network/gamestate/SoloPlayTurnManager";
import {rules,art,solidOverlayPack} from "../helpers/AuthoredRelayContent";
import type {NpatchEdition} from "@/extensions/npatch/Edition";

function run(edition:NpatchEdition, trapped:boolean, paralyze=true) {
    const defs=rules.clone().mergeWith(new IniFile(`[General]
HoverHeight=64
HoverBob=0.1
HoverAcceleration=0.1
HoverBrake=0.1
[VAN]
Strength=1000
Armor=steel
ROT=15
Sight=8
Parasiteable=yes
CanPassiveAquire=no
Passengers=3
SizeLimit=2
MovementZone=Amphibious
SpeedType=Hover
Locomotor={4A582742-9839-11d1-B709-00A024DDAFD1}
[VehicleTypes]
1=TRAP
2=CLEANER
[CLEANER]
Strength=100
Armor=steel
Owner=Indigo,Ochre
Speed=6
ROT=15
Sight=8
Primary=Heal
CanPassiveAquire=no
Locomotor={4A582741-9839-11d1-B709-00A024DDAFD1}
[Heal]
Range=9
Damage=-30
ROF=600
Speed=100
Projectile=Flash
Warhead=CleanWH
[CleanWH]
Verses=100%,100%,100%,100%,100%,100%,100%,100%,100%,100%,100%
[TRAP]
Strength=100
Armor=light
Speed=6
ROT=15
Sight=9
Owner=Indigo,Ochre
MovementZone=Amphibious
SpeedType=Amphibious
Locomotor={4A582741-9839-11d1-B709-00A024DDAFD1}
Primary=Bind
CanPassiveAquire=no
Organic=yes
[Bind]
Range=8
Damage=1
ROF=120
Speed=100
Projectile=Flash
Warhead=BindWH
LimboLaunch=yes
[Flash]
Inviso=yes
AG=yes
AA=yes
[Warheads]
70=BindWH
71=CleanWH
[BindWH]
Parasite=yes
Paralyzes=${paralyze?1:0}
Verses=100%,100%,100%,100%,100%,100%,100%,100%,100%,100%,100%
[MECHANIC]
Engineer=no
Size=1
[Clear]
Foot=100%
Track=100%
Amphibious=100%
Hover=100%
[Water]
Foot=0%
Track=0%
Amphibious=100%
Hover=100%`));
    const map=new MapFile().fromString(`[Basic]
Name=Authored offshore passenger order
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
0=Blue,DEPOT,256,18,18,0,None,0,0,1,Guard,0,0,0,0,0
1=Amber,DEPOT,256,26,26,0,None,0,0,1,Guard,0,0,0,0,0
[Units]
0=Blue,TRAP,256,19,22,64,Guard,None,0,-1,0,0,0,-1,None,None,None,0
1=Amber,VAN,256,22,22,64,Guard,None,0,-1,0,0,0,-1,None,None,None,0
2=Amber,CLEANER,256,26,22,64,Guard,None,0,-1,0,0,0,-1,None,None,None,0
[Infantry]
0=Amber,MECHANIC,256,25,22,1,Guard,0,None,0,0,0,0,0
`);
    for(const t of map.tiles) if(t && t.rx>=20&&t.rx<=23&&t.ry>=20&&t.ry<=24) t.tileNum=1;
    const terrain={getTileImage:(n:number)=>({terrainType:n===1?TerrainType.Water:TerrainType.Clear,rampType:0,height:0}),isCliffTile:()=>false,isHighBridgeBoundaryTile:()=>false};
    const modes=new GameModes(new IniFile("[Battle]\n0=Battle,Shore,fixture.ini,standard,yes"),()=>defs);
    const humans=["Blue","Amber"].map((name,i)=>({name,countryId:i,colorId:i,startPos:i,teamId:i}));
    const game=GameFactory.create(map as any,terrain,defs,art.clone().mergeWith(new IniFile("[TRAP]\nVoxel=yes\n[CLEANER]\nVoxel=yes")),new IniFile(),new IniFile(),[],71,1,
        {gameSpeed:5,gameMode:0,credits:1000,unitCount:0,maxSlots:2,shortGame:false,multiEngineer:true,cratesAppear:false,superWeapons:false,humanPlayers:humans,aiPlayers:[]} as any,
        modes,true,{},undefined,new BoxedVar(false),new BoxedVar(-1),undefined,"legacy",edition);
    const blue=game.getPlayerByName("Blue"),amber=game.getPlayerByName("Amber");game.init(blue);game.start();
    const trap=blue.getOwnedObjects().find(o=>o.name==="TRAP")!,host=amber.getOwnedObjects().find(o=>o.name==="VAN")!,rider=amber.getOwnedObjects().find(o=>o.name==="MECHANIC")!;
    const cleaner=amber.getOwnedObjects().find(o=>o.name==="CLEANER")!;
    const factory=new ActionFactory(),one=new ActionQueue(),two=new ActionQueue();new ActionFactoryReg().register(factory,game,blue.name);
    const b=new SoloPlayTurnManager(game,blue,one,undefined,{recordActions(){}}),a=new SoloPlayTurnManager(game,amber,two,undefined,{recordActions(){}});
    b.init();a.init();let active=b;const ba=new ActionsApi(game as any,factory,one,blue),aa=new ActionsApi(game as any,factory,two,amber);
    const step=(n=1)=>{while(n-->0)active.doGameTurn(game.currentTick*active.getTurnMillis());};
    const read=()=>({hash:game.getHash(),tile:[host.tile.rx,host.tile.ry],zone:host.zone,disabled:host.moveTrait.isDisabled(),infected:host.parasiteableTrait.isInfested(),
        parasite:host.parasiteableTrait.getParasite()?.id??null,trap:trap.id,stationary:host.moveTrait.isIdle(),riderTasks:rider.unitOrderTrait.getTasks().map(t=>t.constructor.name),tasks:host.unitOrderTrait.getTasks().map(t=>t.constructor.name),rider:rider.id,
        aboard:host.transportTrait.units.map(u=>u.id),shorePass:game.map.terrain.getPassableSpeed(host.tile,rider.rules.speedType,true,false)});
    try{
        if(trapped){ba.orderUnits([trap.id],OrderType.Attack,host.id);for(let i=0;i<400&&!host.parasiteableTrait.isInfested();i++)step();step(30);}
        const before=read();console.log(JSON.stringify({before,trapTile:[trap.tile.rx,trap.tile.ry],trapTasks:trap.unitOrderTrait.getTasks().map(t=>t.constructor.name),trapSpawned:trap.isSpawned,hostZ:host.tileElevation}));expect(before.shorePass).toBe(0);
        if(trapped){expect(before.infected).toBe(true);expect(before.disabled).toBe(paralyze);expect(before.parasite).toBe(trap.id);expect(trap.isSpawned).toBe(false);}
        const order=new EnterTransportOrder(game).set(rider,game.createTarget(host,host.tile));
        const cursorAllowed=order.getPointerType(false)===PointerType.Occupy;
        active=a;aa.orderUnits([rider.id],OrderType.EnterTransport,host.id);step(1);const attempted=read();step(120);const after=read();
        let cleaned,boarded;
        if(trapped&&paralyze){
            aa.orderUnits([cleaner.id],OrderType.Attack,host.id);
            for(let i=0;i<200&&host.parasiteableTrait.isInfested();i++)step();
            expect(host.parasiteableTrait.isInfested()).toBe(false);
            if(trap.isSpawned&&!trap.isDestroyed) {active=b;ba.orderUnits([trap.id],OrderType.Move,18,20);step(1);active=a;}
            step(120);cleaned=read();
            aa.orderUnits([rider.id],OrderType.EnterTransport,host.id);
            for(let i=0;i<250&&!host.transportTrait.units.includes(rider);i++)step();
            boarded=read();
        }
        return {before,cursorAllowed,attempted,after,cleaned,boarded};
    }finally{a.dispose();b.dispose();game.dispose();}
}

test("trapped #169 transport does not accept an indirect shore-move order from a passenger",()=>{
    const r=run("extended-169",true);
    console.log(JSON.stringify(r));
    expect(r.cursorAllowed).toBe(false);expect(r.attempted.tasks).toEqual(r.before.tasks);expect(r.attempted.riderTasks).toEqual(r.before.riderTasks);
    expect(r.after.tile).toEqual(r.before.tile);expect(r.after.infected).toBe(true);expect(r.after.disabled).toBe(true);expect(r.after.aboard).toEqual([]);expect(r.after.stationary).toBe(true);expect(r.after.parasite).toBe(r.before.parasite);
    expect(r.cleaned?.tile).toEqual(r.before.tile);expect(r.cleaned?.aboard).toEqual([]);expect(r.cleaned?.tasks).toEqual([]);
    expect(r.boarded?.aboard).toEqual([r.after.rider]);expect(r.boarded?.tile).not.toEqual(r.before.tile);
});
test("ordinary offshore transport can approach and board; unaffected profile is unchanged",()=>{
    for(const [edition,trapped] of [["extended-169",false],["none",true]] as const){
        const r=run(edition,trapped);
        console.log(JSON.stringify(r));
        expect(r.cursorAllowed).toBe(true);if(!trapped){expect(r.after.aboard).toEqual([r.after.rider]);expect(r.after.tile).not.toEqual(r.before.tile);}
        else {expect(r.attempted.tasks).not.toEqual(r.before.tasks);expect(r.cleaned?.aboard).toEqual([r.after.rider]);}
    }
});

test("an actual nonparalyzing parasite does not deny hover transport boarding",()=>{const r=run("extended-169",true,false);expect(r.cursorAllowed).toBe(true);expect(r.after.aboard).toEqual([r.after.rider]);});

test("repeat the same real action sequence on identical authored matches",()=>{expect(run("extended-169",true)).toEqual(run("extended-169",true));});
