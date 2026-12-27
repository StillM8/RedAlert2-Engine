import {expect,test} from "bun:test";
import type {PenetrationConfig} from "@/test/helpers/PhobosProtectionPenetration";
import {startNpatchIronCurtainTargeting as start} from "@/test/helpers/NpatchIronCurtainTargeting";
import {AttackOrder} from "@/game/order/AttackOrder";
import {PointerType} from "@/engine/type/PointerType";
import {EventType} from "@/game/event/EventType";
import {Replay} from "@/network/gamestate/Replay";


for(const force of [false,true])test("#169 human direct attack refuses actual Iron Curtain protection until it expires, force="+force,()=>{
    const b=start({npatch:true,stock:true,duration:35});
    try{
        expect(b.actor.owner.isAi).toBe(false);expect(b.order(b.subject,force).isValid()).toBe(true);
        b.protect("iron");const before=b.read(),order=b.order(b.subject,force);
        expect(before.protection[0].source).toBe("iron-curtain");expect(before.active[0]).toBe(true);
        expect(order.isValid()).toBe(false);expect(order.getPointerType(false,[b.actor])).toBe(PointerType.NoAction);
        b.issue(b.subject,force);b.step(8);
        expect(b.events.shots).toHaveLength(0);expect(b.events.impacts).toHaveLength(0);
        expect(b.actor.unitOrderTrait.getTasks()).toEqual([]);expect(b.read().hp[0]).toBe(500);
        b.until(()=>!b.read().active[0],60);
        const expired=b.read();expect(expired.hp[0]).toBe(500);expect(b.order(b.subject,force).isValid()).toBe(true);
        b.issue(b.subject,force);b.until(()=>b.events.impacts.length===1,80);
        const end=b.read();expect(end.hp[0]).toBe(460);expect(b.events.shots).toHaveLength(1);
        console.log("IC direct command gate",JSON.stringify({force,before:before.tick,expired:expired.tick,end:end.tick,hp:end.hp,shots:b.events.shots}));
    }finally{b.dispose();}
});
for(const cfg of [{stock:true},{npatch:true,stock:true,protection:"force"},{npatch:true,iron:"yes"}] as PenetrationConfig[])test("non-#169-IC direct route stays eligible: "+JSON.stringify(cfg),()=>{
    const b=start(cfg);
    try{
        b.protect(cfg.protection==="force"?"force":"iron");
        const i=cfg.protection==="force"?1:0,target=i?b.fort:b.subject;
        expect(b.order(target,true).isValid()).toBe(true);b.issue(target,true);
        b.until(()=>b.events.impacts.length===1,80);expect(b.events.shots).toHaveLength(1);
        expect(b.read().hp[i]).toBe("iron" in cfg?460:500);
    }finally{b.dispose();}
});
test("unprotected other target and ordinary already airborne shot are not blocked by later IC",()=>{
    const b=start({npatch:true,stock:true,delay:true,duration:120});
    try{
        b.issue(b.subject);b.until(()=>b.read().inFlight.length===1);
        b.protect("iron");expect(b.order(b.plain).isValid()).toBe(true);
        expect(b.read().inFlight.length).toBe(1);b.until(()=>b.events.impacts.length===1);
        expect(b.read().active[0]).toBe(true);expect(b.read().hp[0]).toBe(500);
        b.issue(b.plain);b.until(()=>b.events.impacts.length===2);expect(b.read().hp[2]).toBe(460);
    }finally{b.dispose();}
},30000);
test("valid settled IC timer checkpoint retains rejection and expires identically before new valid command",()=>{
    const cfg={npatch:true,stock:true,duration:35},a=start(cfg);let b:typeof a|undefined;
    try{
        a.protect("iron");a.issue(a.subject,true);a.step(6);const saved=a.read();
        expect(saved.active[0]).toBe(true);expect(a.events.shots).toHaveLength(0);
        const r=new Replay();r.unserialize(a.snapshot());b=start(cfg,r);b.step(saved.tick);expect(b.read()).toEqual(saved);
        expect(b.subject).not.toBe(a.subject);expect(b.order(b.subject,true).isValid()).toBe(false);
        while(a.read().active[0]){a.step();b.step();expect(b.read()).toEqual(a.read());}
        a.issue(a.subject,true);b.issue(b.subject,true);
        for(let i=0;i<35;i++){a.step();b.step();expect(b.read()).toEqual(a.read());}
        expect(a.read().hp[0]).toBe(460);expect(b.events.shots).toEqual(a.events.shots);
    }finally{a.dispose();b?.dispose();}
},30000);

test("actual AI passive acquisition still fires at human Iron Curtain protected vehicle",()=>{
    const b=start({npatch:true,stock:true,duration:35,aiControl:true});
    try{
        const impacts:number[][]=[];
        b.game.events.subscribe(EventType.WarheadDetonate,(e:any)=>{if(e.sourceObject===b.plain)impacts.push([e.centerTile.rx,e.centerTile.ry]);});
        expect(b.plain.owner.isAi).toBe(true);expect(b.actor.owner.isAi).toBe(false);
        b.actions.activateSuperWeapon("Iron",{rx:b.actor.tile.rx,ry:b.actor.tile.ry});b.step();
        expect(b.actor.invulnerableTrait.isIronCurtained()).toBe(true);
        const order=new AttackOrder(b.game).set(b.plain,b.game.createTarget(b.actor,b.actor.tile));expect(order.isValid()).toBe(true);
        b.step(25);
        expect(b.actor.invulnerableTrait.isIronCurtained()).toBe(true);expect(b.actor.healthTrait.getHitPoints()).toBe(500);
        expect(b.plain.attackTrait.captureState().currentTargetId).toBe(b.actor.id);
        expect(impacts).toEqual(Array(5).fill([b.actor.tile.rx,b.actor.tile.ry]));
        expect(b.events.shots.map(s=>s.tick)).toEqual([8,12,16,20,24]);
        console.log("AI actual protected target",JSON.stringify({target:b.actor.id,hp:b.actor.healthTrait.getHitPoints(),shots:b.events.shots,impacts}));
    }finally{b.dispose();}
});

test("combined profile explicitly authored effect-through-Iron Curtain still uses its independent impact route",()=>{
    const b=start({npatch:true,iron:"no",effects:"allowed"});
    try{
        b.protect("iron");expect(b.order(b.subject,true).isValid()).toBe(true);
        b.issue(b.subject,true);b.until(()=>b.events.impacts.length===1);
        expect(b.events.shots).toHaveLength(1);expect(b.read().hp[0]).toBe(500);
        expect(b.read().effects[0]).toBe(1);expect(b.read().active[0]).toBe(true);
    }finally{b.dispose();}
});
