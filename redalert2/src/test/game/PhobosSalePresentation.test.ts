import {expect,test} from "bun:test";
import {phobosSaleCases,phobosSaleSkirmish} from "@/test/helpers/AresDockSaleSkirmish";
for(const mode of phobosSaleCases)test("Phobos sale "+mode,()=>{
    const result=phobosSaleSkirmish(mode),building=mode.endsWith("building");
    const sold=mode!=="blocked",present=sold&&!mode.startsWith("stock"),custom=!mode.startsWith("default");
    expect(result.sales!.map(s=>[s.owner,s.name])).toEqual(sold?[["Blue",building?"DEPOT":"MAINTVAN"]]:[]);
    expect(result.refund).toBe(sold?(building?375:120):0);
    expect(result.voices).toEqual(present?[
        {owner:"Blue",name:custom?"AuthoredSaleSound":"AuthoredDefaultSale",channel:"Effect"},
        {owner:"Blue",name:custom?"EVA_AuthoredSale":building?"EVA_StructureSold":"EVA_UnitSold",channel:"EVA"}
    ]:[]);
});

test("authored override changes presentation but not the paid sale's world state",()=>{
    for(const [a,b] of [["building","default-building"],["vehicle","default-vehicle"]] as const){
        const custom=phobosSaleSkirmish(a),fallback=phobosSaleSkirmish(b);
        expect(custom.hash).toBe(fallback.hash);
        expect(custom.tick).toBe(fallback.tick);
        expect(custom.sales).toEqual(fallback.sales);
        expect(custom.refund).toBe(fallback.refund);
    }
});
