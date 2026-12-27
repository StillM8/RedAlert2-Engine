import {expect,test} from "bun:test";
import {makeMcvInterlock} from "../helpers/NpatchMcvInterlock";
import {PointerType} from "@/engine/type/PointerType";
import {BuildStatus} from "@/game/gameobject/Building";

test("B06: selling yard cannot accept reselection repack, pays exactly one refund and crew",()=>{
 const s=makeMcvInterlock("extended-169");const credits=s.read().credits;
 s.sell();expect(s.read()).toMatchObject({building:true,status:BuildStatus.BuildDown,crew:3,vehicles:0,credits});
 expect(s.pointer()).toBe(PointerType.NoMove);s.move();expect(s.read().orders).toBe(0);
 s.sell();s.move(true);s.step(150);
 expect(s.read()).toMatchObject({building:false,crew:3,vehicles:0,credits:credits+300,sales:1,morphs:0});
});
test("B06: crew does not appear twice if a selling yard is destroyed before the refund",()=>{
 const s=makeMcvInterlock("extended-169");const credits=s.read().credits;
 s.sell();expect(s.read().crew).toBe(3);s.destroy();s.step(100);
 expect(s.read()).toMatchObject({building:false,crew:3,vehicles:0,credits,sales:0,morphs:0});
});
test("B06: a repacking yard destroyed before conversion adds no crew or sale",()=>{
 const s=makeMcvInterlock("extended-169");const credits=s.read().credits;
 s.move();expect(s.read()).toMatchObject({building:true,status:BuildStatus.BuildDown,crew:0,vehicles:0});
 s.destroy();s.step(100);expect(s.read()).toMatchObject({building:false,crew:0,vehicles:0,credits,sales:0,morphs:0});
});
test("controls: normal completed repack yields the mobile unit and no crew or refund",()=>{
 const s=makeMcvInterlock("extended-169");const credits=s.read().credits;
 s.move();s.step(150);expect(s.read()).toMatchObject({building:false,crew:0,vehicles:1,credits,sales:0,morphs:1});
});
test("controls: ordinary ready destruction still spawns crew",()=>{
 const s=makeMcvInterlock("extended-169");const credits=s.read().credits;
 s.destroy();s.step(100);expect(s.read()).toMatchObject({building:false,crew:3,vehicles:0,credits,sales:0,morphs:0});
});
test("controls: non-yard crewed undeployable structure sells instead of repacking",()=>{
 const s=makeMcvInterlock("extended-169",false);const credits=s.read().credits;
 s.sell();s.step(150);expect(s.read()).toMatchObject({building:false,crew:3,vehicles:0,credits:credits+300,sales:1,morphs:0});
});
test("controls: repacks-disabled yard will not pack",()=>{
 const s=makeMcvInterlock("extended-169",true,false);s.move();s.step(100);
 expect(s.read()).toMatchObject({building:true,status:BuildStatus.Ready,crew:0,vehicles:0,morphs:0});
});

test("control: repeated movement redirects a genuine active repack; selling during packing grants nothing",()=>{
 const s=makeMcvInterlock("extended-169");const credits=s.read().credits;
 s.move();s.sell();s.move(false,23,24);
 expect(s.hub.unitOrderTrait.captureState().tasks.find(t=>t.type==="move")).toMatchObject({targetTile:{rx:23,ry:24}});
 s.step(200);
 expect(s.read()).toMatchObject({building:false,crew:0,vehicles:1,credits,sales:0,morphs:1});

});
test("edition negative control: stock destroy-during-sell keeps prior survivor behavior",()=>{
 const s=makeMcvInterlock("none");s.sell();s.destroy();s.step(100);
 expect(s.read()).toMatchObject({building:false,crew:6,vehicles:0,sales:0,morphs:0});
});
test("both repeated-command matches retain the same outcome and per-tick hashes",()=>{
 const a=makeMcvInterlock("extended-169"),b=makeMcvInterlock("extended-169");
 for(const s of [a,b]){s.sell();s.move();s.move(true);s.sell();}
 expect(a.read()).toEqual(b.read());
 for(let i=0;i<100;i++){a.step();b.step();expect(a.game.getHash()).toBe(b.game.getHash());}
 expect(a.read()).toEqual(b.read());
});
