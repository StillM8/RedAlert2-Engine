import {test,expect} from "bun:test";
import {buildCountSkirmish as run} from "../helpers/AresBuildCountSkirmish";
import {AiDifficulty} from "@/game/gameopts/GameOpts";

function assertPlan(r:ReturnType<typeof run>, total:number, produced=total) {
    expect(r.botIsAi).toBe(true);
    expect(r.placements.length).toBe(total);
    expect(r.credits).toBe(2000-100*produced);
    expect(r.queue).toBe(0);
    expect(r.commands.filter(c=>c.includes("Add to queue HALL")).length).toBe(produced);
    expect(r.commands.filter(c=>c.includes("Place building HALL")).length).toBe(produced);
    expect(r.commands.some(c=>c.includes("Cancel HALL"))).toBe(false);
}
for(const [label,difficulty,n] of [["hard",AiDifficulty.Brutal,3],["middle",AiDifficulty.Normal,2],["easy",AiDifficulty.Easy,1]] as const){
    test("actual "+label+" bot builds and pays for its authored count",()=>assertPlan(run(difficulty),n));
}
for(const [seed,n] of [[6,1],[0,2],[1,3]] as const){
    test("a real AI base's inclusive optional count: seed "+seed,()=>{
        assertPlan(run(AiDifficulty.Brutal,seed,"1,1,1","2,2,2"),n);
    });
}
test("fresh start reproduces the full random-plan order and placement trace",()=>{
    const first=run(AiDifficulty.Brutal,0,"1,1,1","2,2,2");
    expect(run(AiDifficulty.Brutal,0,"1,1,1","2,2,2")).toEqual(first);
});
test("already-owned authored unit is counted before requesting more",()=>{
    assertPlan(run(AiDifficulty.Normal,71,"3,2,1","0,0,0",475,true),2,1);
});
test("armory uses the same house plan",()=>{
    assertPlan(run(AiDifficulty.Normal,71,"3,2,1","0,0,0",475,false,true),2);
});
