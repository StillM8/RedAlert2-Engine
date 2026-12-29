import {expect,test} from "bun:test";
import {runOrganicFactoryCost as run,type OrganicCostOptions} from "../helpers/NpatchOrganicFactoryCost";
for(const edition of ["extended-169","none"] as const){
    const cases:[OrganicCostOptions,number,number][]=[
        [{plants:1},120,120],[{plants:2},60,72],[{plants:0},240,200],
        [{plants:1,sellPlant:true},120,120],[{plants:1,multiplier:0.5},180,120],
    ];
    for(const [opts,steel,infantry] of cases){
        test(edition+" actual organic and steel purchase/sale: "+JSON.stringify(opts),()=>{
            const r=run({...opts,edition}),organ=edition==="extended-169"?240:steel;
            const prices=[organ,steel],refunds=prices.map(v=>v/2);
            expect(r.initialQuote).toEqual(prices);expect(r.initialTooltip).toEqual(["ORGAN\n$"+organ,"STEEL\n$"+steel]);expect(r.initialInfantry).toBe(infantry);
            expect(r.prices).toEqual([{name:"ORGAN",cost:organ},{name:"STEEL",cost:steel}]);
            expect(r.committedPrices).toEqual(r.prices);expect(r.restoredPrices).toEqual(r.prices);
            expect(r.laterQuote).toEqual(opts.sellPlant?[240,240]:prices);expect(r.laterTooltip).toEqual(opts.sellPlant?["ORGAN\n$240","STEEL\n$240"]:r.initialTooltip);
            expect(r.laterInfantry).toBe(opts.sellPlant?200:infantry);
            expect(r.plantRefund).toBe(opts.sellPlant?50:0);expect(r.paid).toBe(organ+steel);
            expect(r.purchaseValues).toEqual(prices);expect(r.refundable).toEqual(refunds);
            expect(r.produced.map(p=>p.value)).toEqual(prices);expect(new Set(r.produced.map(p=>p.id)).size).toBe(2);
            expect(r.sales.map(s=>s.refund)).toEqual(refunds);expect(r.sales.map(s=>s.id)).toEqual(r.produced.map(p=>p.id));
            expect(r.sales.every(s=>s.slotFree&&s.at.join()===s.dockPosition.join())).toBe(true);
            expect(r.queueEmpty).toBe(true);expect(r.depotRemains).toBe(true);
        });
    }
}
