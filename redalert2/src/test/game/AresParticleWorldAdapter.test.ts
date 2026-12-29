import {expect,test} from "bun:test";
import {IniFile} from "@/data/IniFile";
import {startNpatchImpactAirburstScenario} from "@/test/helpers/NpatchImpactAirburstScenario";

// Runtime entrypoint regression. The scheduler adapter supplies target and
// warhead resolvers; the shared combat methods still need the actual Game.
test("a live standalone Ares cloud can hurt registered structures without a projectile or an NPatch profile",()=>{
    const g=startNpatchImpactAirburstScenario("none",1,"none",false,false,false,false,.5,false,undefined,rules=>{
        rules.mergeWith(new IniFile("[Particles]\n0=LOCALMIST\n[LOCALMIST]\nBehavesLike=Gas\nMaxEC=3\nDamage=3\nDamageRange=1\nWarhead=ParentWH"));
    });
    try{
        const before=g.read(),victim=g.game.world.getObjectById(before.center) as any;
        g.game.spawnAresDamageParticle("LOCALMIST",victim.position.worldPosition.toArray(),g.game.world.getObjectById(before.source));
        for(let i=0;i<15;i++)g.step();
        const after=g.read();
        expect(after.hp[4]).toBeLessThan(before.hp[4]);expect(after.shots).toHaveLength(0);expect(after.trace).toHaveLength(0);
        for(let i=0;i<15;i++)g.step();expect(g.read().hp).toEqual(after.hp);
    }finally{g.dispose();}
});
