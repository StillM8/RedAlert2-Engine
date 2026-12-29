import { expect,test } from "bun:test";
import { runPrismPercentage,type PrismCase } from "@/test/helpers/NpatchPrismPercentage";

const scenarios:[PrismCase,number,number][]=[
    ["retained-base",1.5,100],["retained-mod",1.25,90],["late-override",0.75,70],
    ["map-override",2,120],["explicit-zero",0,40],["unset",1,80],["no-provider",1.5,40],["ares-override",1.5,40],["boundary",1.5,100],["out-of-range",1.5,40],
];
for(const edition of ["extended-169","none"] as const) for(const [kind,modifier,damage] of scenarios){
    test(`layered prism #169 B05 ${edition}: ${kind}`,()=>{
        const r=runPrismPercentage({edition,kind});
        expect([r.height,r.delay,r.duration]).toEqual([37,31,9]);
        expect(r.modifier).toBe(modifier);
        expect(r.baseDamage).toBe(40);
        expect([r.initial,r.pre.hp,r.pre.beams]).toEqual([1000,1000,0]);
        expect(r.first.tick).toBeGreaterThan(r.pre.tick);
        expect(r.first.hp).toBe(1000-(edition==="none"?40:damage));
        expect(r.settled).toBe(r.first.hp);
        expect(r.target).not.toBe(r.master);
        expect(r.edgeModifier).toBe(kind==="no-provider"?null:kind==="ares-override"?0.6:modifier);
        if(kind==="no-provider"||kind==="out-of-range"){
            if(kind==="no-provider") expect(r.provider).toBeNull(); else expect(r.provider).not.toBeNull();
            expect(r.beams).toEqual([]);
        }
        else{
            expect(r.provider).not.toBeNull();expect(r.provider).not.toBe(r.master);expect(r.provider).not.toBe(r.target);
            expect(r.beams.length).toBe(1);const b=r.beams[0];expect([b.source,b.target,b.rof]).toEqual([r.provider!,r.master,31]);
            expect(b.tick).toBeGreaterThanOrEqual(r.pre.tick);expect(b.tick).toBeLessThan(r.first.tick);
        }
    });
}
