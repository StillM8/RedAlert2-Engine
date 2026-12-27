import {test,expect} from "bun:test";
import {runSpawnSelection as run} from "../helpers/NpatchSpawnSelection";
for(const [edition,flag,allowed] of [["none",true,true],["extended-169",true,false],["none",false,false],["extended-169",false,false]] as const) {
    test("real carrier sortie and player selection: "+edition+" / Selectable="+flag,()=>{
        const r=run(edition,flag);
        expect(r.airborne).toBe(true);expect(r.parentId).toBe(r.carrierId);expect(r.independentLinked).toBe(false);expect(r.childFlag).toBe(flag);
        expect(r.pilotAccepted).toBe(true);expect(r.childAccepted).toBe(allowed);expect(r.clicked).toEqual(allowed?["TESTFLYER"]:["PILOT"]);
        expect(r.boxed).toEqual({accepted:allowed,names:allowed?["TESTFLYER"]:["PILOT"],overlayClosed:true});
        for(const selected of [r.toggled,r.typeFirst,r.typeAll,r.decoded])expect(selected).toEqual(allowed?["PILOT","TESTFLYER"]:["PILOT"]);
        expect(r.recalled).toEqual(allowed?["PILOT","TESTFLYER","VAN"]:["PILOT","VAN"]);
        expect(r.combat).toContain("PILOT");expect(r.combat.includes("TESTFLYER")).toBe(allowed);
        expect(r.childEvents>0).toBe(allowed);expect(r.pilotEvents).toBeGreaterThan(0);
        expect(r.killed).toBe(true);expect(r.shots).toEqual(["VAN","TESTFLYER"]);expect(r.killActor).toBe("TESTFLYER");
    });
}
