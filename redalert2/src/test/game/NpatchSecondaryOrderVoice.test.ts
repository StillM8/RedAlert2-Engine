import {test,expect} from "bun:test";
import {exerciseOrderVoice as run, type VoiceCase} from "../helpers/NpatchSecondaryOrderVoice";
import { OrderType } from "@/game/order/OrderType";
const cases:[string,VoiceCase,string,string][]=[
    ["elite fallback",{},"OrderAlternate","SecondE"],
    ["explicit elite",{explicit:true},"OrderElite","SecondE"],
    ["veteran normal",{rank:1,explicit:true},"OrderAlternate","Second"],
    ["rookie normal",{rank:0,explicit:true},"OrderAlternate","Second"],
    ["group leader not first",{group:true},"OrderAlternate","SecondE"],
    ["primary",{primary:true,explicit:true},"OrderGeneric","FirstE"],
    ["stock",{stock:true,explicit:true},"OrderGeneric","SecondE"],
    ["no voice keys",{noSecondaryVoice:true},"OrderGeneric","SecondE"],
    ["elite only",{noSecondaryVoice:true,explicit:true},"OrderElite","SecondE"],
];
for(const [name,cfg,voice,gun] of cases)test("B40 real order: "+name,()=>{
    const r=run(cfg),rank=cfg.rank??2;
    expect(r.rank).toBe(rank);expect(r.ranks).toEqual([1,2].slice(0,rank));
    expect(r.warmup).toEqual(["First","First"].slice(0,rank));
    expect(r.accepted).toBe(true);expect(r.winningActor).toBe(true);expect(r.orders).toEqual([OrderType.Attack]);
    expect(r.shots).toEqual([gun]);expect(r.after).toBeLessThan(r.before);
    expect(r.sounds).toEqual([voice]);
});
test("B40 ignores move and leaves commands and 36 simulation ticks unchanged across symbol choices",()=>{
    const move=run({move:true});expect(move.orders).toEqual([OrderType.Move]);expect(move.sounds).toEqual(["OrderMove"]);expect(move.shots).toEqual([]);
    const a=run(),b=run({explicit:true});expect(a.hashes).toEqual(b.hashes);expect(a.shots).toEqual(b.shots);
});

test("B40 does not reinterpret force-attack acknowledgments",()=>{
    const r=run({force:true}); expect(r.orders).toEqual([OrderType.ForceAttack]);
    expect(r.sounds).toEqual(["OrderGeneric"]); expect(r.shots).toEqual(["SecondE"]);
});
