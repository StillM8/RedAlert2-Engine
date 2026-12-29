import assert from "node:assert/strict";
import type { spotlightDistanceCases } from "./AresSpotlightDistanceSkirmish";
type Mode=typeof spotlightDistanceCases[number];
export function assertSpotlightDistance(mode:Mode,r:any){
    const stationaryFound=["default-edge35","default-edge66","explicit-768"].includes(mode);
    const initiallyVisible=["short-5","negative","zero"].includes(mode);
    const configured:Record<string,number|null>={"explicit-768":768,"explicit-767":767,"explicit-1023":1023,"short-5":5,negative:-1,zero:0,stock:null,"fractional-reentry":1100};
    const reach=Object.hasOwn(configured,mode)?configured[mode]:1024;
    assert.equal(r.initial.configured,reach);
    assert.equal(r.initial.facing,0);
    assert.equal(r.initial.trait,mode!=="stock"&&mode!=="off");
    assert.equal(r.initial.found,false);
    assert.equal(r.initial.discoveries,0);
    assert.equal(r.initial.trigger,false);
    assert.equal(r.initial.shrouded,!initiallyVisible);
    assert.equal(r.stationary.discoveries,stationaryFound?1:0);
    assert.equal(r.stationary.found,stationaryFound);
    assert.equal(r.stationary.trigger,stationaryFound);
    assert.equal(r.stationary.shrouded,!stationaryFound&&!initiallyVisible);
    assert.equal(r.event,mode.endsWith("66")?66:35);
    if(mode.endsWith("reentry")){
        assert.deepEqual(r.entered.tile,[26,24]);assert.equal(r.entered.distance,1024);
        assert.equal(r.entered.discoveries,1);assert.equal(r.entered.found,true);
        assert.equal(r.entered.trigger,true);assert.equal(r.entered.shrouded,false);
        assert.equal(r.still.discoveries,1);
        assert.deepEqual(r.exited.tile,[26,22]);assert.equal(r.exited.distance,1536);
        assert.equal(r.exited.found,false);assert.equal(r.exited.discoveries,1);
        assert.deepEqual(r.reentered.tile,[26,24]);assert.equal(r.reentered.found,true);
        assert.equal(r.reentered.discoveries,2);
        assert.equal(r.finds.length,2);
        assert.equal(r.finds[0].source,r.finds[1].source);assert.equal(r.finds[0].enemy,r.finds[1].enemy);
        assert.ok(r.finds[0].tick<r.finds[1].tick);
        if(mode==="fractional-reentry"){
            assert.equal(r.finds[0].distance,1100);
            assert.ok(r.finds[1].distance>1024&&r.finds[1].distance<=1100);
        }else for(const e of r.finds)assert.equal(e.distance,1024);
    }else{
        assert.equal(r.finds.length,stationaryFound?1:0);
        if(stationaryFound){
            assert.equal(r.finds[0].distance,reach);assert.equal(r.finds[0].tick,0);
        }
    }
}
