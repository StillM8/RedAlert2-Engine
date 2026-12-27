import {test,expect} from "bun:test";
import {runBaseTypeSelect} from "../helpers/NpatchBaseTypeSelect";
const sorted=(a:number[])=>a.slice().sort((x,y)=>x-y);

for(const stock of [false,true])for(const hudRoute of [false,true]){
    test(`B45 genuine ordinary base-unit selection, stock=${stock} HUD=${hudRoute}`,()=>{
        const r=runBaseTypeSelect(stock,hudRoute),{ids}=r;
        expect(r.genuine).toMatchObject({mcvDeploy:"YARD",yardUndeploy:"MOBILE",yardFactory:true,mcvBase:true,otherDeploy:"OUTPOST",owned:true});
        expect(ids.mcv.length).toBe(4);expect(ids.yards.length).toBe(3);
        const visibleMcv=ids.mcv.filter(id=>r.genuine.visible.includes(id)),visibleYard=ids.yards.filter(id=>r.genuine.visible.includes(id));
        expect(visibleMcv.length).toBe(3);expect(visibleYard.length).toBe(2);
        expect(r.orders).toEqual([]);expect(r.queued).toBe(false);
        for(const scenario of [r.mcv,r.yard,r.mixed,r.ordinary,r.portable,r.factories,r.authored,r.bothSeeds]){
            expect(scenario.sameProjection).toBe(true);expect(scenario.restoredSelectionHash).toBe(true);
            expect(scenario.second.some(id=>ids.foreign.includes(id)||ids.others.includes(id))).toBe(false);
            expect(scenario.updates.length).toBe(2);
            expect(sorted(scenario.firstBadges)).toEqual(sorted(scenario.first));
            expect(sorted(scenario.secondBadges)).toEqual(sorted(scenario.second));
            expect(sorted(scenario.selectedEvents)).toEqual(sorted(scenario.second.filter(id=>!scenario.initial.includes(id))));
        }
        expect(r.ordinary.initial).toEqual(ids.ordinary.slice(0,1));
        expect(r.ordinary.first).toEqual(ids.ordinary.slice(0,2));expect(r.ordinary.second).toEqual(ids.ordinary);
        expect(r.portable.second).toEqual(ids.portable);
        expect(r.authored.second).toEqual(ids.authored);
        expect(r.factories.second).toEqual(stock?ids.factories.slice(0,1):ids.factories);
        expect(r.mcv.initial).toEqual([ids.mcv[0]]);expect(r.yard.initial).toEqual([ids.yards[0]]);
        expect(r.mixed.initial).toEqual([ids.mcv[0],ids.ordinary[0]]);
        expect(r.bothSeeds.initial).toEqual([ids.mcv[0],ids.mcv[2]]);
        // Exact same-ID additions are excluded under #169; existing selected
        // identities remain selected, and ordinary matching units still grow.
        const actual=[r.mcv.first,r.mcv.second,r.yard.first,r.yard.second,r.mixed.first,r.mixed.second,r.bothSeeds.second].map(sorted);
        const expected=[stock?visibleMcv:r.mcv.initial,stock?ids.mcv:r.mcv.initial,stock?visibleYard:r.yard.initial,
            stock?ids.yards:r.yard.initial,[...(stock?visibleMcv:r.mcv.initial),...ids.ordinary.slice(0,2)],
            [...(stock?ids.mcv:r.mcv.initial),...ids.ordinary],stock?ids.mcv:r.bothSeeds.initial].map(sorted);
        expect(actual).toEqual(expected);
        if(!stock)for(const s of [r.mcv,r.yard,r.bothSeeds]){
            expect(s.uiChanges).toEqual([]);expect(s.sameHash).toBe(true);
        }
    });
}
