import { expect,test } from "bun:test";
import { IniFile } from "@/data/IniFile";
import { Replay } from "@/network/gamestate/Replay";
import { EventType } from "@/game/event/EventType";
import { OrderType } from "@/game/order/OrderType";
import { captureWorldState } from "@/game/state/WorldStateSnapshot";
import { captureExtensionState } from "@/game/state/ExtensionStateSnapshot";
import { startBranchingCampaign } from "@/test/helpers/BranchingCampaign";
import { startNpatchAlternateFlhScenario,authoredBaseFlh,authoredAlternateFlhs,type EmittedOrigin,type FlhSlot } from "@/test/helpers/NpatchAlternateFlhScenario";

function fire(args:Parameters<typeof startNpatchAlternateFlhScenario>,count=9){
    const g=startNpatchAlternateFlhScenario(...args);
    try{
        if(args[2]==="aircraft"){
            g.move();for(let i=0;i<120&&!g.read().air;i++)g.step();
            expect(g.read().air).toBe(true);
        }
        g.attack();for(let i=0;i<400&&g.read().origins.length<count;i++)g.step();
        const s=g.read();expect(s.origins).toHaveLength(count);expect(s.shots).toHaveLength(count);
        expect(s.hp).toBe(10000-count);
        return s;
    }finally{g.dispose();}
}
function originExpected(sample:EmittedOrigin,slot:FlhSlot,shotIndex:number,enabled:boolean,missing=false){
    const [f,l,h]=authoredBaseFlh[slot];
    const add=enabled&&(shotIndex%5!==2||!missing)?authoredAlternateFlhs[shotIndex%5]:[0,0,0];
    const forward=f+add[0],lateral=l*(enabled?1:shotIndex%2?-1:1)+add[1],height=h+add[2];
    const angle=Math.floor(sample.facing)*Math.PI/180;
    const dx=lateral*Math.cos(angle)-forward*Math.sin(angle);
    const dz=-(lateral*Math.sin(angle)+forward*Math.cos(angle));
    return [sample.source[0]+dx,sample.source[1]+height,sample.source[2]+dz];
}
function checkOrigins(origins:EmittedOrigin[],slot:FlhSlot,burst:number,enabled:boolean,missing=false){
    for(let i=0;i<origins.length;i++){
        const sample=origins[i];
        const wanted=originExpected(sample,slot,i%burst,enabled,missing);
        // The production turn uses the engine lookup-table trig; the
        // independent Math oracle tolerates less than one world lepton.
        for(let axis=0;axis<3;axis++)expect(Math.abs(sample.origin[axis]-wanted[axis])).toBeLessThan(0.75);
    }
}
test("F07b: true alternate origins sum onto the primary FLH, wrap 0..4 and restart next burst",()=>{
    const s=fire(["extended-169",true]);checkOrigins(s.origins,"primary",8,true);
    expect(s.origins[0].origin).toEqual(s.origins[5].origin);
    expect(s.origins[0].origin).toEqual(s.origins[8].origin);
    expect(new Set(s.origins.slice(0,5).map(o=>o.origin.join(","))).size).toBe(5);
});
test("outside edition, explicitly false and missing flags retain ordinary mirrored muzzle origins",()=>{
    for(const args of [["none",true],["extended-169",false],["extended-169",undefined]] as Parameters<typeof startNpatchAlternateFlhScenario>[]){
        checkOrigins(fire(args).origins,"primary",8,false);
    }
});
test("single shot and missing/non-finite slots preserve gating and zero offset",()=>{
    checkOrigins(fire(["extended-169",true,"vehicle","primary",1],3).origins,"primary",1,false);
    checkOrigins(fire(["extended-169",true,"vehicle","primary",8,true,true]).origins,"primary",8,true,true);
    checkOrigins(fire(["extended-169",true,"vehicle","primary",8,true,"non-finite"]).origins,"primary",8,true,true);
});
test("primary, secondary and elite weapons use their own normal FLH before the alternate",()=>{
    const secondary=fire(["extended-169",true,"vehicle","secondary"]);
    expect(secondary.origins.every(o=>o.weapon==="TestAlternate")).toBe(true);
    checkOrigins(secondary.origins,"secondary",8,true);
    const elite=fire(["extended-169",true,"vehicle","elite"]);
    expect(elite.rank).toBe(2);
    expect(elite.origins.every(o=>o.weapon==="TestElite")).toBe(true);
    checkOrigins(elite.origins,"elite",8,true);
});
test("alternate offsets are rotated by actual muzzle direction independently of ROF-based delays",()=>{
    const s=fire(["extended-169",true,"vehicle","primary",8,false,false,true]);
    checkOrigins(s.origins,"primary",8,true);
    expect(s.origins[0].facing).not.toBe(fire(["extended-169",true]).origins[0].facing);
    expect(s.shots[1].tick-s.shots[0].tick).not.toBe(12);
});
test("nonvehicle techno classes use the authored alternate barrel offsets on actual shots",()=>{
    for(const kind of ["infantry","building","aircraft"] as const){
        checkOrigins(fire(["extended-169",true,kind]).origins,"primary",8,true);
    }
});


