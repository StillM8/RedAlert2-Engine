import {describe,expect,test} from "bun:test";
import {OrderType} from "@/game/order/OrderType";
import {runSabotageOwnership} from "../helpers/NpatchSabotageOwnershipIncoming";

describe("NPatch #169 B30: pre-contact ownership change during an ordinary game sabotage order",()=>{
    for(const edition of ["extended-169","none"] as const)for(const kind of ["capture","garrison","hostile","force-friendly","ordinary-capture","force-capture","attack-move-capture"] as const)test(edition+" "+kind,()=>{
        const r=runSabotageOwnership({edition,kind}),{actor,helper,building}=r.initial;
        const capture=kind==="capture"||kind==="ordinary-capture"||kind==="force-capture"||kind==="attack-move-capture",garrison=kind==="garrison",force=kind==="force-friendly"||kind==="force-capture",ordinary=kind==="ordinary-capture";
        const preserve=ordinary||(edition==="extended-169"&&!force&&(capture||garrison));
        expect(r.initial.building).toMatchObject({present:true,dead:false,hp:200,charged:false,owner:garrison?"@@NEUTRAL@@":kind==="force-friendly"?"Blue":"Amber"});
        expect(r.initial.events).toEqual([]);expect(r.initial.chargeTicks).toEqual([]);
        expect(r.clicks).toEqual([{orderType:force?OrderType.ForceAttack:kind==="attack-move-capture"?OrderType.AttackMove:OrderType.Attack,id:building.id}]);
        expect(r.begun.actor.task).toBe(ordinary?"AttackTask":"PlantC4Task");
        if(!ordinary){expect(r.descriptor?.type).toBe("unclassified-task");expect(r.activeRestoreError).toBe("Error: Cannot restore unit order task unclassified-task");expect(r.activeUnchanged).toBe(true);}
        else expect(r.activeRestoreError).toBeNull();
        expect(r.begun.building.owner).toBe(r.initial.building.owner);expect(r.begun.chargeTicks).toEqual([]);expect(r.begun.shots).toEqual([]);
        if(capture||garrison){
            const changed=r.changed!;
            expect(changed).not.toBeNull();expect(changed.building).toMatchObject({id:building.id,owner:"Blue",hp:200,present:true,dead:false,charged:false});
            expect(changed.actor.task).toBe(ordinary?"AttackTask":"PlantC4Task");
            expect(changed.actorInside).toEqual([]);expect(changed.chargeTicks).toEqual([]);expect(changed.shots).toEqual([]);
            expect(changed.events).toEqual([{kind:"entry",tick:changed.tick-1,source:helper.id,owner:building.owner},
                garrison?{kind:"garrison",tick:changed.tick-1,owner:"Blue"}:{kind:"capture",tick:changed.tick-1,oldOwner:building.owner,owner:"Blue"}]);
            expect(changed.building.roster).toEqual(garrison?[helper.id]:[]);
            expect(changed.helper).toMatchObject({id:helper.id,owner:"Blue",spawned:false,owned:garrison,hp:100,dead:false});
        }else expect(r.changed).toBeNull();
        expect(r.after.actor).toMatchObject({id:actor.id,owner:"Blue",owned:true,spawned:true,hp:100,dead:false,task:null});
        expect(r.followUp).toMatchObject({id:actor.id,owned:true,spawned:true,dead:false,hp:100,task:null,at:[21,23]});
        expect(r.after.actor.at).not.toEqual([25,22]);expect(r.after.shots).toEqual([]);
        if(preserve){
            expect(r.after.building).toMatchObject({id:building.id,owner:"Blue",hp:200,present:true,dead:false,charged:false});
            expect(r.after.building.roster).toEqual(garrison?[helper.id]:[]);
            expect(r.after.chargeTicks).toEqual([]);expect(r.after.events).toEqual(r.changed!.events);
            expect(r.after.helper).toMatchObject({id:helper.id,owner:"Blue",spawned:false,owned:garrison,hp:100,dead:false});
            if(!ordinary){
                expect(r.after.actorInside.length).toBeGreaterThan(0);
                expect(r.after.actorInside[0]).toBeGreaterThan(r.changed!.tick);
                expect(r.after.actorInside.at(-1)).toBeLessThan(r.after.tick);
            }
        }else{
            expect(r.after.building).toMatchObject({id:building.id,owner:(capture||garrison||kind==="force-friendly")?"Blue":"Amber",hp:0,present:false,dead:true,charged:false});
            expect(r.after.building.roster).toEqual([]);expect(r.after.chargeTicks.length).toBeGreaterThan(0);
            expect(r.after.actorInside.length).toBeGreaterThan(0);
            if(r.changed)expect(r.after.chargeTicks[0]).toBeGreaterThan(r.changed.tick);
            const death=r.after.events.filter(e=>e.kind==="destroy"&&e.id===building.id);
            expect(death).toHaveLength(1);
            expect(death[0]).toMatchObject({targetOwner:r.after.building.owner,by:"Blue",source:actor.id});
            expect(death[0].tick).toBeGreaterThanOrEqual(r.after.chargeTicks[0]);
            expect(r.after.events.some(e=>e.kind==="entry"&&e.source===actor.id)).toBe(true);
            if(garrison){
                expect(r.after.helper).toMatchObject({id:helper.id,owned:false,spawned:false,hp:0,dead:true});
                expect(r.after.events.some(e=>e.kind==="destroy"&&e.id===helper.id&&e.by==="Blue"&&e.source===actor.id)).toBe(true);
            }else expect(r.after.helper).toMatchObject({id:helper.id,owned:!capture,spawned:!capture,hp:100,dead:false});
        }
    });
});

