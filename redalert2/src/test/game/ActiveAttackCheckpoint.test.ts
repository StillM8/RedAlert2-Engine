import {expect,test} from "bun:test";
import {attackCheckpoint} from "@/test/helpers/AuthoredAttackCheckpoint";
import {OrderType} from "@/game/order/OrderType";
import {Replay} from "@/network/gamestate/Replay";

function load(bytes:string) {const r=new Replay();r.unserialize(bytes);return r;}
test("an authored secondary-weapon order survives a cold save between burst rounds without reissuing the order",()=>{
    const g=attackCheckpoint();let h:ReturnType<typeof attackCheckpoint>|undefined;
    try{
        g.shoot();g.step();const atSave=g.state();expect(atSave.hp).toBe(189);expect(atSave.equipped).toBe(true);
        expect(atSave.task).toMatchObject({type:"attack",weapon:{name:"Beacon",slot:1,owner:g.host.id},target:{object:g.depot.id}});
        expect(atSave.weapon.burstsLeft).toBeGreaterThan(0);
        const saved=load(g.checkpoint());h=attackCheckpoint(saved);h.step(saved.finishedTick);
        expect(h.state()).toEqual(atSave);
        const damageTicks:number[]=[];
        for(let i=0;i<95;i++){const old=g.state().hp;g.step();h.step();const next=g.state();if(old!==next.hp)damageTicks.push(next.tick);expect(h.state()).toEqual(next);}
        expect(damageTicks.length).toBeGreaterThan(4);
    }finally{g.dispose();h?.dispose();}
},30000);

test("unresolved references, swapped equipment, invalid latches and unknown child task all reject before replacing the original order queue",()=>{
    const g=attackCheckpoint();
    try{
        g.shoot();g.step();const trait=g.host.unitOrderTrait,baseline=trait.captureState(),original=trait.getTasks()[0];
        const ctx={strict:true,game:g.game,resolveObjectById:(id:number)=>{try{return g.game.getObjectById(id);}catch{return undefined;}},
            resolvePlayerByIndex:(i:number)=>g.game.playerList.getAll()[i],resolveTile:(x:number,y:number)=>g.game.map.tiles.getByMapCoords(x,y)};
        for(const change of [
            (a:any)=>a.weapon.name="Blank", (a:any)=>a.weapon.slot=0, (a:any)=>a.weapon.owner=g.depot.id,
            (a:any)=>a.target.object=98765,(a:any)=>a.pending={...a.target,cell:[999,999]},
            (a:any)=>a.status=7,(a:any)=>a.blocking=42,(a:any)=>a.initialOwner=999,(a:any)=>a.rangeCooldown=-2,(a:any)=>a.lastRangeTarget=[0,NaN,1],
            (a:any)=>a.children.push({type:"unclassified-task",status:1,children:[]}),
            (a:any)=>a.children.push({type:"unclassified-move-in-weapon-range",status:1,children:[]}),
        ]) {
            const corrupted=structuredClone(baseline);change(corrupted.tasks[0]);
            expect(()=>trait.restoreState(corrupted,ctx)).toThrow();expect(trait.getTasks()[0]).toBe(original);
            expect(trait.captureState()).toEqual(baseline);
        }
    }finally{g.dispose();}
});
test("an explicit ground target stays a ground target, not an absent object, through strict restore",()=>{
    const g=attackCheckpoint();let h:ReturnType<typeof attackCheckpoint>|undefined;
    try{
        g.actions.orderUnits([g.host.id],OrderType.ForceAttack,g.depot.tile.rx,g.depot.tile.ry,false);g.step();
        const current=g.host.attackTrait.currentTarget;
        expect(current.obj).toBeUndefined();expect(current.hasExplicitBridgeMode()).toBe(true);
        const saved=load(g.checkpoint());h=attackCheckpoint(saved);h.step(saved.finishedTick);
        expect(h.host.attackTrait.currentTarget?.tile?.rx).toBe(g.depot.tile.rx);
        expect(h.host.attackTrait.currentTarget?.getBridgeMode()).toBe(current.getBridgeMode());
        expect(h.state()).toEqual(g.state());g.step(6);h.step(6);expect(h.state()).toEqual(g.state());
    } finally{g.dispose();h?.dispose();}
});
test("a pending retarget and an opportunity-fire task are bound to the new world, not the old weapon instance",()=>{
    const g=attackCheckpoint();let h:ReturnType<typeof attackCheckpoint>|undefined;
    try{
        g.shoot();g.step();
        const live=g.host.unitOrderTrait.getTasks()[0];
        const alternate=g.game.createTarget(undefined,g.game.map.tiles.getByMapCoords(22,23));
        live.requestTargetUpdate(alternate);
        // Direct trait-edge coverage: its opportunistic task is not stored in the normal order queue.
        g.host.attackTrait.opportunityFireTask=live.duplicate();
        const saved=load(g.checkpoint());h=attackCheckpoint(saved);h.step(saved.finishedTick);
        expect(h.state()).toEqual(g.state());expect(h.host.attackTrait.opportunityFireTask.getWeapon()).toBe(h.host.secondaryWeapon);
        expect(h.host.attackTrait.opportunityFireTask.getWeapon()).not.toBe(g.host.secondaryWeapon);
        expect(h.host.unitOrderTrait.getTasks()[0].getDeterministicState().pending.cell).toEqual([22,23]);
    }finally{g.dispose();h?.dispose();}
});
