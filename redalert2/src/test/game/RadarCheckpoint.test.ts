import {expect,test} from "bun:test";
import {Replay} from "@/network/gamestate/Replay";
import {radarCheckpointScenario,type RadarScenarioMode} from "@/test/helpers/RadarCheckpointScenario";
import {captureExtensionState,restoreExtensionState} from "@/game/state/ExtensionStateSnapshot";
import {captureWorldState} from "@/game/state/WorldStateSnapshot";
import {SuperWeaponType} from "@/game/type/SuperWeaponType";
import {NotifySuperWeaponActivate} from "@/game/trait/interface/NotifySuperWeaponActivate";

type Scenario=ReturnType<typeof radarCheckpointScenario>;
const decode=(g:Scenario)=>{const r=new Replay();r.unserialize(g.snapshot());return r;};
function cold(g:Scenario,mode:RadarScenarioMode,displacement:number){
    const r=decode(g),copy=radarCheckpointScenario(mode,r);
    try{copy.step(r.finishedTick+displacement);const displaced=copy.state();copy.restore(r);return {copy,displaced};}
    catch(error){copy.dispose();throw error;}
}
function launchStormPrefix(g:Scenario){
    g.step(2);g.decoy();g.step(2);g.stormA();g.step(2);g.stormB();g.step(4);
}
test("ordinary moving hostile jammer follows the saved five-tick cadence through a stationary displaced cold checkpoint",()=>{
    const g=radarCheckpointScenario("jammer");let h:Scenario|undefined;
    try{
        g.step(5);const boundary=g.state();
        const result=cold(g,"jammer",5);h=result.copy;
        expect(result.displaced.tick).toBe(10);expect(result.displaced.radar?.nextJammerRefreshTick).toBe(10);
        expect(h.state()).toEqual(boundary);expect(h.state().radar?.nextJammerRefreshTick).toBe(5);
        expect(captureExtensionState(h.game)).toEqual(captureExtensionState(g.game));
        // Both restored engines receive the same real player movement orders.
        g.near();h.near();const crossings:any[]=[];let last=g.state().amberDisabled;
        for(let i=5;i<110;i++){
            if(i===45){g.far();h.far();}
            g.step();h.step();const s=g.state();expect(h.state()).toEqual(s);
            if(s.amberDisabled!==last){crossings.push([s.tick,s.jammer.x,s.amberDisabled,s.radar?.nextJammerRefreshTick]);last=s.amberDisabled;}
        }
        expect(crossings).toEqual([[26,20,true,30],[101,19,false,105]]);
    }finally{g.dispose();h?.dispose();}
},30000);

test("actual simultaneous Lightning Storm orders restore active and pending outages bound to global effects, then reindex safely",()=>{
    const g=radarCheckpointScenario("storms");let h:Scenario|undefined,k:Scenario|undefined;
    try{
        launchStormPrefix(g);const boundary=g.state();
        expect(boundary.effects.map(e=>[e.index,e.kind,e.ownerIndex])).toEqual([[0,"unit-delivery",0],[1,"lightning-storm",0],[2,"lightning-storm",1]]);
        expect(boundary.radar?.outages.map(e=>[e.ownerIndex,e.effectIndex,e.active])).toEqual([[0,1,true],[1,2,false]]);
        expect([boundary.blueDisabled,boundary.amberDisabled]).toEqual([false,true]);
        const initial=cold(g,"storms",5);h=initial.copy;
        expect(initial.displaced.tick).toBe(15);expect(initial.displaced.blueDisabled).toBe(true);
        expect(h.state()).toEqual(boundary);
        expect(captureWorldState(h.game)).toEqual(captureWorldState(g.game));expect(captureExtensionState(h.game)).toEqual(captureExtensionState(g.game));
        const changes:any[]=[];let last=JSON.stringify([boundary.blueDisabled,boundary.amberDisabled]);
        for(let i=10;i<43;i++){
            if(i===22){
                expect(g.state().radar?.outages.map(e=>[e.ownerIndex,e.effectIndex,e.active])).toEqual([[1,1,false]]);
                const second=cold(g,"storms",5);k=second.copy;expect(k.state()).toEqual(g.state());
            }
            g.step();h.step();k?.step();const s=g.state();expect(h.state()).toEqual(s);if(k)expect(k.state()).toEqual(s);
            const pair=[s.blueDisabled,s.amberDisabled],key=JSON.stringify(pair);if(key!==last){changes.push([s.tick,...pair]);last=key;}
            if(s.tick===34)expect(s.radar?.outages.map(e=>[e.ownerIndex,e.effectIndex,e.active])).toEqual([[1,0,false]]);
        }
        expect(changes).toEqual([[13,true,true],[21,false,false]]);
        expect(g.state().effects).toHaveLength(0);expect(g.state().radar?.outages).toEqual([]);
    }finally{g.dispose();h?.dispose();k?.dispose();}
},30000);

