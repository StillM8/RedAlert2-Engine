import {describe,test,expect} from "bun:test";
import {HarvesterStatus} from "@/game/gameobject/trait/HarvesterTrait";
import {harvesterReservationSkirmish,reservationCases} from "../helpers/AresHarvesterReservation";

function assertPaid(r:ReturnType<typeof harvesterReservationSkirmish>){
    expect(r.maxCargo).toBe(2);
    expect(r.loaded.stored).toBe(2);
    expect(r.paid.credits-r.start.credits).toBe(50);
    expect(r.paid.stored).toBe(0);
    expect(r.paid.reserved||r.paid.farReserved||r.paid.docked||r.paid.farDocked).toBe(false);
    expect(r.unload.docked&&r.unload.occupancy||r.unload.farDocked&&r.unload.farOccupancy).toBe(true);
    expect(r.unload.credits).toBe(1000);
}
describe("Ares harvester type-dependent reservation threshold",()=>{
    for(const mode of reservationCases)test(mode,()=>{
        const r=harvesterReservationSkirmish(mode);
        console.log("HARVEST",mode,JSON.stringify({override:r.override,general:r.general,reserved:r.reserved,paid:r.paid,jump:r.jump,unload:r.unload}));
        assertPaid(r);
        const high=mode==="ground-high"||mode==="chrono-default"||mode==="chrono-high"||
            mode==="ground-inverse-default"||mode==="chrono-inverse-high";
        if(high){expect(r.reserved.tick).toBe(58);expect(r.reserved.position).toEqual([31,25]);expect(r.distance).toBe(5);}
        else expect(r.reserved.tick).toBeGreaterThan(58);
        if(mode.startsWith("ground")){
            expect(r.jump).toBeNull();
            expect(r.paid.tick).toBe(high?232:356);
        }else if(!mode.includes("inverse")){
            expect(r.jump.before.tick).toBe(58);expect(r.jump.after.tick).toBe(59);
            expect(r.jump.after.position).toEqual([28,29]);expect(r.paid.tick).toBe(97);
            expect(r.jump.before.reserved).toBe(high);
        }else{
            // The reserve override must not relax the independent, lower
            // Chrono teleport distance. No jump directly from the ore site.
            expect(r.jump?.before.tick??Infinity).toBeGreaterThan(58);
        }
    },30000);
    for(const mode of ["chrono-default","chrono-high","chrono-low"] as const)test(mode+" with the nearer dock actually occupied",()=>{
        const r=harvesterReservationSkirmish(mode,true);
        console.log("HARVEST-TWO",mode,JSON.stringify({reserved:r.reserved,paid:r.paid,jump:r.jump,unload:r.unload}));
        assertPaid(r);expect(r.loaded.serviceDocked).toBe(true);
        if(mode==="chrono-low"){
            expect(r.reserved.tick).toBe(204);expect(r.reserved.reserved).toBe(true);expect(r.reserved.farReserved).toBe(false);
            expect(r.paid.position).toEqual([28,29]);expect(r.paid.tick).toBe(244);
        }else{
            expect(r.reserved.tick).toBe(58);expect(r.reserved.farReserved).toBe(true);expect(r.reserved.reserved).toBe(false);
            expect(r.reserved.serviceDocked).toBe(true);expect(r.paid.serviceDocked).toBe(true);
            expect(r.unload.farDocked&&r.unload.farOccupancy).toBe(true);
            expect(r.paid.position).toEqual([42,31]);expect(r.paid.tick).toBe(97);
        }
    },30000);
});

for(const mode of ["valid","sole","alternate"] as const)test(`stock explicit harvester refinery target ${mode} actual sale fallback`,()=>{
    const r=harvesterReservationSkirmish("ground-default",false,undefined,undefined,mode);
    const witness=r.saleResult!;
    expect(r.teleporter).toBe(false);
    expect(witness.explicitIssued).toBe(true);
    expect(witness.explicitReservation).toMatchObject({stored:2,reserved:true,docked:false,host:witness.nearId,slot:0,credits:r.start.credits});
    if(mode==="valid"){
        expect(witness.saleIssued).toBe(false);
        expect(witness.sold).toBeNull();
        expect(r.paid).toMatchObject({stored:0,credits:r.start.credits+50});
        expect(r.unload.docked).toBe(true);
        return;
    }
    expect(witness.saleIssued).toBe(true);
    expect(witness.saleQuote).toBe(500);
    expect(witness.saleAdmission).toEqual({owned:true,spawned:true,ready:true,warped:false,unsellable:false,quote:500});
    expect(witness.saleEvents).toHaveLength(1);
    expect(witness.saleEvents[0]).toMatchObject({id:witness.nearId,credits:r.start.credits+500,spawned:false});
    expect(witness.sold).toMatchObject({stored:2,credits:r.start.credits+witness.saleQuote,oldLease:{version:1,docked:[null],reserved:[null]}});
    expect(witness.oldLease).toEqual({version:1,docked:[null],reserved:[null]});
    expect(witness.finalForceTarget).toBeNull();
    if(mode==="sole"){
        expect(r.paid).toBeNull();
        expect(witness.final).toMatchObject({stored:2,credits:r.start.credits+witness.saleQuote,reserved:false,docked:false,state:HarvesterStatus.LookingForRefinery});
        expect(witness.alternateReservation).toBeNull();
    }else{
        expect(witness.alternateReservation).toMatchObject({stored:2,host:witness.farId,slot:0,farReserved:true});
        expect(r.paid).toMatchObject({stored:0,credits:r.start.credits+witness.saleQuote+50});
        expect(r.unload.farDocked).toBe(true);
    }
},30000);
