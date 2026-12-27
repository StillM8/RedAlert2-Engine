import {expect,test} from "bun:test";
import {randomMission} from "@/test/helpers/PhobosRandomMission";
import {Replay} from "@/network/gamestate/Replay";

test("declared 502 consumes one seeded draw; 503 posts literal signed values; next scripted roll survives strict cold resume",()=>{
    const live=randomMission();
    try {
        live.step(4);live.select("primary");live.step(6);
        const replay=new Replay();replay.unserialize(live.checkpoint());
        const cold=randomMission(replay);
        try {
            cold.step(replay.finishedTick);
            for(const g of [live,cold]){
                const calls:number[][]=[], fn=g.game.generateRandomInt.bind(g.game);
                g.game.generateRandomInt=(a,b)=>{calls.push([a,b]);return fn(a,b);};
                g.select("alternate");g.step(4);
                const random=g.game.triggers.phobosVariables!.read(true,7)!;
                expect(random).toBeGreaterThanOrEqual(-19);expect(random).toBeLessThanOrEqual(-11);
                expect(calls.filter(([a,b])=>a===-19 && b===-11)).toEqual([[-19,-11]]);
                expect(calls).not.toContainEqual([1,100]); // undeclared slot can't perturb later RNG
                expect(g.messages()).toEqual([String(random),"-15"]);
            }
            expect(cold.read()).toEqual(live.read());expect(cold.messages()).toEqual(live.messages());
            expect(cold.game.triggers.getHash()).toBe(live.game.triggers.getHash());
            expect(cold.game.prng.captureState()).toEqual(live.game.prng.captureState());
        }finally{cold.dispose();}
    }finally{live.dispose();}
},25000);

test("both inclusive endpoints are accepted; malformed intervals and missing IDs leave the shared draw stream untouched",async()=>{
    const {PhobosIntegerExecutor}=await import("@/game/trigger/executor/PhobosIntegerExecutor");
    const {PhobosMissionVariables}=await import("@/extensions/phobos/MissionVariables");
    const {IniFile}=await import("@/data/IniFile");
    const variables=new PhobosMissionVariables([],new IniFile("[VariableNames]\n4=Roll,0"));
    const calls:number[][]=[],printed:number[]=[];
    const game={triggers:{phobosVariables:variables},generateRandomInt:(lo:number,hi:number)=>{
        calls.push([lo,hi]);return calls.length===1?lo:hi;},events:{dispatch:(e:any)=>printed.push(e.integerValue)}};
    const run=(type:number,params:unknown[])=>new PhobosIntegerExecutor({type,params},{}).execute(game as any);
    run(503,[0,4,0]);expect(printed).toEqual([0]);
    run(502,[0,4,-8,2,0]);expect(variables.read(false,4)).toBe(-8);
    run(502,[0,4,-8,2,0]);expect(variables.read(false,4)).toBe(2);
    for(const params of [[0,4,8,2,0],[0,4,"oops",2,0],[0,40,0,1,0],[0,4,0,1,1]])run(502,params);
    run(503,[0,4,1]);expect(printed).toEqual([0]);
    expect(calls).toEqual([[-8,2],[-8,2]]);expect(variables.read(false,4)).toBe(2);
});
