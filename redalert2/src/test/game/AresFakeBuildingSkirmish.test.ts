import {describe,test,expect} from "bun:test";
import {fakeCases,fakeBuildingSkirmish} from "../helpers/AresFakeBuildingSkirmish";
describe("documented Ares fake building identity and disclosure",()=>{
    for(const mode of fakeCases)test(mode,()=>{
        const r=fakeBuildingSkirmish(mode);console.log("actual Fake",mode,JSON.stringify(r));
        expect(r.discovered).toHaveLength(1);expect(r.infiltration).toHaveLength(1);
        expect(r.infiltration[0]).toBeGreaterThan(r.discovered[0].tick);
        for(const stage of [r.initial,r.afterDiscovery,r.afterSpy]){
            expect(stage.present&&stage.owned&&stage.spawned).toBe(true);
            expect(stage.disposed||stage.destroyed).toBe(false);
            expect(stage.hp).toBe(300);
            const {owner,ally,observer,enemy,ownerAgain}=stage.labels;
            expect(owner.name).toBe("Real facility");
            expect(ally.name).toBe("Real facility");
            expect(observer.name).toBe("Real facility");
            expect(owner.label).toBe(r.fake?"TXT_FAKE":null);
            expect(ally.label).toBe(r.fake?"TXT_FAKE":null);
            expect(observer.label).toBeNull();
            expect(ownerAgain).toEqual(owner);
            expect(enemy.name).toBe(stage.reveal?"Real facility":"Covered facility");
            expect(enemy.label).toBe(stage.reveal&&r.fake?"TXT_FAKE":null);
            expect(Object.values(stage.labels).every((entry:any)=>entry.presentationOnly)).toBe(true);
        }
        expect(r.initial.reveal).toBe(false);expect(r.afterDiscovery.reveal).toBe(false);
        expect(r.afterSpy.reveal).toBe(r.reveal);
        expect(r.alliance?.hostile.name).toBe("Covered facility");expect(r.alliance?.hostile.label).toBeNull();
        expect(r.alliance?.restored.name).toBe("Real facility");expect(r.alliance?.restored.label).toBe(r.fake?"TXT_FAKE":null);
    },30000);
});
