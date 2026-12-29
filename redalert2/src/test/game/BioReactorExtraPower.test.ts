import {expect,test} from "bun:test";
import {IniFile,IniSection} from "@/data/IniFile";
import {MapFile} from "@/data/MapFile";
import {ObjectType} from "@/engine/type/ObjectType";
import {TechnoRules} from "@/game/rules/TechnoRules";
import {OrderType} from "@/game/order/OrderType";
import {EventType} from "@/game/event/EventType";
import {rules,art,solidOverlayPack} from "@/test/helpers/AuthoredRelayContent";
import {startAuthoredNpatchSkirmish} from "@/test/helpers/AuthoredNpatchSkirmish";

function rule(raw?:string,name="YAPOWR",type=ObjectType.Building){
    const ini=new IniSection(name);ini.set("Power","150");if(raw!==undefined)ini.set("ExtraPower",raw);
    return new TechnoRules(type,ini,0,{});
}

test("existing reactor battery reads a valid explicit integral ExtraPower, but never expands the special case to unrelated buildings",()=>{
    for(const value of ["50","60"," 75 ","+25","2147483647"]){
        const r=rule(value);expect(r.occupantsPowerBonus).toBe(Number(value));
        expect(r.canBeOccupied).toBe(true);expect(r.maxNumberOccupants).toBe(5);expect(r.power).toBe(150);
    }
    expect(rule("50","OTHER").occupantsPowerBonus).toBe(0);
    expect(rule("50","OTHER").canBeOccupied).toBe(false);
    const alias=new IniSection("OTHER");alias.set("Image","YAPOWR");alias.set("ExtraPower","50");
    expect(new TechnoRules(ObjectType.Building,alias,0,{}).occupantsPowerBonus).toBe(0);
    // An unrelated type sharing the legacy ID must not acquire the new authored bonus.
    expect(rule("50","YAPOWR",ObjectType.Vehicle).occupantsPowerBonus).toBe(100);
});
test("legacy missing/default and malformed, fractional, nonpositive or overflowing declarations preserve stock +100 and battery role",()=>{
    for(const raw of [undefined,""," ","no","50junk","1.5","50%","1e2","0x32","0","-1","Infinity","2147483648","99999999999999999999999"]){
        const r=rule(raw);expect(r.occupantsPowerBonus).toBe(100);expect(r.canBeOccupied).toBe(true);
        expect(r.maxNumberOccupants).toBe(5);expect(r.power).toBe(150);
    }
    const inherited=new IniFile("[Parent]\nExtraPower=50\n[YAPOWR]\n$Inherits=Parent\n").setPhobosInheritance(true);
    const reactor=inherited.getSection("YAPOWR")!;expect(reactor.getString("ExtraPower")).toBe("50");
    expect(new TechnoRules(ObjectType.Building,reactor,0,{}).occupantsPowerBonus).toBe(100);
    reactor.set("ExtraPower","75");expect(new TechnoRules(ObjectType.Building,reactor,0,{}).occupantsPowerBonus).toBe(75);
    const huge=new IniSection("YAPOWR");huge.set("MaxNumberOccupants","9007199254740991");huge.set("ExtraPower","50");
    expect(new TechnoRules(ObjectType.Building,huge,0,{}).occupantsPowerBonus).toBe(100);
});

/** Fully authored asset-free map using real world initialization, ordinary
 * local action queue, genuine garrison limbo/evacuation and house power.
 * The original MO browser gate separately observes paid stock-source actors. */
