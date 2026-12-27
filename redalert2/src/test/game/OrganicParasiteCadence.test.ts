import {expect,test} from "bun:test";
import type {WorldStateSnapshot} from "@/game/state/WorldStateSnapshot";
import {parasiteRemovalBattle} from "@/test/helpers/PhobosParasiteRemoval";
import {Replay} from "@/network/gamestate/Replay";

for(const [profile,edition] of [["stock",{stock:true}],["#169",{stock:true,npatch:true}],["Phobos",{}]] as const){
    for(const organic of [true,false])test(`${profile}: real ${organic?"organic":"mechanical"} infestation cadence and vehicle rocking`,()=>{
        const b=parasiteRemovalBattle({...edition,organic,rocker:true});
        try{
            b.infect();b.step();
            expect(b.host.parasiteableTrait.getParasite()).toBe(b.drone);
            expect(b.drone.isSpawned).toBe(false);expect(b.host.moveTrait.isDisabled()).toBe(true);
            const first=organic?38:2,period=organic?37:120;
            const impacts:number[]=[];
            for(let tick=1;tick<=243;tick++){
                const age=tick-first,hits=age<0?0:Math.floor(age/period)+1;
                const phase=age<0?-1:age%period;
                const cooldown=age<0?first-1-tick:period-1-phase;
                expect(b.host.healthTrait.getHitPoints()).toBe(500-8*hits);
                expect(b.host.parasiteableTrait.captureState().damageTickCooldown).toBe(cooldown);
                expect(b.host.rocking?.ticksLeft??0).toBe(phase<0?0:Math.max(0,34-phase));
                if(phase===0)impacts.push(tick);
                b.step();
            }
            expect(impacts).toEqual(organic?[38,75,112,149,186,223]:[2,122,242]);
        }finally{b.dispose();}
    });
}

test("strict fresh-world organic infestation checkpoint crosses expiry and actual repair releases the canonical parasite",()=>{
    const cfg={stock:true,organic:true,rocker:true},a=parasiteRemovalBattle(cfg);
    let b:typeof a|undefined;
    try{
        a.infect();a.step(37);
        const before=a.read();
        expect(before).toMatchObject({tick:37,hostHP:500,infested:true,droneSpawned:false,moveDisabled:true,parasiteState:{damageTickCooldown:0}});
        const r=new Replay();r.unserialize(a.snapshot());b=parasiteRemovalBattle(cfg,r);b.step(37);
        expect(b.read()).toEqual(before);expect(b.host.parasiteableTrait.getParasite()).toBe(b.drone);expect(b.drone).not.toBe(a.drone);
        const compare=(n:number)=>{for(let i=0;i<n;i++){a.step();b!.step();expect(b!.read()).toEqual(a.read());expect(b!.host.rocking).toEqual(a.host.rocking);}};
        compare(84);expect(a.read().hostHP).toBe(476);
        a.clean();b.clean();compare(12);
        expect(a.read()).toMatchObject({infested:false,moveDisabled:false,droneSpawned:true,droned:false,droneOwned:true});
        expect(b.host.parasiteableTrait.getParasite()).toBeUndefined();
        a.move();b.move();compare(95);expect(b.read().hostTile).toEqual([24,24]);
    }finally{a.dispose();b?.dispose();}
},30000);

test("invalid serialized organic timer is refused rather than converted to a fresh cooldown",()=>{
    const cfg={organic:true},a=parasiteRemovalBattle(cfg);
    try{
        a.infect();a.step(12);const saved=a.snapshot();
        for(const bad of [null,-1,0.5]){
            const r=new Replay();r.unserialize(saved);
            const traits=(r.worldState as WorldStateSnapshot).objects.find(o=>o.id===a.host.id)!.traits;
            const state=traits.find(t=>t.key==="ParasiteableTrait")!.state as Record<string,unknown>;
            expect(state.damageTickCooldown).toBe(25);state.damageTickCooldown=bad;
            const b=parasiteRemovalBattle(cfg,r);
            try{expect(()=>b.step(12)).toThrow("Invalid parasiteable state");}finally{b.dispose();}
        }
    }finally{a.dispose();}
});
