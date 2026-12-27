import {expect,test} from "bun:test";
import {attackCheckpoint} from "@/test/helpers/AuthoredAttackCheckpoint";
import {Replay} from "@/network/gamestate/Replay";
function walkState(g:ReturnType<typeof attackCheckpoint>) {
    const s=g.state(),pos=g.host.position,mt=g.host.moveTrait,wp=mt.currentWaypoint;
    const reserved=mt.reservedPathNodes.map((n:any)=>[n.tile.rx,n.tile.ry,!!n.onBridge,
        g.game.map.tileOccupation.isTileOccupiedBy(n.tile,g.host)]);
    return {s,position:pos.worldPosition.toArray(),cell:[g.host.tile.rx,g.host.tile.ry,pos.desiredSubCell],reserved,
        waypoint:wp?[wp.tile.rx,wp.tile.ry,!!wp.onBridge]:null};
}
for(const boundary of [1,9,33])test("walking attack resumes from actual range-seeking path at tick "+boundary,()=>{
    const g=attackCheckpoint(undefined,true);let h:ReturnType<typeof attackCheckpoint>|undefined;
    try{
        g.shoot();g.step(boundary);
        const atSave=walkState(g);expect(atSave.s.hp).toBe(200);expect(atSave.s.task.children[0].type).toBe("move-in-weapon-range");
        if(boundary===9){expect(atSave.reserved).toHaveLength(1);expect(atSave.waypoint).toEqual([15,22,false]);}
        const r=new Replay();r.unserialize(g.checkpoint());h=attackCheckpoint(r,true);h.step(r.finishedTick);
        expect(walkState(h)).toEqual(atSave);
        for(let i=boundary;i<150;i++){g.step();h.step();expect(walkState(h)).toEqual(walkState(g));}
        expect(g.host.tile.rx).toBeGreaterThan(14);expect(g.state().hp).toBeLessThan(180);
    }finally{g.dispose();h?.dispose();}
},40000);

test("unknown chase target and ambiguous waypoint/reservation or bridge data reject before displacing the live order",()=>{
    const g=attackCheckpoint(undefined,true);
    try {
        g.shoot();g.step(9);const trait=g.host.unitOrderTrait,initial=walkState(g),baseline=trait.captureState(),live=trait.getTasks()[0];
        const ctx={strict:true,game:g.game,resolveObjectById:(i:number)=>{try{return g.game.getObjectById(i);}catch{return undefined;}},
            resolveTile:(x:number,y:number)=>g.game.map.tiles.getByMapCoords(x,y),resolvePlayerByIndex:(i:number)=>g.game.playerList.getAll()[i]};
        for(const mutate of [(c:any)=>c.rangeTarget.object=65533,(c:any)=>c.rangeTarget={cell:[999,999]},(c:any)=>c.binding.waypointIndex=0,
            (c:any)=>c.binding.reservedIndices=[3],(c:any)=>c.binding.layers[0]={id:65432},(c:any)=>c.binding.hasPreviewPlan=true,
            (c:any)=>c.rangeTarget={cell:[10,10],object:1},(c:any)=>c.weapon.slot=0]) {
            const broken=structuredClone(baseline);mutate(broken.tasks[0].children[0]);
            expect(()=>trait.restoreState(broken,ctx)).toThrow();expect(trait.getTasks()[0]).toBe(live);expect(walkState(g)).toEqual(initial);
        }
    }finally{g.dispose();}
});
test("a target removed by the game during the resumed approach is not hit or replaced",()=>{
    const g=attackCheckpoint(undefined,true);let h:ReturnType<typeof attackCheckpoint>|undefined;
    try{
        g.shoot();g.step(9);const saved=new Replay();saved.unserialize(g.checkpoint());h=attackCheckpoint(saved,true);h.step(9);
        g.game.destroyObject(g.depot,undefined,true);h.game.destroyObject(h.depot,undefined,true);
        const unused=g.host.secondaryWeapon.captureState();
        for(let i=0;i<175;i++){g.step();h.step();
            expect(h.host.secondaryWeapon.captureState()).toEqual(unused);
            expect([h.host.position.worldPosition.toArray(),h.game.getHash()]).toEqual([g.host.position.worldPosition.toArray(),g.game.getHash()]);}
        expect(g.game.getWorld().hasObjectId(g.depot.id)).toBe(false);
        expect(h.game.getWorld().hasObjectId(h.depot.id)).toBe(false);
        expect(h.host.unitOrderTrait.getTasks().some((t:any)=>t.getDeterministicState().target?.object===g.depot.id)).toBe(false);
    }finally{g.dispose();h?.dispose();}
},30000);
