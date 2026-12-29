import { expect, test } from "bun:test";
import { postShotSkirmish } from "@/test/helpers/PostShotCheckpointSkirmish";
for(const promote of [false,true])test("dead building after ordinary shot, "+(promote?"promotion":"no promotion"),()=>{
    const a=postShotSkirmish(promote),b=postShotSkirmish(promote);
    try {
        a.kill(0,0); b.kill(1,0);
        const save=a.snapshot(),id=a.targets[0].id;
        const original=a.units[0],restored=b.units[0];
        expect(a.game.world.hasObjectId(id)).toBe(false);
        expect(b.game.world.hasObjectId(id)).toBe(false);
        const task=original.unitOrderTrait.getCurrentTask();
        expect(task.getWeapon()===original.primaryWeapon).toBe(!promote);
        expect(original.veteranTrait.captureState().level).toBe(promote?1:0);
        expect(b.game.getHash()).not.toBe(a.game.getHash());
        b.restore(save);
        expect(task.getDeterministicState().target.retired.name).toBe("DEPOT");
        expect(b.snapshot()).toEqual(save); expect(b.game.getHash()).toBe(a.game.getHash());
        const after=restored.unitOrderTrait.getCurrentTask();
        expect(after.getWeapon()===restored.primaryWeapon).toBe(!promote);
        expect(after.getWeapon()).not.toBe(task.getWeapon());
        expect(after.getWeapon().captureState()).toEqual(task.getWeapon().captureState());
        const offWorld=restored.attackTrait.currentTarget.obj;
        expect(offWorld).not.toBe(a.targets[0]); expect(offWorld.id).toBe(id);
        expect(offWorld.isSpawned).toBe(false); expect(b.game.world.hasObjectId(id)).toBe(false);
        expect(after.targetLinesConfig.target).toBe(offWorld);
        expect(after.target.obj).toBe(offWorld);
        expect(offWorld.healthTrait.captureState()).toEqual(a.targets[0].healthTrait.captureState());
        if(!promote){a.step(6);b.step(6);expect(b.snapshot()).toEqual(a.snapshot());}
        a.kill(0,1);b.kill(0,1);expect(b.snapshot()).toEqual(a.snapshot());
        for(let i=0;i<35;i++){a.step();b.step();expect(b.game.getHash()).toBe(a.game.getHash());}
    }finally{a.dispose();b.dispose();}
});

test("strict post-shot restore rejects mismatched, live, out-of-range or malformed terminal references",()=>{
    const a=postShotSkirmish(true),b=postShotSkirmish(true);
    try {
        a.kill(0,0); b.kill(1,0); const save=a.snapshot(),shooter=a.units[0];
        const cases=[
            (t:any)=>{delete t.target.retired;}, // still an ordinary unresolved ID
            (t:any)=>t.lines.target=null,
            (t:any)=>t.lines.attack=false,
            (t:any)=>t.pending=t.target,
            (t:any)=>t.target.retired.cell=[99,99],
            (t:any,s:any)=>{t.target.retired.health.hitPoints=s.preciseTarget.retired.health.hitPoints=10;},
            (t:any,s:any)=>{t.target.retired.house=s.preciseTarget.retired.house=99;},
            (t:any,s:any)=>{t.target.retired.name=s.preciseTarget.retired.name="MECHANIC";},
            (t:any,s:any)=>{t.target.retired.center=s.preciseTarget.retired.center=[999,999];},
            (t:any,s:any)=>{t.target.object=s.preciseTarget.object=s.currentTargetId=t.lines.target=a.targets[1].id;},
            (t:any,s:any)=>{t.target.object=s.preciseTarget.object=s.currentTargetId=t.lines.target=save.nextObjectId;},
            (_t:any,s:any)=>s.attackState=1,
            (t:any)=>t.weapon.retired.flh=[0,0],
            (t:any)=>t.weapon.retired.state.cooldownTicks=-1,
            (t:any)=>t.weapon.name="unregistered",
            (t:any)=>t.weapon.owner=b.units[1].id,
            (_t:any,_s:any,e:any)=>e.find((x:any)=>x.state?.xp!==undefined).state.level=0,
        ];
        for(const mutate of cases){
            const copy=structuredClone(save),e=copy.objects.find((x:any)=>x.id===shooter.id).traits;
            const t=e.find((x:any)=>x.state?.tasks?.length).state.tasks[0];
            const s=e.find((x:any)=>x.state?.preciseTarget?.retired).state;
            mutate(t,s,e);expect(()=>b.restore(copy)).toThrow();expect(b.game.world.hasObjectId(a.targets[0].id)).toBe(false);
        }
        b.restore(save);expect(b.snapshot()).toEqual(save);
    }finally{a.dispose();b.dispose();}
});
