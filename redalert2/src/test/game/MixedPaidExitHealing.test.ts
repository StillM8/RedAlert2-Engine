import {test,expect} from "bun:test";
import {mixedPaidExitHealing} from "../helpers/MixedPaidExitHealing";
for(const cap of ["60%","0.6","bad%"])test("the actual original $75 exiting infantry honors the written recovery cap: "+cap,()=>{
    const r=mixedPaidExitHealing(cap),ok=cap!=="bad%";
    expect(r).toMatchObject({birth:66,snapshot:74,pending:"paid-infantry-default-factory-exit",price:75,startingHP:200,clear:78,settled:84,draws:0,paired:406,equal:true,initial:true,world:true,ext:true});
    expect(r.changes).toEqual(ok?[[106,100],[181,108],[271,116],[361,121]]:[[106,100],[181,108],[271,116],[361,124],[451,132]]);
    expect(r.end).toEqual({id:r.id,hp:ok?121:132,credits:925,built:1,location:[24,23],empty:true,births:1});
},30000);
