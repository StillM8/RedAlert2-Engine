import {describe,expect,test} from "bun:test";
import {runOrganicRepair,rebindOrganicRepair} from "../helpers/NpatchOrganicRepair";
type Result=ReturnType<typeof runOrganicRepair>;
function check(r:Result,restricted:boolean,ordinary:boolean,mode:number,aresMode=false){
    expect(r.initial.hp).toEqual({organic:50,forceOrganic:50,normal:50});
    expect(r.booked.hp).toEqual(r.initial.hp);
    expect(r.initial.credits-r.booked.credits).toBe(ordinary?160:260);
    expect(r.booked.hostValue).toBe(160);
    expect(r.produced.map(p=>({id:p.id,name:p.name,value:p.value}))).toEqual(ordinary?
        [{id:r.booked.host,name:"MENDER",value:160}]:
        [{id:r.booked.host,name:"FIELDVAN",value:160},{id:r.booked.passenger,name:"RIDER",value:100}]);
    expect(r.defaultMode.weapon).toBe(ordinary?"MEND":"STANDARD");expect(r.defaultMode.slot).toBe(0);
    expect(r.booked.weapon).toBe("MEND");expect(r.booked.gunner).toBe(!ordinary);
    expect(r.booked.aresIfv).toBe(aresMode);
    expect(r.booked.slot).toBe(ordinary?0:mode);expect(r.booked.mode).toBe(ordinary?null:mode);
    expect(r.booked.engineer).toBe(!ordinary);expect(r.booked.contained).toBe(!ordinary);
    expect(r.booked.passengerSpawned).toBe(ordinary?null:false);
    expect(r.booked.passengerValue).toBe(ordinary?null:100);
    if(!ordinary)expect(r.booked.turret).toBe(mode);
    for(const a of [r.organic,r.forced]){
        expect(a.organic).toBe(true);expect(a.selected).toBe(restricted?null:"MEND");
        expect(a.valid).toBe(!restricted);expect(a.repairCursor).toBe(!restricted);
        expect(a.creditsDelta).toBe(0);
        expect(a.shots.length).toBe(restricted?0:2);
        expect(a.shots.every(s=>s.name==="MEND")).toBe(true);
        expect(a.impacts).toEqual(a.shots.map(s=>({wh:"MENDWH",at:a.at,tick:s.tick})));
    }
    expect(r.organic.force).toBe(false);expect(r.forced.force).toBe(true);
    expect(r.organic.before).toEqual(r.initial.hp);
    const organic=restricted?50:100;
    expect(r.organic.after).toEqual({organic,forceOrganic:50,normal:50});
    expect(r.forced.before).toEqual(r.organic.after);expect(r.forced.after).toEqual({organic,forceOrganic:organic,normal:50});
    expect(r.normal.organic).toBe(false);expect(r.normal.selected).toBe("MEND");expect(r.normal.valid).toBe(true);expect(r.normal.repairCursor).toBe(true);
    expect(r.normal.before).toEqual(r.forced.after);expect(r.normal.after).toEqual({organic,forceOrganic:organic,normal:100});
    expect(r.normal.creditsDelta).toBe(0);
    expect(r.normal.shots.length).toBe(2);expect(r.normal.shots.every(s=>s.name==="MEND")).toBe(true);
    expect(r.normal.impacts).toEqual(r.normal.shots.map(s=>({wh:"MENDWH",at:r.normal.at,tick:s.tick})));
    if(ordinary||aresMode){expect(r.unloaded).toBeNull();expect(r.standardAttack).toBeNull();}
    else{
        expect(r.unloaded).toEqual({weapon:"STANDARD",mode:0,slot:0,turret:0,passengerSpawned:true,passenger:r.booked.passenger,passengers:[]});
        expect(r.standardAttack.selected).toBe("STANDARD");expect(r.standardAttack.before).toBe(100);
        expect(r.standardAttack.after).toBeLessThan(100);expect(r.standardAttack.shots.length).toBeGreaterThan(0);
        expect(r.standardAttack.shots.every((s:any)=>s.name==="STANDARD")).toBe(true);
    }
}
describe("NPatch #169 B37: selected repair IFV excludes organic direct vehicles",()=>{
    for(const edition of ["extended-169","none"] as const)for(const opts of [{ordinary:false,mode:1,aresMode:false},{ordinary:false,mode:2,aresMode:false},{ordinary:false,mode:2,aresMode:true},{ordinary:true,mode:1,aresMode:false}]){
        test(edition+" "+JSON.stringify(opts),()=>check(runOrganicRepair({edition,...opts}),edition==="extended-169"&&!opts.ordinary,opts.ordinary,opts.mode,opts.aresMode));
    }
    test("strict occupied IFV state rebind preserves custom repair slot and actual outcomes",()=>{
        const r=rebindOrganicRepair();check(r.first,true,false,2);
        expect(r.compared).toBeGreaterThan(300);expect(r.equal).toBe(true);
    },20000);
});
