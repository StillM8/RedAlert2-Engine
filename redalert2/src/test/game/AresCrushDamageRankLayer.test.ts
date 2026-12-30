import {expect,test} from "bun:test";
import {IniFile} from "@/data/IniFile";
import {mergeAresBountyRuleLayer,mergeAresProfileRuleLayer} from "@/extensions/ares/AresBountyRulesLayer";
import {runOrdinaryCrushScenario,type CrushOptions} from "@/test/helpers/AresOrdinaryCrushScenario";
const cases:[CrushOptions,number,number,number[]][]=[
    [{mode:"ranked",rank:0},5,5,[5,9,13]],
    [{mode:"ranked",rank:1},9,9,[5,9,13]],
    [{mode:"ranked",rank:2},13,13,[5,9,13]],
    [{mode:"layer-reset",rank:0},30,30,[30,30,30]],
    [{mode:"layer-reset",rank:1},30,30,[30,30,30]],
    [{mode:"layer-reset",rank:2},30,30,[30,30,30]],
    [{mode:"layer-same-rank",rank:1},7,7,[30,7,30]],
    [{mode:"layer-same-rank",rank:2},30,30,[30,7,30]],
    [{mode:"layer-rank-only",rank:1},17,17,[5,17,13]],
    [{mode:"layer-rank-only",rank:2},13,13,[5,17,13]],
    [{mode:"layer-zero",rank:2},0,0,[0,0,0]],
    [{mode:"layer-malformed",rank:2},13,0,[5,9,13]],
    [{mode:"layer-special-deployer",rank:2},13,0,[5,9,13]],
    [{mode:"layer-special-convert",rank:2},13,0,[5,9,13]],
    ...(["npatch","phobos","mixed"] as const).map((profile):[CrushOptions,number,number,number[]]=>[{mode:"layer-reset",rank:2,profile},13,0,[5,9,13]]),
];
for(const [options,damage,backlash,tiers] of cases)test(`Ares crush damage rank layer ${options.mode}/${options.rank}/${options.profile??"ordinary"}`,()=>{
    const r=runOrdinaryCrushScenario(options),ordinary=(options.profile??"ordinary")==="ordinary"&&options.mode!=="layer-malformed"&&!options.mode.startsWith("layer-special-");
    expect(r.before.victim.rank).toBe(options.rank);expect(r.before.victim.parsed).toBe(damage);
    expect(r.before.victim.allRanks).toEqual({rookie:tiers[0],veteran:tiers[1],elite:tiers[2]});
    expect(r.crossed).toBe(true);expect(r.after.crusher.tile).toEqual([26,22]);expect(r.after.crusher.id).toBe(r.before.crusher.id);expect(r.after.crusher.live).toBe(true);
    expect(r.after.crusher.hp).toBe(r.before.crusher.hp-backlash);expect(r.after.victimDestroyed).toBe(true);expect(r.after.witnessHp).toBe(r.before.witness.hp);
    expect(r.deaths).toHaveLength(1);expect(r.deaths[0].actor).toBe("THORN");expect(r.deaths[0].source).toBe(r.before.crusher.id);expect(r.deaths[0].owner).toBe("Blue");expect(r.deaths[0].crush).toBe(true);
    expect(r.after.killed).toBe((r.before.killed??0)+1);
    if(ordinary)expect(r.damages.map(({actor,amount,source})=>({actor,amount,source}))).toEqual(backlash?[{actor:"RAMMER",amount:backlash,source:null}]:[]);
    else expect(r.damages.filter(x=>x.actor==="RAMMER"||x.actor==="WITNESS")).toEqual([]);
    if(options.mode.startsWith("layer-special-")){
        if(options.mode==="layer-special-deployer"){
            expect(r.special.deployed).toBe(true);expect(r.special.deployedEvents.map(x=>[x.id,x.deployed])).toEqual([[r.before.victim.id,true]]);
        }else expect(r.special.convert).toBe(true);
        expect(r.damages.map(({actor,amount,source})=>({actor,amount,source}))).toEqual([{actor:"THORN",amount:13,source:r.before.crusher.id}]);
    }
    console.log("ARES_CRUSH_RANK_LAYER "+JSON.stringify({options,r}));
},30000);