test("malformed, wrong-owner, wrong-kind, stale and unresolved radar references fail before any extension mutation; old snapshot absence is safe",()=>{
    const g=radarCheckpointScenario("storms");try{
        launchStormPrefix(g);const saved=decode(g);g.step(5);const baseline=g.state(),current=captureExtensionState(g.game);
        const changes:Array<(s:any)=>void>=[
            s=>s.radarState.version=2,
            s=>s.radarState.nextJammerRefreshTick=-1,
            s=>s.radarState.outages[0].ownerIndex=99,
            s=>s.radarState.outages[0].ownerIndex=1,
            s=>s.radarState.outages[0].effectIndex=999,
            s=>s.radarState.outages[0].effectIndex=0, // active UnitDelivery, not Lightning
            s=>s.radarState.outages[0].affects=["invalid"],
            s=>s.radarState.outages[0].affects=["owner","owner"],
            s=>s.radarState.outages[0].affects=[],
            s=>s.radarState.outages[0].endTick=s.radarState.outages[0].startTick,
            s=>s.radarState.outages.push({...s.radarState.outages[0]}),
            s=>s.radarState.outages[1].effectIndex=1, // same global effect, wrong owner
            s=>s.superWeaponEffectsState.effects[1].status=2,
            s=>delete s.superWeaponEffectsState,
        ];
        for(const change of changes){
            const bad=structuredClone(saved.extensionState);change(bad);
            expect(()=>restoreExtensionState(g.game,bad,{strict:true,superWeaponWorld:g.game})).toThrow(/radar/i);
            expect(g.state()).toEqual(baseline);expect(captureExtensionState(g.game)).toEqual(current);
        }
        // A legacy extension payload has no radar field. Leave the replayed
        // latch/deadline untouched instead of inventing a snapshot value.
        const legacy=structuredClone(current);delete legacy.radarState;
        restoreExtensionState(g.game,legacy,{strict:true,superWeaponWorld:g.game});expect(g.state()).toEqual(baseline);
        g.step(30);const finished=g.state(),finishedExtension=captureExtensionState(g.game);
        expect(()=>restoreExtensionState(g.game,saved.extensionState,{strict:true,superWeaponWorld:g.game})).toThrow(/superweapon effect/i);
        expect(g.state()).toEqual(finished);expect(captureExtensionState(g.game)).toEqual(finishedExtension);
    }finally{g.dispose();}
},30000);

test("canonical capture refuses a dangling active lightning outage instead of silently dropping it",()=>{
    const g=radarCheckpointScenario("storms");try{
        const orphan={owner:g.blue,type:SuperWeaponType.LightningStorm};
        g.worldRadar[NotifySuperWeaponActivate.onActivate](SuperWeaponType.LightningStorm,g.blue,g.game,undefined,undefined,
            {duration:10,deferment:2,affects:"enemies"},orphan);
        expect(()=>captureExtensionState(g.game)).toThrow(/unresolved effect/i);
    }finally{g.dispose();}
});
