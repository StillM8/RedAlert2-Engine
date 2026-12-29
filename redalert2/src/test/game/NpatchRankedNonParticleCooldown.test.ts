import {test,expect} from "bun:test";
import {runRankedParticleCooldownProbe} from "../helpers/NpatchRankedParticleCooldownProbe";
import {rankedControls,checkNonParticleRankControl} from "../helpers/NpatchRankedParticleCooldownEvidence";
for(const c of rankedControls)test(`ordinary nonparticle rank cooldown, stock=${c.stock}, map rank=${c.rank}, ROF ability=${c.bonus}`,()=>{
    const r=runRankedParticleCooldownProbe(c.stock,c.rank,"none",c.bonus);
    expect(checkNonParticleRankControl(c,r)).toBe(r.after.tick);
},30000);
