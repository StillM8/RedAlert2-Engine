import { describe, expect, test } from "bun:test";
import { IniFile } from "@/data/IniFile";
import { IniSection } from "@/data/IniSection";
import { MapFile } from "@/data/MapFile";
import { OrderType } from "@/game/order/OrderType";
import { EventType } from "@/game/event/EventType";
import { PowerupType } from "@/game/type/PowerupType";
import { BuildStatus } from "@/game/gameobject/BuildStatus";
import { CrateRules, DEFAULT_PHOBOS_FREE_MCV_CREDITS_THRESHOLD } from "@/game/rules/CrateRules";
import { rules, art, solidOverlayPack } from "../helpers/AuthoredRelayContent";
import { startAuthoredNpatchSkirmish } from "../helpers/AuthoredNpatchSkirmish";
import type { NpatchEdition } from "@/extensions/npatch/Edition";
import type { PhobosEdition } from "@/extensions/phobos/MissionVariables";

type Options = {credits:number; threshold?:string; enabled?:string; keep?:"building"|"other-building"|"base"; phobos?:PhobosEdition; npatch?:NpatchEdition};
function run(options:Options) {
    const {credits,threshold,enabled,keep,phobos="0.4.0.2",npatch="none"}=options;
    const cfg=rules.clone(), graphics=art.clone();
    cfg.mergeWith(new IniFile(`[CrateRules]
CrateRegen=20
CrateImg=TileOverlay0
WaterCrateImg=TileOverlay0
UnitCrateType=SPARE
${threshold===undefined?"":"FreeMCV.CreditsThreshold="+threshold}
${enabled===undefined?"":"FreeMCV="+enabled}
[TileOverlay0]
Crate=yes
Land=Clear
[Powerups]
Unit=100,<none>,no,0
[AI]
BuildConst=DEPOT
[Indigo]
StartInMultiplayer.WithConst=${keep==="base"?"no":"yes"}
[BuildingTypes]
1=SHED
[SHED]
Strength=200
Owner=Indigo,Ochre
Sight=4
[DEPOT]
ConstructionYard=yes
Cost=2
Soylent=1
Crewed=no
[VehicleTypes]
1=COLLECTOR
2=SPARE
[VAN]
SpeedType=Track
Cost=100
MovementZone=Normal
[COLLECTOR]
Strength=200
Cost=100
Owner=Indigo,Ochre
Speed=6
ROT=10
Sight=10
SpeedType=Track
MovementZone=Normal
Locomotor={4A582741-9839-11d1-B709-00A024DDAFD1}
[SPARE]
Strength=200
Cost=100
Owner=Indigo,Ochre
Speed=6
ROT=10
Sight=10
SpeedType=Track
MovementZone=Normal
Locomotor={4A582741-9839-11d1-B709-00A024DDAFD1}
[Clear]
Track=100%
Wheel=100%
Amphibious=100%`));
    graphics.mergeWith(new IniFile("[COLLECTOR]\nVoxel=yes\n[SPARE]\nVoxel=yes\n[TileOverlay0]\n[SHED]\nFoundation=1x1"));
    const map=new MapFile().fromString(`[Basic]
Name=Authored unit crate recovery
MultiplayerOnly=yes
[Map]
Size=0,0,42,42
LocalSize=2,3,37,36
Theater=SNOW
[IsoMapPack5]
[OverlayPack]
1=${solidOverlayPack(255)}
[OverlayDataPack]
1=${solidOverlayPack(0)}
[Waypoints]
0=30023
1=41039
2=25027
[Structures]
0=Amber,DEPOT,256,39,33,0,None,0,0,1,Guard,0,0,0,0,0
${keep==="other-building"?"1=Blue,SHED,256,21,30,0,None,0,0,1,Guard,0,0,0,0,0":""}
[Units]
0=Blue,COLLECTOR,256,24,25,0,Guard,None,0,0,0,0,0,0
[Tags]
CRATES=0,Authored crate spawn,CRATES
[Triggers]
CRATES=Blue,<none>,Authored crate,0,1,1,1,0
[Events]
CRATES=1,13,0,1
[Actions]
CRATES=1,108,0,1,0,0,0,0,C`);
    // A real yard sale supplies the last one credit in the no-base cases.
    const sellYard=!keep||keep==="other-building";
    const {game,local:blue,actions,turns}=startAuthoredNpatchSkirmish(cfg,map,npatch,graphics,false,phobos,sellYard?credits-1:credits);
    const tick=()=>turns.doGameTurn(game.currentTick*turns.getTurnMillis());
    const count=(name:string)=>blue.getOwnedObjects(true).filter(o=>o.name===name).length;
    const events:{type:PowerupType;credits:number;owner:string;draw:number;source:number}[]=[];
    const sales:{id:number;credits:number}[]=[];
    const off=game.events.subscribe((event:any)=>{
        if(event.type===EventType.ObjectSell)sales.push({id:event.target.id,credits:blue.credits});
        if(event.type===EventType.CratePickup)events.push({type:event.target.type,credits:event.player.credits,owner:event.player.name,
            draw:game.prng.captureState().index,source:event.source.id});
    });
    try {
        const collector=blue.getOwnedObjects(true).find(o=>o.name==="COLLECTOR")!;
        if(!collector)throw Error("missing normal collector");
        if(sellYard){
            const yard=[...blue.buildings].find(o=>o.name==="DEPOT") as any;
            if(!yard)throw Error("missing initial yard");
            // A constructed starting yard begins BuildUp. The real Sell
            // action rejects it until Ready; wait for that state first.
            for(let i=0;i<240&&yard.buildStatus!==BuildStatus.Ready;i++)tick();
            if(yard.buildStatus!==BuildStatus.Ready||!yard.isSpawned)throw Error("initial yard did not finish normal buildup");
            const bankBeforeSale=blue.credits;
            actions.sellBuilding(yard.id);
            for(let i=0;i<240&&!sales.some(s=>s.id===yard.id);i++)tick();
            const matchingSales=sales.filter(s=>s.id===yard.id),sale=matchingSales[0];
            if(matchingSales.length!==1||!sale||game.world.hasObjectId(yard.id)||blue.buildings.has(yard)||
                sale.credits-bankBeforeSale!==1||sale.credits!==credits||blue.credits!==credits)
                throw Error("normal yard sale did not settle target wallet and remove host");
        }
        const before={credits:blue.credits,buildings:blue.buildings.size,van:count("VAN"),spare:count("SPARE"),picked:blue.cratesPickedUp};
        const crates=()=>game.world.getAllObjects().filter(o=>o.isOverlay()&&(o as any).rules.crate);
        for(let i=0;i<40&&!crates().length;i++)tick();
        const crate=crates()[0];
        if(!crate||game.crateGeneratorTrait.peekInsideCrate(crate)!==PowerupType.Unit)throw Error("missing real authored unit crate");
        actions.orderUnits([collector.id],OrderType.Move,crate.tile.rx,crate.tile.ry);
        for(let i=0;i<225&&!events.length;i++)tick();
        const after={credits:blue.credits,van:count("VAN"),spare:count("SPARE"),picked:blue.cratesPickedUp};
        return {before,after,events,removed:!game.world.hasObjectId(crate.id),collector:collector.id,
            owner:blue.name, tracked:game.crateGeneratorTrait.peekInsideCrate(crate)};
    } finally {off();turns.dispose();game.dispose();}
}
function check(options:Options,forced:boolean) {
    const r=run(options);
    expect(r.before.credits).toBe(options.credits);
    expect(r.before.buildings).toBe(options.keep==="building"||options.keep==="other-building"?1:0);
    expect(r.before.van).toBe(options.keep==="base"?1:0);
    expect(r.before.spare).toBe(0);
    expect(r.after.credits).toBe(r.before.credits);
    expect(r.after.van-r.before.van).toBe(forced?1:0);
    expect(r.after.spare-r.before.spare).toBe(forced?0:1);
    expect(r.after.picked-r.before.picked).toBe(1);
    expect(r.events).toHaveLength(1);
    expect(r.events[0]).toMatchObject({type:PowerupType.Unit,credits:options.credits,owner:r.owner,source:r.collector});
    expect(r.removed).toBe(true);
    expect(r.tracked).toBeUndefined();
    return r.events[0].draw;
}
describe("Phobos ordinary unit-crate base recovery",()=>{
    test("signed integer default and malformed threshold fallback",()=>{
        const ini=new IniSection("CrateRules");
        expect(new CrateRules().readIni(ini).phobosFreeMCV).toBe(true);
        expect(new CrateRules().readIni(ini).phobosFreeMCVCreditsThreshold).toBe(DEFAULT_PHOBOS_FREE_MCV_CREDITS_THRESHOLD);
        for(const [value,expected] of [["0",0],["-1",-1],["+1000",1000],["2147483647",2147483647],["-2147483648",-2147483648],
            ["1.5",1500],["1500%",1500],["2147483648",1500],["-2147483649",1500],["bad",1500]] as const){
            ini.set("FreeMCV.CreditsThreshold",value);
            expect(new CrateRules().readIni(ini).phobosFreeMCVCreditsThreshold).toBe(expected);
        }
        ini.set("FreeMCV","no");
        expect(new CrateRules().readIni(ini).phobosFreeMCV).toBe(false);
    });
    test("strict authored boundary retains the ordinary one-draw fallback",()=>{
        const forced=check({credits:1001,threshold:"1000"},true);
        const fallback=check({credits:1001,threshold:"1001"},false);
        expect(fallback-forced).toBe(1);
    });
    test("default threshold permits strictly above 1500 with absent FreeMCV",()=>{
        check({credits:1500},false);check({credits:1501},true);
    });
    test("explicit off and pre-existing building or base unit prevent the free base",()=>{
        check({credits:1501,threshold:"0",enabled:"no"},false);
        check({credits:1501,threshold:"0",keep:"building"},false);
        check({credits:1501,threshold:"0",keep:"other-building"},false);
        check({credits:1501,threshold:"0",keep:"base"},false);
    });
    test("stock and NPatch-only keep the existing default-disabled path",()=>{
        check({credits:1001,threshold:"0",phobos:"none"},false);
        check({credits:1001,threshold:"0",phobos:"none",npatch:"extended-169"},false);
    });
    test("combined selected profiles use the Phobos recovery threshold",()=>{
        check({credits:1001,threshold:"1000",npatch:"extended-169"},true);
    });
});
