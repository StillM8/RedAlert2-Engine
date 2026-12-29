import {test,expect} from "bun:test";
import {runMixedPaidOrganic} from "../helpers/MixedPaidOrganic";
import {BuildStatus} from "@/game/gameobject/Building";

for(const npatch of [false,true]) for(const phobos of [false,true])
    test(`same paid organic vehicle: NPatch=${npatch}, Phobos=${phobos}`,()=>{
        const r=runMixedPaidOrganic(npatch,phobos);
        expect(r.births).toBe(1);expect(r.paid).toBe(120);expect(r.credits).toBe(640);
        expect(r.facilityStatus).toBe(npatch?BuildStatus.Ready:BuildStatus.BuildUp);
        expect(r.ready).not.toBeNull();expect(r.birth>=r.ready!).toBe(npatch);
        expect(r.held>300).toBe(npatch);expect(r.activations).toHaveLength(1);
        expect(r.before).toMatchObject({present:true,destroyed:false,hp:100,active:false});
        if(phobos) {
            expect(r.effect).toMatchObject({present:true,destroyed:false,hp:100,active:true,source:"iron-curtain"});
            expect(r.deaths).toEqual([]);expect(r.after).toMatchObject({present:true,destroyed:false,hp:100,active:false});
        } else {
            expect(r.effect).toMatchObject({present:false,destroyed:true,active:false});
            expect(r.deaths.map(e=>e.house)).toEqual(["Blue"]);expect(r.after.present).toBe(false);
        }
    });
