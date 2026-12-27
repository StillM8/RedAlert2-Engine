import {expect,test} from "bun:test";
import {attackCheckpoint} from "@/test/helpers/AuthoredAttackCheckpoint";
import {Replay} from "@/network/gamestate/Replay";
import {AttackMoveTask} from "@/game/gameobject/task/move/AttackMoveTask";
function state(g:ReturnType<typeof attackCheckpoint>){
    const a=g.host,p=a.position,t=a.unitOrderTrait.getTasks()[0],child=t?.children[0];
    return {tick:g.game.currentTick,p:p.worldPosition.toArray(),cell:[a.tile.rx,a.tile.ry,p.desiredSubCell],host:a.id,target:g.depot.id,
        hp:g.depot.healthTrait.getHitPoints(),present:g.game.getWorld().hasObjectId(g.depot.id),task:t?.getDeterministicState()??null,
        correct:t? t instanceof AttackMoveTask:null,childTarget:child?.target?.obj?.id??null,
        bound:child?child.getWeapon()===a.secondaryWeapon:null,weapon:a.secondaryWeapon.captureState(),hash:g.game.getHash()};
}
for(const start of [9,136,154])test("ground attack-move checkpoint at "+start+" acquires, fights, and completes its original route",()=>{
    const g=attackCheckpoint(undefined,"patrol");let h:ReturnType<typeof attackCheckpoint>|undefined;
    try{
        g.patrol();g.step(start);const initial=state(g);expect(initial.correct).toBe(true);
        expect(initial.task.type).toBe("attack-move");expect(initial.task.targetTile).toEqual({rx:28,ry:23});
        if(start===9){expect(initial.hp).toBe(33);expect(initial.childTarget).toBeNull();}
        if(start===136){expect(initial.hp).toBe(22);expect(initial.bound).toBe(true);expect(initial.childTarget).toBe(initial.target);}
        if(start===154){expect(initial.present).toBe(false);expect(initial.childTarget).toBeNull();}
        const r=new Replay();r.unserialize(g.checkpoint());h=attackCheckpoint(r,"patrol");h.step(start);expect(state(h)).toEqual(initial);
        for(let n=start;n<288;n++){g.step();h.step();expect(state(h)).toEqual(state(g));
            if(g.game.currentTick===134)expect(state(h).childTarget).toBe(initial.target);
            if(g.game.currentTick===144)expect(state(h).hp).toBe(0);}
        expect(state(h).cell.slice(0,2)).toEqual([28,23]);expect(state(h).task).toBeNull();
    }finally{g.dispose();h?.dispose();}
},30000);
test("malformed attack-move actor, goal, latches, children, and old plain-move tag do not replace a live route",()=>{
    const g=attackCheckpoint(undefined,"patrol");
    try{g.patrol();g.step(9);const trait=g.host.unitOrderTrait,original=trait.getTasks()[0],before=state(g),saved=trait.captureState();
        const ctx={strict:true,game:g.game,resolveObjectById:(i:number)=>{try{return g.game.getObjectById(i);}catch{return undefined;}},
            resolveTile:(x:number,y:number)=>g.game.map.tiles.getByMapCoords(x,y)};
        for(const change of [(t:any)=>t.type="move",(t:any)=>t.actor=g.depot.id,(t:any)=>t.attackPerformed=1,
            (t:any)=>t.isAttackMove=false,(t:any)=>t.targetTile={rx:-999,ry:-999},(t:any)=>t.children=[{type:"bad"}]]) {
            const bad=structuredClone(saved);change(bad.tasks[0]);
            expect(()=>trait.restoreState(bad,ctx)).toThrow();expect(trait.getTasks()[0]).toBe(original);expect(state(g)).toEqual(before);}
    }finally{g.dispose();}
});
