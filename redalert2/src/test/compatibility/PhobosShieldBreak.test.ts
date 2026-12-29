import {expect,test} from "bun:test";
import {shieldBreakEncounter as encounter} from "@/test/helpers/PhobosShieldBreakScenario";

for(const [desc,opts,damage,result] of [
    ["break happens before the ordinary damaging projectile hit","",8,[992,0]],
    ["break filter supersedes general types","Shield.AffectTypes=other\nShield.Break.Types=BARRIER",8,[992,0]],
    ["nonmatching break filter retains conventional shield damage","Shield.AffectTypes=Barrier\nShield.Break.Types=other",8,[1000,22]],
    ["penetration and break can coexist","Shield.Penetrate=yes",8,[992,0]],
    ["zero-damage hit can break shield without causing body damage","",0,[1000,0]],
] as const) test(desc,()=>{
    const g=encounter(opts,damage);
    try{
        g.attack();for(let i=0;i<100&&g.target.phobosShieldTrait.getHitPoints()===30;i++)g.step();
        expect([g.target.healthTrait.getHitPoints(),g.target.phobosShieldTrait.getHitPoints()]).toEqual([...result]);
        if(result[1]===0) {
            const tick=g.game.currentTick;g.stop();g.step(8);expect(g.target.phobosShieldTrait.getHitPoints()).toBe(0);
            g.step();expect(g.game.currentTick).toBe(tick+9);expect(g.target.phobosShieldTrait.getHitPoints()).toBe(15);
        }
    }finally{g.dispose();}
},20000);

// Directly detonate a conventional warhead at the target cell the way a generic
// map-area effect would; a normal player order cannot select a zero-Verses target.
test("area effects gate break on effective armor Verses, authored override and target house",()=>{
    const allZero="0%,0%,0%,0%,0%,0%,0%,0%,0%,0%,0%";
    for(const [rules,expectBreak] of [["",false],["EffectsRequireVerses=no",true],["EffectsRequireVerses=no\nAffectsEnemies=no",false]] as const) {
        const g=encounter(rules,0,allZero);
        try{
            const shooter=g.game.world.getAllObjects().find(o=>o.name==="VAN")!;
            const wh=shooter.primaryWeapon.warhead;
            wh.detonate(g.game,0,g.target.tile,g.target.tileElevation,g.target.position.worldPosition,
                g.target.zone,undefined,{obj:g.target},{obj:shooter,player:shooter.owner,weapon:shooter.primaryWeapon},false,undefined);
            expect(g.target.phobosShieldTrait.getHitPoints()).toBe(expectBreak?0:30);
        }finally{g.dispose();}
    }
});
