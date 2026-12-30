import {expect,test} from "bun:test";
import {runOrdinaryCrushScenario,type CrushOptions} from "@/test/helpers/AresOrdinaryCrushScenario";
const cases:[CrushOptions,number,number,boolean][]=[
    [{mode:"base"},20,20,true],
    [{mode:"explicit-warhead"},20,10,true],
    [{mode:"spread-warhead"},20,10,true],
    [{mode:"zero-verses"},20,0,true],
    [{mode:"omitted"},0,0,true],
    [{mode:"zero"},0,0,true],
    [{mode:"malformed"},0,0,false],
    [{mode:"list"},20,0,false],
    [{mode:"lethal"},220,0,false],
    [{mode:"negative"},-20,0,false],
    ...(["npatch","phobos","mixed"] as const).map((profile):[CrushOptions,number,number,boolean]=>[{mode:"base",profile},20,0,false]),
];
for(const [options,parsed,backlash,qualified] of cases)test(`Ares ordinary crusher receiver ${options.mode}/${options.profile??"ordinary"}`,()=>{
    const r=runOrdinaryCrushScenario(options);
    expect(r.before.victim.parsed).toBe(parsed);expect(r.before.victim.rank).toBe(0);
    expect(r.crossed).toBe(true);expect(r.after.crusher.tile).toEqual([26,22]);expect(r.after.crusher.id).toBe(r.before.crusher.id);expect(r.after.crusher.live).toBe(true);
    expect(r.after.crusher.hp).toBe(r.before.crusher.hp-backlash);expect(r.after.victimDestroyed).toBe(true);expect(r.after.witnessLive).toBe(true);expect(r.after.witnessHp).toBe(r.before.witness.hp);
    expect(r.deaths).toHaveLength(1);expect(r.deaths[0].actor).toBe("THORN");expect(r.deaths[0].source).toBe(r.before.crusher.id);expect(r.deaths[0].owner).toBe("Blue");
    if(qualified){expect(r.deaths[0].crush).toBe(true);expect(r.damages.map(({actor,amount,source})=>({actor,amount,source}))).toEqual(backlash?[{actor:"RAMMER",amount:backlash,source:null}]:[]);}
    else expect(r.damages.filter(x=>x.actor==="RAMMER"||x.actor==="WITNESS")).toEqual([]);
    expect(r.after.killed).toBe((r.before.killed??0)+1);
    console.log("ARES_CRUSH_RECEIVER "+JSON.stringify({options,r}));
},30000);
