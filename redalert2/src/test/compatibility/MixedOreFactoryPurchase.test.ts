import {test,expect} from "bun:test";
import {harvesterReservationSkirmish} from "../helpers/AresHarvesterReservation";
for(const phobos of [false,true])for(const allow of [false,true])test(`occupied-dock income buys real filtered factory product: phobos=${phobos}, allow=${allow}`,()=>{
    const r=harvesterReservationSkirmish("chrono-default",true,{phobos,allow}),price=phobos&&!allow?80:40;
    expect(r.start.credits).toBe(30);expect(r.maxCargo).toBe(2);
    expect(r.reserved.farReserved).toBe(true);expect(r.reserved.serviceDocked).toBe(true);expect(r.reserved.tick).toBe(58);
    expect(r.paid.tick).toBe(97);expect(r.paid.credits).toBe(80);
    expect(r.produced).toMatchObject({quote:price,committed:price,bankAtOrder:80,bankAfter:80-price,paid:price,owner:"Blue",hp:100});
    expect(r.produced!.birth).toBeGreaterThan(r.paid.tick);
},30000);
