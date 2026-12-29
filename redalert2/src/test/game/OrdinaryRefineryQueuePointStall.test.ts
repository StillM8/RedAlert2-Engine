import {test,expect} from "bun:test";
import {HarvesterStatus} from "@/game/gameobject/trait/HarvesterTrait";
import {harvesterReservationSkirmish} from "../helpers/AresHarvesterReservation";

test("actual ordinary refinery free-dock queue-point recovers at two-cell threshold",()=>{
    const r=harvesterReservationSkirmish("ground-default",false,undefined,{distance:2});
    console.log("REFINERY_QUEUE_POINT_RECOVERY",JSON.stringify({probe:r.queueProbe,loaded:r.loaded,reserved:r.reserved,unload:r.unload,paid:r.paid}));
    expect(r.general[0]).toBe(2);expect(r.override).toBeNull();expect(r.teleporter).toBe(false);
    const q=r.queueProbe;
    if(!q||!q.geometry||!q.firstQueue||!q.firstDeparture||!r.loaded||!r.reserved||!r.unload||!r.paid)throw Error("Missing real queue departure, reservation, unload or payment witness");
    const g=q.geometry,arrival=q.firstQueue,departure=q.firstDeparture;
    expect(g.offset).toEqual([-1,1]);expect(g.queue).toEqual([24,29]);expect(g.dock).toEqual([28,29]);expect(g.queueDistance).toBe(4);
    expect(g.sameIsland&&g.inBounds&&g.passable&&g.flat&&g.ownRefinery&&g.dockDistinct&&g.dockAvailable).toBe(true);
    expect(r.maxCargo).toBe(2);expect(r.loaded.stored).toBe(2);
    expect(arrival.tick).toBe(198);expect(arrival.tick).toBeGreaterThanOrEqual(r.loaded.tick);
    expect(arrival.position).toEqual(g.queue);expect(arrival.atQueue&&arrival.freeDock&&arrival.returning&&arrival.automatic&&arrival.host).toBe(true);
    expect(arrival.state).toBe(HarvesterStatus.MovingToRefinery);expect(arrival.stored).toBe(2);expect(arrival.credits).toBe(r.start.credits);
    expect(arrival.reserved||arrival.docked||arrival.occupancy).toBe(false);
    expect(departure.tick).toBeGreaterThan(arrival.tick);expect(departure.position).not.toEqual(g.queue);
    expect(departure.returning&&departure.automatic&&departure.host).toBe(true);expect(departure.stored).toBe(2);expect(departure.credits).toBe(r.start.credits);
    expect(r.reserved.tick).toBeGreaterThanOrEqual(departure.tick);expect(r.reserved.reserved).toBe(true);expect(r.reserved.stored).toBe(2);
    expect(r.reserved.credits).toBe(r.start.credits);expect(r.distance).not.toBeNull();expect(r.distance!).toBeLessThanOrEqual(2);
    expect(r.unload.tick).toBeGreaterThanOrEqual(r.reserved.tick);expect(r.unload.position).toEqual(g.dock);
    expect(r.unload.state).toBe(HarvesterStatus.Unloading);expect(r.unload.docked&&r.unload.occupancy).toBe(true);expect(r.unload.credits).toBe(r.start.credits);
    expect(r.paid.tick).toBeGreaterThan(r.unload.tick);expect(r.paid.stored).toBe(0);expect(r.paid.credits-r.start.credits).toBe(50);
    expect(r.paid.reserved||r.paid.docked||r.paid.occupancy).toBe(false);
    expect(q.postPay).toHaveLength(20);for(let i=0;i<q.postPay.length;i++){expect(q.postPay[i].tick).toBe(r.paid.tick+i+1);expect(q.postPay[i].credits).toBe(r.paid.credits);}
},30000);

test("same authored queue point with generous distance retains ordinary early reservation and payment",()=>{
    const r=harvesterReservationSkirmish("ground-default",false,undefined,{distance:20});
    const q=r.queueProbe;if(!q||!q.geometry||!r.reserved||!r.unload||!r.paid)throw Error("Missing matched high-distance control witness");
    expect(r.general[0]).toBe(20);expect(r.override).toBeNull();expect(r.maxCargo).toBe(2);
    expect(q.geometry.queueDistance).toBe(4);expect(q.firstQueue).toBeUndefined();expect(q.firstDeparture).toBeUndefined();
    expect(r.reserved.tick).toBe(58);expect(r.reserved.position).toEqual([31,25]);expect(r.distance).toBe(5);
    expect(r.unload.docked&&r.unload.occupancy).toBe(true);expect(r.unload.credits).toBe(r.start.credits);
    expect(r.paid.tick).toBe(232);expect(r.paid.credits-r.start.credits).toBe(50);expect(r.paid.stored).toBe(0);
    expect(r.paid.reserved||r.paid.docked||r.paid.occupancy).toBe(false);
    expect(q.postPay).toHaveLength(20);for(const row of q.postPay)expect(row.credits).toBe(r.paid.credits);
},30000);


test("actual occupied staging cells retain free-dock queue hold without premature reservation",()=>{
    const r=harvesterReservationSkirmish("ground-default",false,undefined,{distance:2,blockStaging:true});
    const q=r.queueProbe;
    console.log("REFINERY_QUEUE_POINT_BLOCKED",JSON.stringify({probe:q,loaded:r.loaded,reserved:r.reserved,paid:r.paid}));
    if(!q||!q.geometry||!q.firstQueue||!q.initialBlockers)throw Error("No natural queue arrival and complete authored blocker geometry");
    const g=q.geometry,blockers=q.initialBlockers,ids=blockers.map(b=>b.id);
    expect(g.queue).toEqual([24,29]);expect(g.dock).toEqual([28,29]);expect(g.queueDistance).toBe(4);
    expect(g.sameIsland&&g.inBounds&&g.passable&&g.flat&&g.ownRefinery&&g.dockDistinct&&g.dockAvailable).toBe(true);
    expect(blockers.map(b=>b.position)).toEqual([[28,31],[29,30],[29,29],[29,28],[28,27]]);
    expect(ids.every(id=>typeof id==="number"&&Number.isInteger(id))).toBe(true);expect(new Set(ids).size).toBe(5);
    expect(q.firstQueue.atQueue&&q.firstQueue.returning&&q.firstQueue.automatic&&q.firstQueue.host&&q.firstQueue.freeDock).toBe(true);
    expect(q.firstQueue.stageBlockerIds).toEqual(ids);expect(q.firstQueue.stored).toBe(2);
    expect(r.general[0]).toBe(2);expect(r.maxCargo).toBe(2);expect(r.loaded?.stored).toBe(2);
    expect(q.firstDeparture).toBeUndefined();expect(r.reserved).toBeNull();expect(r.unload).toBeNull();expect(r.paid).toBeNull();
    expect(q.tail).toHaveLength(120);expect(q.tail[q.tail.length-1].tick).toBe(602);
    for(let i=0;i<q.tail.length;i++){
        const row=q.tail[i];if(i)expect(row.tick).toBe(q.tail[i-1].tick+1);
        expect(row.position).toEqual(g.queue);expect(row.stageBlockerIds).toEqual(ids);
        expect(row.stored).toBe(2);expect(row.state).toBe(HarvesterStatus.MovingToRefinery);expect(row.credits).toBe(r.start.credits);
        expect(row.freeDock&&row.returning&&row.automatic&&row.host&&row.atQueue).toBe(true);
        expect(row.reserved||row.docked||row.occupancy).toBe(false);expect(row.children).toBe(0);
    }
},30000);
