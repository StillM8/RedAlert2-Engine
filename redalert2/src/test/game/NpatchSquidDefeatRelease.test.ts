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
import {EventType} from "@/game/event/EventType";
import {OrderType} from "@/game/order/OrderType";
import {SoloPlayTurnManager} from "@/network/gamestate/SoloPlayTurnManager";
import {rules,art,solidOverlayPack} from "../helpers/AuthoredRelayContent";
import type {NpatchEdition} from "@/extensions/npatch/Edition";
function run(edition:NpatchEdition,shortGame:boolean){
    const defs=rules.clone().mergeWith(new IniFile(`[General]
RefundPercent=50%
[DEPOT]
Strength=400
Cost=100
Crewed=no
KeepAlive=yes
Sight=8
[HOST]
Strength=1000
Owner=Indigo,Ochre
Speed=6
Locomotor={2BEA74E1-7CCA-11d3-BE14-00104B62A16C}
Armor=steel
Naval=yes
SpeedType=Float
MovementZone=Water
ROT=15
Sight=8
Parasiteable=yes
CanPassiveAquire=no
[VehicleTypes]
1=TRAP
2=HOST
3=STRIKER
[STRIKER]
Strength=100
Armor=steel
Owner=Indigo,Ochre
Speed=6
ROT=15
Sight=20
Primary=Strike
CanPassiveAquire=no
Locomotor={4A582741-9839-11d1-B709-00A024DDAFD1}
[Strike]
Range=30
Damage=500
ROF=600
Speed=100
Projectile=Flash
Warhead=DAMAGE
[TRAP]
Strength=100
Armor=light
Speed=6
ROT=15
Sight=9
Owner=Indigo,Ochre
Naval=yes
SpeedType=Float
MovementZone=Water
Locomotor={2BEA74E1-7CCA-11d3-BE14-00104B62A16C}
Primary=Bind
CanPassiveAquire=no
Organic=yes
KeepAlive=no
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
[Warheads]
70=BindWH
[BindWH]
Parasite=yes
Paralyzes=1
Verses=100%,100%,100%,100%,100%,100%,100%,100%,100%,100%,100%
[Clear]
Float=0%
[Water]
Float=100%
Foot=0%
Track=0%`));
    const map=new MapFile().fromString(`[Basic]
Name=Authored naval parasite defeat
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
2=24030
[Structures]
0=Blue,DEPOT,256,18,18,0,None,0,0,1,Guard,0,0,0,0,0
1=Amber,DEPOT,256,26,26,0,None,0,0,1,Guard,0,0,0,0,0
2=Azure,DEPOT,256,30,24,0,None,0,0,1,Guard,0,0,0,0,0
[Units]
0=Blue,TRAP,256,19,22,64,Guard,None,0,-1,0,0,0,-1,None,None,None,0
1=Amber,HOST,256,22,22,64,Guard,None,0,-1,0,0,0,-1,None,None,None,0
2=Amber,STRIKER,256,25,20,64,Guard,None,0,-1,0,0,0,-1,None,None,None,0
`);
    for(const t of map.tiles)if(t&&t.rx>=18&&t.rx<=26&&t.ry>=21&&t.ry<=25)t.tileNum=1;
    const terrain={getTileImage:(n:number)=>({terrainType:n===1?TerrainType.Water:TerrainType.Clear,rampType:0,height:0}),isCliffTile:()=>false,isHighBridgeBoundaryTile:()=>false};
    const modes=new GameModes(new IniFile("[Battle]\n0=Battle,Naval defeat,fixture.ini,standard,yes"),()=>defs);
    const humans=["Blue","Amber","Azure"].map((name,i)=>({name,countryId:i%2,colorId:i,startPos:i,teamId:i}));
    // Use the unaffected ship owner as local; the other two houses ensure
    // defeat is not immediately the end of the simulation.
    const game=GameFactory.create(map as any,terrain,defs,art.clone().mergeWith(new IniFile("[TRAP]\nVoxel=yes\n[HOST]\nVoxel=yes\n[STRIKER]\nVoxel=yes")),new IniFile(),new IniFile(),[],71,1,
        {gameSpeed:5,gameMode:0,credits:1000,unitCount:0,maxSlots:3,shortGame,multiEngineer:true,cratesAppear:false,superWeapons:false,humanPlayers:humans,aiPlayers:[]} as any,
        modes,true,{},undefined,new BoxedVar(false),new BoxedVar(-1),undefined,"legacy",edition);
    const blue=game.getPlayerByName("Blue"),amber=game.getPlayerByName("Amber"),azure=game.getPlayerByName("Azure");
    game.init(amber);game.start();
    const trap=blue.getOwnedObjects().find(x=>x.name==="TRAP")!,host=amber.getOwnedObjects().find(x=>x.name==="HOST")!,anchor=blue.getOwnedObjects().find(x=>x.name==="DEPOT")!;
    const striker=amber.getOwnedObjects().find(x=>x.name==="STRIKER")!,startVehicle=blue.getOwnedObjects().find(x=>x.name==="VAN")!;
    const factory=new ActionFactory(),one=new ActionQueue(),two=new ActionQueue();new ActionFactoryReg().register(factory,game,amber.name);
    const b=new SoloPlayTurnManager(game,blue,one,undefined,{recordActions(){}}),a=new SoloPlayTurnManager(game,amber,two,undefined,{recordActions(){}});
    b.init();a.init();let active=b;const ba=new ActionsApi(game as any,factory,one,blue),aa=new ActionsApi(game as any,factory,two,amber);
    const step=(n=1)=>{while(n-->0)active.doGameTurn(game.currentTick*active.getTurnMillis());};
    const defeats:{name:string,tick:number,disabled:boolean}[]=[],deaths:{id:number,tick:number}[]=[];
    game.events.subscribe(EventType.PlayerDefeated,(e:any)=>defeats.push({name:e.target.name,tick:game.currentTick,disabled:host.moveTrait.isDisabled()}));
    game.events.subscribe(EventType.ObjectDestroy,(e:any)=>deaths.push({id:e.target.id,tick:game.currentTick}));
    const read=()=>({tick:game.currentTick,hash:game.getHash(),status:game.status,tile:[host.tile.rx,host.tile.ry],host:host.id,zone:host.zone,hp:host.healthTrait.getHitPoints(),
        disabled:host.moveTrait.isDisabled(),infested:host.parasiteableTrait.isInfested(),paralyzed:host.parasiteableTrait.isParalyzed(),parasiteId:host.parasiteableTrait.getParasite()?.id??null,
        trap:trap.id,trapSpawned:trap.isSpawned,trapDestroyed:trap.isDestroyed,trapOwned:blue.getOwnedObjects(true).includes(trap),anchor:anchor.id,anchorDestroyed:!game.world.hasObjectId(anchor.id),shortGame:game.gameOpts.shortGame,blueAssetList:blue.getOwnedObjects(true).map(o=>({name:o.name,id:o.id,keep:o.rules.keepAlive,spawn:o.isSpawned,limbo:o.limboData?.inTransport??null})),
        blueDefeated:blue.defeated,amberDefeated:amber.defeated,azureDefeated:azure.defeated,blueCredits:blue.credits,defeats:defeats.slice(),deaths:deaths.slice()});
    try{
        ba.orderUnits([trap.id],OrderType.Attack,host.id);
        for(let i=0;i<400&&!host.parasiteableTrait.isInfested();i++)step();step(30);
        const held=read();expect(held.parasiteId).toBe(trap.id);expect(held.disabled).toBe(true);expect(held.trapSpawned).toBe(false);
        active=a;aa.orderUnits([host.id],OrderType.Move,25,22);step(15);const refused=read();expect(refused.tile).toEqual(held.tile);
        if(startVehicle){aa.orderUnits([striker.id],OrderType.Attack,startVehicle.id);for(let i=0;i<300&&!startVehicle.isDestroyed;i++)step();expect(startVehicle.isDestroyed).toBe(true);}
        active=b;ba.sellBuilding(anchor.id);
        for(let i=0;i<300&&game.world.hasObjectId(anchor.id);i++)step();
        const sold=read();
        // A fresh actual order after the defeated-house release must move.
        if(shortGame){for(let i=0;i<60&&!blue.defeated;i++)step();expect(blue.defeated).toBe(true);}
        if(!shortGame)step(5);const released=read();
        active=a;aa.orderUnits([host.id],OrderType.Move,25,22);step(1);
        const ordered=read();step(100);const moved=read();
        return {held,refused,sold,released,ordered,moved};
    }finally{a.dispose();b.dispose();game.dispose();}
}
test("B58 defeat of a real naval parasite owner releases victim and permits a new move",()=>{
    for(const edition of ["extended-169","none"] as const){
        const r=run(edition,true);console.log(JSON.stringify(r));
        expect(r.sold.anchorDestroyed).toBe(true);expect(r.sold.blueCredits-r.refused.blueCredits).toBe(50);
        expect(r.released.blueDefeated).toBe(true);expect(r.released.tick).toBe(r.released.defeats[0].tick+1);expect(r.sold.blueAssetList.map(x=>x.name)).toEqual(["TRAP"]);expect(r.released.amberDefeated).toBe(false);expect(r.released.azureDefeated).toBe(false);
        expect(r.released.trapDestroyed).toBe(true);expect(r.released.trapOwned).toBe(false);
        expect(r.released.disabled).toBe(false);expect(r.released.paralyzed).toBe(false);expect(r.released.parasiteId).toBe(null);
        expect(r.moved.tile).toEqual([25,22]);expect(r.moved.zone).toBe(r.held.zone);expect(r.moved.hp).toBe(r.released.hp);
        expect(r.moved.deaths.filter(x=>x.id===r.held.trap).length).toBe(1);expect(r.moved.defeats.map(x=>x.name)).toEqual(["Blue"]);expect(r.moved.status).toBe(r.held.status);expect(r.moved.blueAssetList).toEqual([]);
    }
});
test("ordinary full-game asset loss is not defeat when a significant organic parasite still exists",()=>{
    const r=run("extended-169",false);console.log(JSON.stringify(r));expect(r.sold.anchorDestroyed).toBe(true);expect(r.released.blueDefeated).toBe(false);
    expect(r.released.parasiteId).toBe(r.held.trap);expect(r.sold.blueAssetList.map(x=>x.name)).toEqual(["TRAP"]);expect(r.moved.trapDestroyed).toBe(false);expect(r.moved.tile).toEqual(r.held.tile);expect(r.moved.disabled).toBe(true);
});

test("same seeded ships and actions produce identical release and movement phase hashes",()=>{expect(run("extended-169",true)).toEqual(run("extended-169",true));});
