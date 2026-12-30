import {expect,test} from "bun:test";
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
    ...(["npatch","phobos","mixed"] as const).map((profile):[CrushOptions,number,number,number[]]=>[{mode:"layer-reset",rank:2,profile},13,0,[5,9,13]]),
];
for(const [options,damage,backlash,tiers] of cases)test(`Ares crush damage rank layer ${options.mode}/${options.rank}/${options.profile??"ordinary"}`,()=>{
    const r=runOrdinaryCrushScenario(options),ordinary=(options.profile??"ordinary")==="ordinary"&&options.mode!=="layer-malformed";
    expect(r.before.victim.rank).toBe(options.rank);expect(r.before.victim.parsed).toBe(damage);
    expect(r.before.victim.allRanks).toEqual({rookie:tiers[0],veteran:tiers[1],elite:tiers[2]});
    expect(r.crossed).toBe(true);expect(r.after.crusher.tile).toEqual([26,22]);expect(r.after.crusher.id).toBe(r.before.crusher.id);expect(r.after.crusher.live).toBe(true);
    expect(r.after.crusher.hp).toBe(r.before.crusher.hp-backlash);expect(r.after.victimDestroyed).toBe(true);expect(r.after.witnessHp).toBe(r.before.witness.hp);
    expect(r.deaths).toHaveLength(1);expect(r.deaths[0].actor).toBe("THORN");expect(r.deaths[0].source).toBe(r.before.crusher.id);expect(r.deaths[0].owner).toBe("Blue");expect(r.deaths[0].crush).toBe(true);
    expect(r.after.killed).toBe((r.before.killed??0)+1);
    if(ordinary)expect(r.damages.map(({actor,amount,source})=>({actor,amount,source}))).toEqual(backlash?[{actor:"RAMMER",amount:backlash,source:null}]:[]);
    else expect(r.damages.filter(x=>x.actor==="RAMMER"||x.actor==="WITNESS")).toEqual([]);
    console.log("ARES_CRUSH_RANK_LAYER "+JSON.stringify({options,r}));
},30000);
