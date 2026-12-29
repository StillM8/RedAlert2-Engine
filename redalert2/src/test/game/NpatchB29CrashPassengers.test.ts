import {expect,test} from "bun:test";
import {ZoneType} from "@/game/gameobject/unit/ZoneType";
import {runB29CrashPassengers} from "@/test/helpers/NpatchB29CrashPassengers";
for(const edition of ["extended-169","none"] as const)
for(const kind of ["grounded","fall","grounded-noexplode","fall-noexplode","grounded-explodes","fall-explodes","grounded-uncrashable","immediate","chance100","chance100-explodes","chance0","grounded-chance100","grounded-chance0","ordinary-ground","other-jumpjet"] as const){
    test(`B29 actual carrier and boarded passenger survival ${edition}/${kind}`,()=>{
        const r=runB29CrashPassengers(edition,kind),id=r.initial.carrier.id,ids=r.initial.riders.map(u=>u.id);
        console.log(JSON.stringify(r));
        expect(r.initial.riders.map(u=>u.hp)).toEqual([100,75]);
        expect(r.boarded.carrier.cargo).toEqual(ids);
        expect(r.boarded.riders.every(u=>u.limbo&&!u.spawned&&!u.dead&&!u.registered)).toBe(true);
        const air=!kind.startsWith("grounded")&&kind!=="ordinary-ground";
        expect(r.preHit.carrier.zone).toBe(air?ZoneType.Air:ZoneType.Ground);
        if(air)expect(r.preHit.carrier.elevation).toBeGreaterThanOrEqual(400);else expect(r.preHit.carrier.elevation).toBe(0);
        const death=r.events.filter(e=>e.kind==="destroy"&&e.id===id);
        expect(death).toHaveLength(1);expect(death[0].attributed).toBe(true);
        const effects=r.events.filter(e=>e.kind==="carrier-effect"),crashes=r.events.filter(e=>e.kind==="crash");
        expect(effects).toHaveLength(air&&kind!=="immediate"?1:0);
        expect(crashes).toHaveLength(air&&kind!=="immediate"?1:0);
        if(effects.length)expect(effects[0].tick).toBe(death[0].tick);
        if(kind==="immediate")expect(death[0].elevation).toBeGreaterThan(0);else expect(death[0].elevation).toBe(0);
        expect(r.atDeath.carrier.dead).toBe(true);expect(r.settled.carrier.registered).toBe(false);expect(r.atDeath.carrier.cargo).toEqual([]);
        const selectedGround=edition==="extended-169"&&["grounded","fall","grounded-noexplode","fall-noexplode","grounded-uncrashable"].includes(kind);
        const survive=kind==="ordinary-ground"||kind.includes("chance100")||selectedGround;
        expect(r.settled.riders.map(u=>u.id)).toEqual(ids);
        expect(r.preHit.score).toEqual({vehicleKills:0,infantryKills:0,vehicleLosses:0,infantryLosses:0,points:0});
        expect(r.settled.score).toEqual({vehicleKills:1,infantryKills:survive?0:2,vehicleLosses:1,infantryLosses:survive?0:2,points:survive?10:16});
        expect(r.finalScore).toEqual(r.settled.score);
        if(survive){
            expect(r.settled.riders.map(u=>u.hp)).toEqual([100,75]);
            expect(r.settled.riders.every(u=>!u.limbo&&u.spawned&&!u.dead&&u.registered&&u.owned&&u.zone===ZoneType.Ground&&u.owner==="Blue")).toBe(true);
            const leaves=r.events.filter(e=>e.kind==="leave");expect(leaves).toHaveLength(1);
            if(kind.includes("chance100")&&air){expect(leaves[0].tick).toBeLessThan(death[0].tick);expect(leaves[0].carrier.elevation).toBeGreaterThan(0);}
            else {expect(leaves[0].tick).toBe(death[0].tick);expect(leaves[0].carrier.zone).toBe(ZoneType.Ground);}
            expect(r.moveChecks.map(u=>[u.id,u.hp,u.at])).toEqual([[ids[0],100,[20,21]],[ids[1],75,[20,24]]]);
            expect(r.events.filter(e=>e.kind==="destroy"&&ids.includes(e.id))).toHaveLength(0);
        }else{
            expect(r.settled.riders.every(u=>u.dead&&!u.spawned&&!u.registered&&!u.owned)).toBe(true);
            expect(r.moveChecks).toEqual([]);expect(r.events.filter(e=>e.kind==="leave")).toHaveLength(0);
            expect(r.events.filter(e=>e.kind==="destroy"&&ids.includes(e.id)&&e.attributed)).toHaveLength(2);
        }
    });
}