describe("ordinary player sabotage approaching a third house or a removed object",()=>{
    for(const edition of ["extended-169","none"] as const)for(const kind of ["ally-transfer","hostile-transfer","destroyed"] as const)test(edition+" "+kind,()=>{
        const r=runSabotageOwnership({edition,kind}),{actor,building}=r.initial;
        expect(r.clicks).toEqual([{orderType:OrderType.Attack,id:building.id}]);
        expect(r.begun.building).toMatchObject({owner:"Amber",hp:200,present:true,charged:false});
        expect(r.changed.actor.task).toBe("PlantC4Task");
        expect(r.changed.actorInside).toEqual([]);expect(r.changed.chargeTicks).toEqual([]);
        expect(r.after.actor).toMatchObject({id:actor.id,hp:100,dead:false,owned:true,spawned:true,task:null});
        expect(r.followUp).toMatchObject({id:actor.id,at:[21,23],task:null,hp:100,owned:true,spawned:true});
        const deaths=r.after.events.filter(e=>e.kind==="destroy"&&e.id===building.id);
        if(kind==="destroyed"){
            expect(r.changed.building).toMatchObject({dead:true,present:false});
            expect(r.after.building).toMatchObject({id:building.id,dead:true,present:false,charged:false});
            expect(r.after.events).toEqual(r.changed.events);
            expect(r.after.chargeTicks).toEqual([]);expect(deaths).toHaveLength(1);expect(deaths[0].source).toBeNull();
        }else{
            expect(r.changed.building).toMatchObject({id:building.id,owner:"Azure",hp:200,present:true,charged:false});
            if(kind==="ally-transfer"&&edition==="extended-169"){
                expect(r.after.building).toMatchObject({id:building.id,owner:"Azure",hp:200,present:true,charged:false,dead:false});
                expect(r.after.chargeTicks).toEqual([]);expect(r.after.events).toEqual([]);expect(deaths).toHaveLength(0);
            }else{
                expect(r.after.building).toMatchObject({id:building.id,owner:"Azure",hp:0,present:false,dead:true});
                expect(r.after.chargeTicks[0]).toBeGreaterThan(r.changed.tick);
                expect(deaths).toHaveLength(1);expect(deaths[0]).toMatchObject({targetOwner:"Azure",by:"Blue",source:actor.id});
            }
        }
    });
});
