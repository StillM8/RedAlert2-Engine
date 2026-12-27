import {expect,test} from "bun:test";
import {runGroundedTransport,type GroundedTransportOptions} from "@/test/helpers/NpatchGroundedTransportSurvival";
import {ZoneType} from "@/game/gameobject/unit/ZoneType";

function boarded(r:ReturnType<typeof runGroundedTransport>){
    expect(r.boarded.host).toMatchObject({spawned:true,dead:false,zone:ZoneType.Ground,alt:0,hp:100});
    expect(r.boarded.hold).toEqual(r.boarded.riders.map(x=>x.id));
    expect(r.boarded.riders.every(x=>!x.dead&&!x.spawned&&x.limbo&&!x.inMap)).toBe(true);
}
function survived(r:ReturnType<typeof runGroundedTransport>){
    expect(r.death.host).toMatchObject({dead:true,spawned:false,hp:0});expect(r.death.hold).toEqual([]);
    expect(r.after.hold).toEqual([]);expect(r.after.owned).toEqual([true,true]);
    for(const rider of r.after.riders)expect(rider).toMatchObject({dead:false,spawned:true,limbo:false,owner:"Blue",canonical:true,inMap:true,zone:ZoneType.Ground,alt:0,hp:100});
    expect(r.events.filter(e=>e.kind==="spawn").map(e=>e.id)).toEqual(r.boarded.hold);
    expect(r.events.filter(e=>e.kind==="leave").map(e=>e.id)).toEqual([r.boarded.host.id]);
    expect(r.events.filter(e=>e.kind==="death").map(e=>[e.id,e.killer])).toEqual([[r.boarded.host.id,r.before.fire]]);
    expect(r.after.ledger).toEqual({blueKilled:0,blueLost:1,amberKilled:1,amberLost:0});
}
function defeated(r:ReturnType<typeof runGroundedTransport>){
    expect(r.death.host).toMatchObject({dead:true,spawned:false,hp:0});expect(r.death.hold).toEqual([]);
    expect(r.after.hold).toEqual([]);expect(r.after.owned).toEqual([false,false]);
    for(const rider of r.after.riders)expect(rider).toMatchObject({dead:true,spawned:false,canonical:false,inMap:false,hp:0});
    expect(r.events.filter(e=>e.kind==="spawn"||e.kind==="leave")).toEqual([]);
    expect(r.events.filter(e=>e.kind==="death").map(e=>[e.id,e.killer])).toEqual([...r.boarded.hold,r.boarded.host.id].map(id=>[id,r.before.fire]));
    expect(r.after.ledger).toEqual({blueKilled:0,blueLost:3,amberKilled:3,amberLost:0});
}
test("#169 actual grounded crashable nonexploding helicopter loses only carrier on lethal hit and both real passengers leave",()=>{
    const r=runGroundedTransport();boarded(r);expect(r.before.host.zone).toBe(ZoneType.Ground);expect(r.before.host.alt).toBe(0);
    expect(r.crash).toBeUndefined();expect(r.escapeTiles.every(rows=>rows.some(x=>x.passable&&!x.occupants.length))).toBe(true);
    survived(r);console.log("grounded survivor lifecycle",JSON.stringify({start:r.before.tick,death:r.death.tick,events:r.events.map(x=>[x.kind,x.id,x.tick]),ledger:r.after.ledger}));
});
for(const cfg of [{fly:true},{crashable:false},{deathWeapon:true}] as GroundedTransportOptions[])test("#169 selected ordinary nonexploding helicopter survives actual terminal ground, source-pinned B29 "+JSON.stringify(cfg),()=>{
    const r=runGroundedTransport(cfg);boarded(r);
    if(cfg.fly){
        expect(r.before.host.zone).toBe(ZoneType.Air);expect(r.before.host.alt).toBeGreaterThan(0);
        expect(r.crash?.host.crashing).toBe(true);expect(r.crash?.host.alt).toBeGreaterThan(0);
        expect(r.crash?.hold).toEqual(r.boarded.hold);expect(r.events.filter(e=>e.kind==="crash")).toHaveLength(1);
        expect(r.death.host.crashing).toBe(true);
    }else{
        expect(r.before.host.zone).toBe(ZoneType.Ground);expect(r.before.host.alt).toBe(0);expect(r.crash).toBeUndefined();
    }
    expect(r.death.host.zone).toBe(ZoneType.Ground);expect(r.death.host.alt).toBe(0);
    survived(r);
    const spawns=r.events.filter(e=>e.kind==="spawn");
    expect(spawns.every(e=>e.tick===r.death.tick-1&&e.host.zone===ZoneType.Ground&&e.host.alt===0)).toBe(true);
    expect(r.after.riders.map(x=>[x.id,x.owner,x.hp])).toEqual(r.boarded.riders.map(x=>[x.id,x.owner,x.hp]));
});
for(const cfg of [{edition:"none"},{fly:true,edition:"none"},{explode:true},{fly:true,explode:true},{chance:0},{blocked:true}] as GroundedTransportOptions[])test("legacy/excluded and blocked transport death control "+JSON.stringify(cfg),()=>{
    const r=runGroundedTransport(cfg);boarded(r);
    if(cfg.fly){
        expect(r.before.host.zone).toBe(ZoneType.Air);expect(r.before.host.alt).toBeGreaterThan(0);
        expect(r.crash?.host.crashing).toBe(true);expect(r.crash?.host.alt).toBeGreaterThan(0);
        expect(r.crash?.hold).toEqual(r.boarded.hold);expect(r.events.filter(e=>e.kind==="crash")).toHaveLength(1);
        expect(r.death.host.zone).toBe(ZoneType.Ground);expect(r.death.host.crashing).toBe(true);
    }else expect(r.crash).toBeUndefined();
    if(cfg.blocked){
        expect(r.blockers).toHaveLength(8);
        expect(r.escapeTiles.every(rows=>rows.every(x=>!x.passable||x.occupants.length))).toBe(true);
    }
    defeated(r);
});
test("explicit Ares 100% chance remains overriding including its actual airborne parachute path",()=>{
    const r=runGroundedTransport({chance:100});boarded(r);survived(r);
    const airborne=runGroundedTransport({chance:100,fly:true});boarded(airborne);
    expect(airborne.before.host.zone).toBe(ZoneType.Air);expect(airborne.crash?.host.crashing).toBe(true);
    expect(airborne.events.filter(e=>e.kind==="spawn").map(e=>e.id)).toEqual(airborne.boarded.hold);
    expect(airborne.events.filter(e=>e.kind==="spawn").every(e=>e.host.zone===ZoneType.Air)).toBe(true);
    expect(airborne.after.riders.every(x=>x.spawned&&!x.dead&&!x.limbo)).toBe(true);
    expect(airborne.after.ledger).toEqual({blueKilled:0,blueLost:1,amberKilled:1,amberLost:0});
});
test("seeded real landed and falling rescue and blocked failure reproduce exact hashes and events",()=>{
    for(const cfg of [{},{fly:true},{crashable:false},{deathWeapon:true},{blocked:true}])expect(runGroundedTransport(cfg)).toEqual(runGroundedTransport(cfg));
});
