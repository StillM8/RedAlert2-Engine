import { expect, test } from "bun:test";
import { IniFile } from "@/data/IniFile";
import { startOpenTransportScenario } from "@/test/helpers/OpenTransportScenario";
import { captureWorldState, restoreWorldState } from "@/game/state/WorldStateSnapshot";

function start(options: { shield?: boolean; absorbOver?: boolean; penetrate?: boolean;
    inherited?: boolean; pass?: number; initial?: number; absorb?: number; filter?: string; specificPenetration?: string; warheadPass?: number; warheadAbsorb?: number; name?: string } = {}) {
    const g=startOpenTransportScenario("default",new IniFile(`[ShieldTypes]
0=Barrier
[Barrier]
Strength=30
InitialStrength=${options.initial??30}
Armor=light
InheritArmorFromTechno=${options.inherited?"yes":"no"}
AbsorbOverDamage=${options.absorbOver?"yes":"no"}
PassPercent=${options.pass??0}
AbsorbPercent=${options.absorb??1}
[DEPOT]
Armor=steel
ShieldType=${options.name??(options.shield===false?"none":"barrier")}
[OwnShot]
ROF=40
Damage=40
[DAMAGE]
Verses=100%,100%,100%,50%,100%,100%,100%,100%,100%,100%,100%
Shield.Penetrate=${options.penetrate?"yes":"no"}
Shield.AffectTypes=${options.filter??""}
Shield.Penetrate.Types=${options.specificPenetration??""}
Shield.PassPercent=${options.warheadPass??""}
Shield.AbsorbPercent=${options.warheadAbsorb??""}`));
    return g;
}
function hit(g:ReturnType<typeof start>,ticks:number=120) {
    const target=g.game.world.getAllObjects().find(o=>o.id===g.target.id)!;
    const observed=()=>[target.healthTrait.getHitPoints(),target.phobosShieldTrait?.getHitPoints()??null];
    const before=observed();
    for(let n=0;n<ticks;n++){
        g.step();
        if(JSON.stringify(before)!==JSON.stringify(observed()))return observed();
    }
    throw Error("Expected an actual weapon impact: "+JSON.stringify(g.read()));
}

for(const [name,opts,first,second,third] of [
    ["distinct armor and overflow",{},[1000,10],[980,0],[940,0]],
    ["absorb overflow", {absorbOver:true},[1000,10],[1000,0],[960,0]],
    ["inherited armor",{inherited:true},[990,0],[950,0],[910,0]],
    ["explicit penetration",{penetrate:true},[960,30],[920,30],[880,30]],
    ["per-type pass-through",{pass:.25},[990,10],[960,0],[920,0]],
    ["initial strength independent of capacity",{initial:12},[984,0],[944,0],[904,0]],
    ["warhead absorption and pass overrides",{warheadPass:.25,warheadAbsorb:.5},[990,20],[980,10],[970,0]],
    ["unmatched penetration type cannot bypass a shield",{penetrate:true,filter:"Different"},[1000,10],[980,0],[940,0]],
    ["penetration-specific list overrides general affected types",{penetrate:true,filter:"Different",specificPenetration:"BARRieR"},[960,30],[920,30],[880,30]],
    ["unknown shield reference creates no fabricated shield",{name:"UNDEFINED"},[960,null],[920,null],[880,null]],
    ["zero initial strength leaves a broken pool",{initial:0},[960,0],[920,0],[880,0]],
    ["vanilla without shield",{shield:false},[960,null],[920,null],[880,null]],
] as const) test(name,()=>{
    const g=start(opts);
    try{
        g.attack();
        expect(hit(g)).toEqual(first);
        expect(hit(g)).toEqual(second);
        expect(hit(g)).toEqual(third);
    } finally{g.dispose();}
},20000);

test("shield pool survives a strict stopped-combat checkpoint and contributes to deterministic object hash",()=>{
    const live=start(),cold=start();
    try{
        live.attack();expect(hit(live)).toEqual([1000,10]);
        // A strict snapshot of a live AttackTask currently fails generically;
        // save after a normal Stop order so this test isolates shield state.
        live.stop();live.step(3);
        const id=live.target.id, trait=live.target.phobosShieldTrait;
        const hash=trait.getHash(), objectHash=live.target.getHash(), state=trait.captureState();
        trait.restoreState({...state,hitPoints:30});
        expect(live.target.getHash()).not.toBe(objectHash);
        trait.restoreState(state);
        expect(live.target.getHash()).toBe(objectHash);
        expect(()=>trait.restoreState({...state,hitPoints:31})).toThrow();
        expect(trait.getHash()).toBe(hash);
        const save=JSON.parse(JSON.stringify(captureWorldState(live.game)));
        restoreWorldState(cold.game,save,{strict:true,createObject:(type,name)=>cold.game.createObject(type,name),
            spawnObject:(obj,tile)=>cold.game.restoreSpawnedObject(obj,tile),unspawnObject:obj=>cold.game.restoreUnspawnedObject(obj)});
        const restored=cold.game.world.getAllObjects().find(o=>o.id===id)!;
        expect(restored.phobosShieldTrait.getHitPoints()).toBe(10);
        expect(restored.phobosShieldTrait.captureState()).toEqual(state);
        expect(restored.phobosShieldTrait.getHash()).toBe(hash);
        expect(restored.healthTrait.getHitPoints()).toBe(1000);
        // Replay the next resolved shield/body damage pair at the trait boundary.
        // Live attack restoration and target positioning are independent unresolved gates.
        expect(restored.phobosShieldTrait.absorb(20,40)).toBe(trait.absorb(20,40));
        expect(restored.phobosShieldTrait.getHitPoints()).toBe(0);
        expect(restored.phobosShieldTrait.getHash()).toBe(trait.getHash());
    }finally{live.dispose();cold.dispose();}
},20000);
