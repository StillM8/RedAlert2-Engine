import { describe,expect,test } from "bun:test";
import { refineryArtSkirmish,refineryCases } from "@/test/helpers/AresRefineryArtSkirmish";

const expected={
    stock:{cell:null,tile:[28,29],facing:270},
    art:{cell:{x:3,y:0},tile:[28,28],facing:315},
    combined:{cell:{x:3,y:0},tile:[28,28],facing:315},
    conflict:{cell:{x:3,y:0},tile:[28,28],facing:0},
    "facing-only":{cell:null,tile:[28,29],facing:90},
    legacy:{cell:{x:3,y:2},tile:[28,30],facing:180},
    invalid:{cell:{x:3,y:1},tile:[28,29],facing:270},
    "off-map":{cell:{x:999,y:999},tile:[28,29],facing:180},
};
describe("Ares authored refinery art unloading",()=>{
    for(const mode of refineryCases){
        const r=refineryArtSkirmish(mode);
        test(`${mode}: normal gather order collects two real ore bails, not seeded cargo`,()=>{
            expect(r.start.stored).toBe(0);expect(r.raw).toEqual([31,25]);expect(r.maxCargo).toBe(2);expect(r.loaded.position).toEqual([31,25]);
            expect(r.loaded.credits).toBe(1000);expect(r.orderSent).toBe(true);
        });
        if(mode==="blocked")test("an authored impassable unload cell cannot pay ore or dock the harvester",()=>{
            expect(r.authoredCell).toEqual({x:0,y:0});expect(r.unload).toBeNull();expect(r.paid).toBeNull();
            expect(r.final.stored).toBe(2);expect(r.final.credits).toBe(1000);expect(r.final.docked).toBe(false);expect(r.final.reserved).toBe(false);
        });
        else test(`${mode}: unload at effective cell/facing with live berth occupied for every frame, then exactly $50`,()=>{
            const want=expected[mode];expect(r.authoredCell).toEqual(want.cell);expect(r.dockTile).toEqual([28,29]);
            expect(r.authoredTarget).toEqual(want.cell?want.tile:null);
            expect(r.facing).toBe(want.facing);expect(r.unload.position).toEqual(want.tile);expect(r.unload.facing).toBe(want.facing);
            expect(r.frames).toBe(31);expect(r.allDocked).toBe(true);expect(r.sameTile).toBe(true);expect(r.sameFacing).toBe(true);
            expect(r.paid.credits-r.start.credits).toBe(50);expect(r.paid.stored).toBe(0);expect(r.paid.docked).toBe(false);expect(r.paid.reserved).toBe(false);
            if(mode==="stock")expect(r.paid.tick).toBe(232);
            if(mode==="combined")expect(r.service).toEqual({position:[28,29],dock:[28,29],docked:true,occupied:true,harvester:false});
        });
    }
});
