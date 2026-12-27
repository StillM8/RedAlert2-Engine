import assert from "node:assert/strict";
import type { spotlightTurretCases } from "./AresSpotlightTurretSkirmish";
type Mode=typeof spotlightTurretCases[number];
export function assertSpotlightTurret(mode:Mode,r:any){
    const hullOnly=mode==="no-turret"||mode==="body-no-turret",eastOnly=mode==="turret-east-only66";
    const disabled=mode==="disabled",turnsBeam=mode==="turret"||eastOnly||hullOnly;
    assert.equal(r.initial.hull,0);
    assert.equal(r.initial.turret,hullOnly?null:0);
    assert.equal(r.initial.trait,!disabled);
    assert.equal(r.initial.attached,mode==="body"||mode==="body-no-turret"||mode==="default-body"?"body":"turret");
    assert.equal(r.initial.trigger,false);
    assert.deepEqual(r.stationary.found,disabled||eastOnly?[]:["NORTH"]);
    assert.deepEqual(r.stationary.discoveries,disabled||eastOnly?[]:["NORTH"]);
    assert.equal(r.stationary.trigger,!disabled&&!eastOnly);
    for(const snapshot of [r.initial,r.stationary,r.turnedEast,r.turnedNorth].filter(Boolean)){
        assert.deepEqual(snapshot.tile,[26,28]); // actual attack orders never moved hull cell
    }
    assert.equal(r.turnedEast.hull,hullOnly?270:0);
    assert.equal(r.turnedEast.turret,hullOnly?null:270);
    assert.equal(r.turnedEast.eastHp,970); // genuine attack, including the light-disabled stock control
    assert.deepEqual(r.turnedEast.found,disabled?[]:turnsBeam?["EAST"]:["NORTH"]);
    assert.deepEqual(r.turnedEast.discoveries,disabled?[]:eastOnly?["EAST"]:turnsBeam?["NORTH","EAST"]:["NORTH"]);
    assert.equal(r.turnedEast.trigger,!disabled);
    if(eastOnly){
        assert.equal(r.turnedNorth,undefined);
        assert.equal(r.finds.length,1);
        assert.equal(r.finds[0].enemy,"EAST");
        assert.equal(r.finds[0].hull,0);
        assert.ok(r.finds[0].turret>270&&r.finds[0].turret<360);
        return;
    }
    assert.equal(r.turnedNorth.hull,0);
    assert.equal(r.turnedNorth.turret,hullOnly?null:0);
    assert.equal(r.turnedNorth.northHp,980);
    assert.deepEqual(r.turnedNorth.found,disabled?[]:["NORTH"]);
    assert.deepEqual(r.turnedNorth.discoveries,disabled?[]:turnsBeam?["NORTH","EAST","NORTH"]:["NORTH"]);
    assert.deepEqual(r.finds.map((e:any)=>e.enemy),r.turnedNorth.discoveries);
    if(turnsBeam){
        assert.ok(r.finds[0].tick<r.finds[1].tick&&r.finds[1].tick<r.finds[2].tick);
        const turn=r.finds[1],back=r.finds[2];
        if(hullOnly){
            assert.equal(turn.turret,null);assert.ok(turn.hull>270&&turn.hull<360);
            assert.equal(back.turret,null);assert.ok(back.hull>270&&back.hull<360);
        }else{
            assert.equal(turn.hull,0);assert.equal(back.hull,0);
            assert.ok(turn.turret>270&&turn.turret<360);assert.ok(back.turret>270&&back.turret<360);
        }
    }
}
