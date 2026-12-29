import {playerGroundGarrison} from "./PlayerGroundGarrisonScenario";
import {Replay} from "@/network/gamestate/Replay";
import {captureWorldState} from "@/game/state/WorldStateSnapshot";
import {captureExtensionState} from "@/game/state/ExtensionStateSnapshot";
import {OrderType} from "@/game/order/OrderType";
import {EventType} from "@/game/event/EventType";
type Mode="ordinary"|"special";
export function runMixedGarrisonCrate(mode:Mode) {
    const make=(r?:Replay)=>playerGroundGarrison(mode==="special",r,false,mode),a=make();let c:typeof a|undefined;
    const check=(fn:boolean,s:string)=>{if(!fn)throw Error(s);},same=(a:any,b:any)=>JSON.stringify(a)===JSON.stringify(b);
    try {
        a.begin();a.step(19);const save=new Replay();save.unserialize(a.save());
        const w=save.worldState as any,reg=w.generatedCrates,live=a.view(),row=reg.crates[0];
        check(live.parent&&live.child&&!!live.order,"Missing concrete garrison approach");
        check(reg.version===2&&reg.crates.length===1&&row.powerupData===(mode==="special"?"5000":"460"),"Missing generated payout: "+JSON.stringify(reg));
        c=make(save);c.step(19);check(same(c.view(),live),"Fresh catchup mismatch");
        check(same(captureWorldState(c.game),w),"Fresh snapshot mismatch");check(c.repeat(w)===0,"Extra random draws on repeats");
        const held=c,clone=(v:any)=>JSON.parse(JSON.stringify(v));let refusals=0;
        for(const type of ["crate","garrison","both"]) {
            const bad=clone(w),owner=bad.objects.find((o:any)=>o.id===c!.actor.id),g=owner.traits.find((t:any)=>t.state?.tasks?.[0]?.children?.length),baseline=captureWorldState(c.game),ext=captureExtensionState(c.game);
            bad.players[0].credits+=73;
            if(type!=="garrison"){delete bad.generatedCrates;for(const o of bad.objects)delete o.core.generatedCrateOrigin;}
            if(type!=="crate")g.state.tasks=[];
            let refused=false;try{c.restore(bad);}catch{refused=true;}
            check(refused&&same(baseline,captureWorldState(c.game))&&same(ext,captureExtensionState(c.game)),"Nontransactional "+type);
            refusals++;
        }
        const events=[[] as {tick:number,source:number}[],[] as {tick:number,source:number}[]];const worlds=[a,c];const bank=a.local.credits;let paired=0;
        worlds.forEach((b,i)=>b.game.events.subscribe(EventType.CratePickup,e=>{if(e.player===b.local)events[i].push({tick:b.game.currentTick,source:e.source.id});}));
        const step=()=>{a.step();held.step();paired++;
            check(same(a.view(),held.view())&&same(a.game.crateGeneratorTrait.captureState(),held.game.crateGeneratorTrait.captureState())
                &&a.local.credits===held.local.credits,"Diverged tick "+a.game.currentTick);};
        while(a.game.currentTick<45)step();check(a.entered.length===1&&a.entered[0]===39&&same(a.entered,held.entered),"Entry mismatch");
        for(const b of worlds)b.release();
        while(a.game.currentTick<70)step();
        const exit=[a.actor.tile.rx,a.actor.tile.ry];
        check(a.actor.isSpawned&&held.actor.isSpawned&&a.host.garrisonTrait.getOccupantCount()===0&&events[0].length===0,"Did not leave garrison before commanded pickup");
        const crateTile=a.game.getObjectById(row.objectId).tile,goal=[crateTile.rx,crateTile.ry];
        for(const b of worlds)b.actions.orderUnits([b.actor.id],OrderType.Move,goal[0],goal[1]);
        while(a.game.currentTick<155)step();
        check(same(events[0],events[1])&&events[0].length===1&&events[0][0].source===a.actor.id,"Expected real pickup by the released soldier: "+JSON.stringify(events));
        check(!a.game.world.hasObjectId(row.objectId)&&a.game.crateGeneratorTrait.captureState().crates.length===0,"Crate did not disappear");
        check(a.actor.isSpawned&&held.actor.isSpawned&&a.host.garrisonTrait.getOccupantCount()===0,"Garrison did not release");
        return {mode,paired,refusals,pickups:events[0],entered:a.entered,id:row.objectId,initialData:row.powerupData,
            credits:a.local.credits-bank,exit,goal,after:[a.actor.tile.rx,a.actor.tile.ry],actor:a.actor.id,hash:a.game.getHash(),rng:a.game.prng.captureState().index,
            finalEqual:same(captureWorldState(a.game),captureWorldState(c.game))&&same(captureExtensionState(a.game),captureExtensionState(c.game))};
    }finally{a.dispose();c?.dispose();}
}
