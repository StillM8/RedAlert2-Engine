import { expect, test } from "bun:test";
import { shieldRecovery } from "@/test/helpers/PhobosShieldRecoveryScenario";
import { captureWorldState, restoreWorldState } from "@/game/state/WorldStateSnapshot";
type Case=ReturnType<typeof shieldRecovery>;
function hp(g:Case) {return g.target.phobosShieldTrait.getHitPoints();}
function waitChange(g:Case,limit=150) {
    const initial=hp(g);
    for(let i=0;i<limit;i++){
        g.step();
        if(hp(g)!==initial)return [g.game.currentTick,hp(g)];
    }
    throw Error("No shield change at tick "+g.game.currentTick+" (HP "+initial+")");
}
const config="Respawn=50%\nRespawn.Rate=.01\nSelfHealing=6.5\nSelfHealing.Rate=.01\n";

test("real break, 9-frame respawn and independent 9-frame partial recovery",()=>{
    const g=shieldRecovery(config,30);
    try {
        g.attack();
        const [broken,value]=waitChange(g);expect(value).toBe(0);g.stop();
        expect(waitChange(g)).toEqual([broken+9,15]);
        expect(waitChange(g)).toEqual([broken+18,21]);
        expect(waitChange(g)).toEqual([broken+27,27]);
        expect(waitChange(g)).toEqual([broken+36,30]);
        g.step(20);expect(hp(g)).toBe(30);expect(g.target.healthTrait.getHitPoints()).toBe(1000);
    } finally {g.dispose();}
},20000);

for(const [name,tags,expected] of [
    ["restart from damage", "SelfHealing.RestartInCombat=yes",9],
    ["wait combat delay before starting the interval", "SelfHealing.RestartInCombatDelay=5",14],
    ["uninterrupted preexisting timer when combat restart is off", "SelfHealing.RestartInCombat=no",3],
] as const) test(name,()=>{
    const g=shieldRecovery("SelfHealing=10%\nSelfHealing.Rate=.01\n"+tags,4,20);
    try {
        g.attack();const [hit,amount]=waitChange(g);expect(amount).toBe(16);
        expect(waitChange(g)).toEqual([hit+expected,19]);
        expect(g.target.healthTrait.getHitPoints()).toBe(1000);
    } finally {g.dispose();}
},20000);

test("negative self-healing can break a full shield; sign-aware percentage rounding",()=>{
    const g=shieldRecovery("SelfHealing=-25%\nSelfHealing.Rate=.0023",1);
    try{
        let [tick,value]=waitChange(g);expect(value).toBe(22);
        for(const expected of [14,6,0]){expect(waitChange(g)).toEqual([tick+2,expected]);tick+=2;}
        g.step(10);expect(hp(g)).toBe(0);expect(g.target.healthTrait.getHitPoints()).toBe(1000);
    }finally{g.dispose();}
});

test("zero rate renews once per tick, 1.1 means one HP per step, dormant zero-strength-at-start is not a break",()=>{
    const g=shieldRecovery("SelfHealing=1.1\nSelfHealing.Rate=0",1,25);
    const broken=shieldRecovery("Respawn=100%\nRespawn.Rate=0",1,0);
    try{
        const [tick,h]=waitChange(g);expect(h).toBe(26);expect(waitChange(g)).toEqual([tick+1,27]);
        broken.step(20);expect(hp(broken)).toBe(0);
    }finally{g.dispose();broken.dispose();}
});

test("strict stopped checkpoint retains pending respawn deadline and subsequent recovery trace",()=>{
    const live=shieldRecovery(config,30),cold=shieldRecovery(config,30);
    try {
        live.attack();waitChange(live);live.stop();live.step(4);
        const snap=JSON.parse(JSON.stringify(captureWorldState(live.game)));
        restoreWorldState(cold.game,snap,{strict:true,createObject:(type,name)=>cold.game.createObject(type,name),
            spawnObject:(obj,tile)=>cold.game.restoreSpawnedObject(obj,tile),unspawnObject:obj=>cold.game.restoreUnspawnedObject(obj)});
        const fresh=cold.game.world.getAllObjects().find(o=>o.id===live.target.id)!.phobosShieldTrait;
        const original=live.target.phobosShieldTrait;
        const saved=original.captureState();expect(fresh.captureState()).toEqual(saved);
        expect(saved.respawnAt).toBeGreaterThan(live.game.currentTick);
        expect(()=>fresh.restoreState({...saved,respawnAt:-44})).toThrow();expect(fresh.captureState()).toEqual(saved);
        const hash=fresh.getHash();fresh.restoreState({...saved,respawnAt:saved.respawnAt+1});expect(fresh.getHash()).not.toBe(hash);
        fresh.restoreState(saved);
        const values=new Set<number>();
        for(let i=0;i<43;i++){live.step();cold.step();values.add(original.getHitPoints());
            expect(fresh.captureState()).toEqual(original.captureState());expect(fresh.getHash()).toBe(original.getHash());}
        expect([...values]).toEqual([0,15,21,27,30]);
    }finally{live.dispose();cold.dispose();}
},20000);

test("zero recovery settings leave a broken shield down; immediate full respawn does not drop body HP",()=>{
    const disabled=shieldRecovery("Respawn=0\nSelfHealing=0",30);
    const instant=shieldRecovery("Respawn=100%\nRespawn.Rate=0",30);
    try {
        disabled.attack();const [tick]=waitChange(disabled);disabled.stop();disabled.step(20);
        expect(hp(disabled)).toBe(0);
        instant.attack();instant.step(tick+1);
        expect(hp(instant)).toBe(30);expect(instant.target.healthTrait.getHitPoints()).toBe(1000);
    }finally{disabled.dispose();instant.dispose();}
});

test("version-one HP-only snapshot recovers health without inventing a past timer",()=>{
    const g=shieldRecovery(config);
    try{
        const trait=g.target.phobosShieldTrait;
        trait.restoreState({version:1,type:"barrier",hitPoints:0});
        g.step(14);expect(hp(g)).toBe(0);
        trait.restoreState({version:1,type:"barrier",hitPoints:5});
        expect(waitChange(g)[1]).toBe(11);
    }finally{g.dispose();}
});