/** In-range actual campaign Attack at a stable authored target. Uses the
 * existing cold world and extension snapshot route: no task/state changes. */
function checkpointAlternate(resume?:Replay){
    const overlay=new IniFile(`[MECHANIC]
Engineer=no
Primary=TestCheckpointBeam
CanPassiveAquire=no
UseAlternateFLH=yes
UseROFAsBurstDelays=yes
[TestCheckpointBeam]
Damage=1
Range=8
ROF=12
Burst=8
Speed=100
Warhead=DAMAGE
Projectile=TestCheckpointInviso
IsLaser=yes
[TestCheckpointInviso]
Inviso=yes
AG=yes
[DEPOT]
Strength=10000`);
    const graphics=new IniFile(`[MECHANIC]
PrimaryFireFLH=${authoredBaseFlh.primary}
${authoredAlternateFlhs.map((v,i)=>"AlternateFLH"+i+"="+v.join(",")).join("\n")}`);
    const g=startBranchingCampaign(resume,undefined,1,s=>s,
        {edition:"none",npatchEdition:"extended-169",rulesOverlay:overlay,artOverlay:graphics});
    const objs=g.game.world.getAllObjects() as any[];
    const host=objs.find(o=>o.name==="MECHANIC"&&o.tile.ry===22),target=objs.find(o=>o.name==="DEPOT");
    if(!host||!target)throw Error("Missing authored alternate origin checkpoint");
    const origins:EmittedOrigin[]=[];
    g.game.events.subscribe(EventType.ObjectSpawn,(e:any)=>{
        const obj=e.gameObject;
        if(!obj.isProjectile?.()||obj.fromObject!==host)return;
        origins.push({id:obj.id,tick:g.game.currentTick,weapon:obj.fromWeapon.name,
            facing:obj.direction,ownerFacing:host.direction,source:host.position.worldPosition.toArray(),
            origin:obj.position.worldPosition.toArray(),target:obj.target.getWorldCoords().toArray()});
    });
    const state=()=>({tick:g.game.currentTick,hp:target.healthTrait.getHitPoints(),
        weapon:host.primaryWeapon.captureState(),hash:g.game.getHash()});
    const checkpoint=()=>{const r=new Replay();Object.assign(r,{gameOpts:g.replay.gameOpts,
        actionRecords:g.replay.actionRecords.map(a=>({...a})),worldState:captureWorldState(g.game),
        extensionState:captureExtensionState(g.game)});r.finish(g.game.currentTick);return r.serialize();};
    return {...g,origins,state,checkpoint,shoot:()=>g.actions.orderUnits([host.id],OrderType.Attack,target.id)};
}
test("cold restore after barrel slot wrap retains the actual next two final-burst and renewed-burst origins",()=>{
    const live=checkpointAlternate();let cold:ReturnType<typeof checkpointAlternate>|undefined;
    try{
        live.shoot();
        for(let i=0;i<130&&live.origins.length<6;i++)live.step();
        const initial=live.state();
        expect(live.origins).toHaveLength(6);
        expect(initial.weapon.burstIndex).toBe(5);
        expect(initial.weapon.burstsLeft).toBe(2);
        expect(initial.hp).toBe(9994);
        const r=new Replay();r.unserialize(live.checkpoint());
        cold=checkpointAlternate(r);cold.step(r.finishedTick);
        expect(cold.state()).toEqual(initial);
        // The loader replays prior action records while recreating the
        // world; compare that history independently of future shots.
        expect(cold.origins).toEqual(live.origins);
        const replayed=cold.origins.length;
        for(let i=0;i<48;i++){
            live.step();cold.step();expect(cold.state()).toEqual(live.state());
        }
        expect(cold.origins.length-replayed).toBeGreaterThanOrEqual(4);
        expect(cold.origins.slice(replayed)).toEqual(live.origins.slice(6));
        checkOrigins(live.origins,"primary",8,true);
    }finally{live.dispose();cold?.dispose();}
},30000);
