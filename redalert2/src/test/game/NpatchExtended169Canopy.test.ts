import {captureExtensionState,restoreExtensionState} from "@/game/state/ExtensionStateSnapshot";
import {expect,test} from "bun:test";
import {startCanopy} from "@/test/helpers/NpatchCanopyScenario";
import {ZoneType} from "@/game/gameobject/unit/ZoneType";

function run(...params: Parameters<typeof startCanopy>){
    const g=startCanopy(...params);
    let first: ReturnType<typeof g.read>|undefined, mid: ReturnType<typeof g.read>|undefined, planes=new Set<number>();
    try {
        g.step(30); g.activate();
        for(let i=0;i<300;i++){
            g.step();const s=g.read();s.planes.forEach(p=>planes.add(p[0]));
            if(s.passengers.some(p=>p.fall)){
                if(!first)first=s;
                else if(!mid && s.passengers[0].alt>0 && s.passengers[0].alt<first.passengers[0].alt)mid=s;
            }
        }
        return {first,mid,last:g.read(),planes:planes.size};
    }finally{g.dispose();}
}
for(const route of ["ParaDrop","AmerParaDrop"]){
    test(`#169 ${route}: actual normal activation dispatches vehicle, descends then lands without infantry subcell placement`,()=>{
        const r=run("extended-169",route,"PACKER",2);
        expect(r.last.launches).toBe(1);expect(r.planes).toBe(1);expect(r.first?.passengers[0].zone).toBe(ZoneType.Air);
        expect(r.mid?.passengers[0].alt).toBeLessThan(r.first!.passengers[0].alt);
        expect(r.last.passengers).toHaveLength(2);
        expect(new Set(r.last.passengers.map(x=>x.tile.join(","))).size).toBe(2);
        for(const p of r.last.passengers) {expect(p.health).toBe(150);expect(p.fall).toBe(false);expect(p.alt).toBe(0);expect(p.zone).toBe(ZoneType.Ground);}
    });
}
test("#169 ordinary infantry still drop independently of vehicle art, wrong section never wins",()=>{
    const r=run("extended-169","AmerParaDrop","MECHANIC");
    expect(r.first?.passengers[0].fall).toBe(true);expect(r.last.passengers[0].health).toBe(50);
    expect(r.last.passengers[0].alt).toBe(0);expect(r.last.rules).toEqual(["FOOTCANOPY","FREIGHTCANOPY"]);
    const missing=run("extended-169","AmerParaDrop","PACKER",1,"","");
    expect(missing.last.passengers).toHaveLength(1);expect(missing.last.rules).toEqual(["PARACH",null]);
});
test("no profile retains ordinary infantry-only registry and existing section resolution",()=>{
    const r=run("none");expect(r.last.launches).toBe(1);expect(r.planes).toBe(0);expect(r.last.passengers).toHaveLength(0);
    expect(r.last.rules).toEqual(["WRONGPARA",null]);
    expect(run("none","ParaDrop","MECHANIC").last.passengers[0].health).toBe(50);
});
test("unknown and registered non-passenger types do not create a plane or a fallback payload",()=>{
    for(const id of ["MISSING","AIRFIELD","PARACARRIER"]){const r=run("extended-169","ParaDrop",id);expect(r.last.launches).toBe(1);expect(r.planes).toBe(0);}
});

test("strict restore into a fresh same-order game rebinds airborne plane and registered vehicle squad; next 90 gameplay ticks match",()=>{
    const a=startCanopy("extended-169","AmerParaDrop","PACKER",2),b=startCanopy("extended-169","AmerParaDrop","PACKER",2);
    try{
        for(const g of [a,b]){g.step(30);g.activate();g.step(36);}
        expect(a.read().planes).toHaveLength(1);expect(a.read().passengers).toHaveLength(0);
        const snap=JSON.parse(JSON.stringify(captureExtensionState(a.game)));
        expect(snap.superWeaponEffectsState?.effects?.some((e:any)=>e.squadInfantryType==="PACKER")).toBe(true);
        restoreExtensionState(b.game,snap,{strict:true,superWeaponWorld:b.game});
        expect(b.game.getHash()).toBe(a.game.getHash());
        for(let i=0;i<90;i++){a.step();b.step();expect(b.read()).toEqual(a.read());expect(b.game.getHash()).toBe(a.game.getHash());}
        expect(b.read().passengers).toHaveLength(2);
    }finally{a.dispose();b.dispose();}
});