// Source-level controls for the same production merge called before game
// creation. The cases above separately exercise live GameFactory map layers.
const layered=()=>new IniFile(`[InfantryTypes]
0=OTHER
[OTHER]
Crushable=yes
Locomotor=Walk
MovementZone=Infantry
CrushDamage=2
CrushDamage.Elite=3
[THORN]
Locomotor=Walk
SpeedType=Foot
MovementZone=Infantry
Crushable=yes
CrushDamage=20
CrushDamage.Rookie=5
CrushDamage.Veteran=9
CrushDamage.Elite=13
Bounty.Value=20
Bounty.EliteValue=99
[Countries]
0=Old
1=Old2`);
test("Ares crush profile catalog append and same-layer rank/bounty semantics",()=>{
    const target=layered();
    mergeAresProfileRuleLayer(target,new IniFile(`[InfantryTypes]
0=THORN
[THORN]
CrushDamage=30
CrushDamage.Veteran=7
Bounty.Value=10
Bounty.RookieValue=2
[Countries]
0=New`),["Countries"],true);
    const thorn=target.getSection("THORN")!;
    expect(Array.from(target.getSection("InfantryTypes")!.entries.values())).toEqual(["OTHER","THORN"]);
    expect(Array.from(target.getSection("Countries")!.entries.values())).toEqual(["New"]);
    expect(thorn.get("CrushDamage")).toBe("30");expect(thorn.get("CrushDamage.Veteran")).toBe("7");
    expect(thorn.has("CrushDamage.Rookie")).toBe(false);expect(thorn.has("CrushDamage.Elite")).toBe(false);
    expect(thorn.get("Bounty.Value")).toBe("10");expect(thorn.get("Bounty.RookieValue")).toBe("2");expect(thorn.has("Bounty.EliteValue")).toBe(false);
    expect(target.getSection("OTHER")!.get("CrushDamage.Elite")).toBe("3");
    mergeAresBountyRuleLayer(target,new IniFile("[THORN]\nCrushDamage=0"),true);
    expect(thorn.get("CrushDamage")).toBe("0");expect(thorn.has("CrushDamage.Veteran")).toBe(false);
});
test("Ares crush rank reset absent for legacy call and ambiguous non-infantry catalog",()=>{
    const overlay=new IniFile("[InfantryTypes]\n0=THORN\n[THORN]\nCrushDamage=30\nBounty.Value=10");
    const held=mergeAresBountyRuleLayer(layered(),overlay);
    expect(held.getSection("THORN")!.get("CrushDamage.Elite")).toBe("13");
    expect(held.getSection("THORN")!.has("Bounty.EliteValue")).toBe(false);
    const duplicate=layered().mergeWith(new IniFile("[VehicleTypes]\n0=THORN"));
    mergeAresBountyRuleLayer(duplicate,overlay,true);
    expect(duplicate.getSection("THORN")!.get("CrushDamage.Elite")).toBe("13");
});
test("Ares crush rank reset holds special, inherited and non-scalar layers",()=>{
    for(const special of ["BalloonHover=yes","ConsideredAircraft=yes","Naval=yes","Passengers=1","$Inherits=OTHER","Locomotor=Jumpjet","MovementZone=Fly","Deployer=yes","IsSimpleDeployer=yes","Cloakable=yes","Cloakable.Deployed=yes","Convert.Script=OTHER","PoweredUnit=yes","PoweredBy=OTHER","Operator=OTHER","Harvester=yes","Slaved=yes","AttachEffect.Cloakable=yes","VeteranAbilities=CLOAK","CrushDamage.Veteran[]=7\nCrushDamage.Veteran[]=8"]){
        const target=layered();
        const overlay=new IniFile("[InfantryTypes]\n0=THORN\n[THORN]\nCrushDamage=30\n"+special);
        mergeAresBountyRuleLayer(target,overlay,true);
        expect(target.getSection("THORN")!.get("CrushDamage.Elite")).toBe("13");
    }
    for(const earlierSpecial of ["Deployer=yes","Cloakable=yes","Convert.Script=OTHER","Harvester=yes","PoweredBy=OTHER"]){
        const target=layered().mergeWith(new IniFile("[THORN]\n"+earlierSpecial));
        mergeAresBountyRuleLayer(target,new IniFile("[InfantryTypes]\n0=THORN\n[THORN]\nCrushDamage=30"),true);
        expect(target.getSection("THORN")!.get("CrushDamage.Elite")).toBe("13");
    }
});