function cycle(raw:string|undefined,bonus:number){
    const cfg=rules.clone().mergeWith(new IniFile(`[BuildingTypes]
1=YAPOWR
[YAPOWR]
Strength=750
Cost=600
Owner=Indigo,Ochre
Armor=steel
Power=150
Sight=8
${raw===undefined?"":"ExtraPower="+raw}
[MECHANIC]
Engineer=no
Occupier=no
Strength=100
CanPassiveAquire=no
[Clear]
Foot=100%
Buildable=yes`));
    const gfx=art.clone().mergeWith(new IniFile("[YAPOWR]\nFoundation=1x1\n"));
    const map=new MapFile().fromString(`[Basic]
Name=Authored reactor power lifecycle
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
0=Blue,DEPOT,256,19,19,0,None,0,0,1,Guard,0,0,0,0,0,0
1=Amber,DEPOT,256,30,27,0,None,0,0,1,Guard,0,0,0,0,0,0
2=Blue,YAPOWR,256,23,22,0,None,0,0,1,Guard,0,0,0,0,0,0
[Infantry]
0=Blue,MECHANIC,256,22,22,1,Guard,0,None,0,0,0,0,0`);
    const {game,local,actions,turns}=startAuthoredNpatchSkirmish(cfg,map,"none",gfx);
    const host=(game.world.getAllObjects() as any[]).find(o=>o.name==="YAPOWR"&&o.owner===local),
        actor=(game.world.getAllObjects() as any[]).find(o=>o.name==="MECHANIC"&&o.owner===local);
    const events:any[]=[],hashes:number[]=[];
    const off=game.events.subscribe(EventType.PowerChange,(e:any)=>{if(e.target===local)events.push({tick:game.currentTick,amount:e.power,roster:host.garrisonTrait.getOccupantCount()});});
    const read=()=>({power:local.powerTrait.debugGetState().power,drain:local.powerTrait.debugGetState().drain,
        hostPower:(local.powerTrait as any).powerByObject.get(host),hp:host.healthTrait.getHitPoints(),actorHp:actor.healthTrait.getHitPoints(),
        roster:host.garrisonTrait.getOccupantsInEntryOrder().map((u:any)=>u.id),spawned:actor.isSpawned,owned:local.getOwnedObjects(true).includes(actor),
        world:game.world.hasObjectId(actor.id)});
    const until=(condition:()=>boolean)=>{
        for(let n=0;n<240&&!condition();n++){turns.doGameTurn(game.currentTick*turns.getTurnMillis());hashes.push(game.getHash());}
        expect(condition()).toBe(true);
    };
    try{
        expect(host&&actor).toBeTruthy();expect(host.rules.occupantsPowerBonus).toBe(bonus);
        expect(host.garrisonTrait.canAcceptOccupant(actor,game)).toBe(true);
        expect(actor.rules.occupier).toBe(false); // battery role, not firing garrison
        const empty=read();expect(empty).toMatchObject({power:150,drain:0,hostPower:150,hp:750,actorHp:100,roster:[],spawned:true,owned:true,world:true});
        for(let i=0;i<2;i++){
            actions.orderUnits([actor.id],OrderType.Occupy,host.id);
            until(()=>host.garrisonTrait.getOccupantCount()===1);
            expect(read()).toEqual({...empty,power:150+bonus,hostPower:150+bonus,roster:[actor.id],spawned:false,world:false});
            expect(host.primaryWeapon?.rules?.name).toBeUndefined();
            actions.orderUnits([host.id],OrderType.DeploySelected);
            until(()=>host.garrisonTrait.getOccupantCount()===0&&actor.isSpawned&&actor.unitOrderTrait.isIdle());
            expect(read()).toEqual(empty);
        }
        expect(events.map(e=>[e.amount,e.roster])).toEqual([[150+bonus,1],[150,0],[150+bonus,1],[150,0]]);
        return {hashes,events};
    }finally{off();turns.dispose();game.dispose();}
}
test("two actual ordinary boarding/evacuation cycles honor +50 authored, preserve same actor and repeat deterministic tick hashes",()=>{
    const a=cycle("50",50),b=cycle("50",50);expect(a.hashes.length).toBeGreaterThan(4);expect(a).toEqual(b);
});
test("two actual ordinary boarding/evacuation cycles preserve stock/no-tag, zero and malformed-tag +100 exactly",()=>{
    const stock=cycle(undefined,100);expect(cycle("0",100)).toEqual(stock);expect(cycle("bad",100)).toEqual(stock);
});
