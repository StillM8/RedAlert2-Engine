import {expect,test} from "bun:test";
import {buildTimeSkirmish as run} from "../helpers/AresBuildTimeSkirmish";
const common="BuildTime.Speed=1\nBuildTime.Cost=1000";
const timing = (tags:string,factories=1,power=100,drain=0)=>{
    const result=run(tags,factories,power,drain);
    expect(result.produced).toBe(1);expect(result.charged).toBe(200);expect(result.queueEmpty).toBe(true);
    return result;
};
test("authored speed and a second factory compose without changing paid cost",()=>{
    const one=timing(common+"\nBuildTime.MultipleFactory=0.5");
    const two=timing(common+"\nBuildTime.MultipleFactory=0.5",2);
    expect(two.atFinish).toBeLessThan(one.atFinish*0.6);
});
test("authored speed and low power compose rather than overriding each other",()=>{
    const normal=timing(common+"\nBuildTime.LowPowerPenalty=1");
    const low=timing(common+"\nBuildTime.LowPowerPenalty=1",1,50,100);
    expect(low.startPower).toEqual([50,100]); expect(low.atFinish).toBeGreaterThan(normal.atFinish*1.8);
});
test("per-type zero penalty removes the loss; severe penalty reaches the floor",()=>{
    const normal=timing("BuildTime.Cost=1000");
    const noPenalty=timing("BuildTime.Cost=1000\nBuildTime.LowPowerPenalty=0\nBuildTime.MaxLowPower=1",1,50,100);
    const severe=timing("BuildTime.Cost=1000\nBuildTime.LowPowerPenalty=3\nBuildTime.MinLowPower=0.5",1,50,100);
    expect(noPenalty.atFinish).toBe(normal.atFinish);
    expect(severe.atFinish).toBeGreaterThan(normal.atFinish*1.8);
});
test("low-power maximum only applies when consumption exceeds supply",()=>{
    const tags=common+"\nBuildTime.LowPowerPenalty=0\nBuildTime.MaxLowPower=0.5";
    const ok=timing(tags,1,120,100), low=timing(tags,1,99,100);
    expect(low.atFinish).toBeGreaterThan(ok.atFinish*1.8);
});
test("speed, virtual cost, low power and a second factory compose on the established tick grid",()=>{
    const tags="BuildTime.Speed=0.5\nBuildTime.Cost=1000\nBuildTime.LowPowerPenalty=1\nBuildTime.MultipleFactory=0.5";
    const full=timing(tags), two=timing(tags,2), low=timing(tags,1,50,100), combined=timing(tags,2,50,100);
    expect([full.atFinish,two.atFinish,low.atFinish,combined.atFinish]).toEqual([432,216,864,432]);
});
test("selling the power-consuming building mid-order speeds only the remaining progress, retaining the actual purchase charge",()=>{
    const tags="BuildTime.Speed=0.5\nBuildTime.Cost=1000\nBuildTime.LowPowerPenalty=1\nBuildTime.MultipleFactory=0.5";
    const restored=run(tags,1,50,100,true);
    expect(restored).toEqual({startPower:[50,100],endPower:[50,0],ticks:453,atFinish:452,
        produced:1,charged:200,costAt30:6,costAt90:32,powerRestoredAt:41,queueEmpty:true});
});
test("non-positive MultipleFactory retains single-factory speed instead of reducing time to the minimum",()=>{
    const tags="BuildTime.Speed=0.5\nBuildTime.Cost=1000\nBuildTime.MultipleFactory=0";
    expect(timing(tags,2).atFinish).toBe(432);
});
