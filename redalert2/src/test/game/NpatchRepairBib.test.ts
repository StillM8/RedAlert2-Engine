import {describe,expect,test} from "bun:test";
import {runRepairBib,rebindRepairBib} from "../helpers/NpatchRepairBib";
type Result=ReturnType<typeof runRepairBib>;
function check(r:Result,ordinary:boolean,onBib:boolean,isolated:boolean){
    expect(r.legal).toBe(true);expect(r.repairCursor).toBe(true);
    expect(r.weapon).toBe("MEND");expect(r.contained).toBe(!ordinary);expect(r.factory).toBe(true);
    expect(new Set(Object.values(r.ids)).size).toBe(3);
    expect(r.produced).toEqual(ordinary?[["MENDER",160]]:[["FIELDVAN",160],["RIDER",100]]);
    expect(r.spent).toBe(ordinary?160:260);
    expect(r.before).toMatchObject({x:onBib?25:26,y:20,onFactory:onBib,onTarget:true,targetHP:50,buildingHP:150});
    expect(r.after.credits).toBe(r.before.credits);
    expect(r.shots.map(s=>s.name)).toEqual(["MEND","MEND"]);
    expect(r.impacts).toEqual(r.shots.map(s=>({wh:"MENDWH",at:[r.before.x,r.before.y],tick:s.tick})));
    expect(r.changes.map(s=>[s.targetHP,s.buildingHP,s.onFactory,s.onTarget])).toEqual([
        [75,isolated?150:175,onBib,true],[100,isolated?150:200,onBib,true]]);
    expect(r.after).toMatchObject({x:r.before.x,y:r.before.y,onFactory:onBib,onTarget:true,targetHP:100,buildingHP:isolated?150:200});
}
describe("NPatch #169 B35: direct repair of a parked vehicle must not heal its underlying factory",()=>{
    for(const edition of ["extended-169","none"] as const)
        for(const [ordinary,parkOnBib,force] of [[false,true,false],[false,true,true],[false,false,false],[true,true,false]]){
            test(JSON.stringify({edition,ordinary,parkOnBib,force}),()=>{
                check(runRepairBib({edition,ordinary,parkOnBib,force}),ordinary,parkOnBib,!parkOnBib||edition==="extended-169"&&!ordinary);
            });
        }
    test("an explicitly authored area repair keeps its overlapping structure healing",()=>{
        check(runRepairBib({area:true}),false,true,false);
    });
    test("strict parked-world rebind reproduces repair HP changes and every subsequent hash",()=>{
        const {equal,first}=rebindRepairBib();check(first,false,true,true);
        expect(first.hashes.length).toBe(90);expect(equal).toBe(true);
    });
});
