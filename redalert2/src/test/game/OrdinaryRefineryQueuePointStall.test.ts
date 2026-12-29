import {test,expect} from "bun:test";
import {HarvesterStatus} from "@/game/gameobject/trait/HarvesterTrait";
import {harvesterReservationSkirmish} from "../helpers/AresHarvesterReservation";

test("actual ordinary refinery free-dock queue-point stall at two-cell threshold (historical baseline)",()=>{
    const r=harvesterReservationSkirmish("ground-default",false,undefined,{distance:2});
    console.log("REFINERY_QUEUE_POINT_BASELINE",JSON.stringify(r.queueProbe));
    expect(r.general[0]).toBe(2);
    expect(r.override).toBeNull();expect(r.teleporter).toBe(false);
    const q=r.queueProbe;expect(q).toBeDefined();
    if(!q||!q.geometry||!q.firstQueue)throw Error("No naturally witnessed queue geometry and free-dock arrival");
    const g=q.geometry;
    expect(g.offset).toEqual([-1,1]);expect(g.queueDistance).toBeGreaterThan(2);
    expect(g.sameIsland&&g.inBounds&&g.passable&&g.flat&&g.ownRefinery&&g.dockDistinct&&g.dockAvailable).toBe(true);
    expect(r.maxCargo).toBe(2);expect(r.loaded?.stored).toBe(2);
    expect(r.paid).toBeNull();expect(r.reserved).toBeNull();expect(r.unload).toBeNull();
    expect(q.tail).toHaveLength(120);
    for(let i=0;i<q.tail.length;i++){
        const row=q.tail[i];
        if(i)expect(row.tick).toBe(q.tail[i-1].tick+1);
        expect(row.position).toEqual(g.queue);expect(row.stored).toBe(2);
        expect(row.state).toBe(HarvesterStatus.MovingToRefinery);expect(row.credits).toBe(r.start.credits);
        expect(row.freeDock&&row.returning&&row.automatic&&row.host&&row.atQueue).toBe(true);
        expect(row.reserved||row.docked||row.occupancy).toBe(false);expect(row.children).toBe(0);
    }
},30000);
