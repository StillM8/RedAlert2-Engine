import assert from "node:assert/strict";
import {DeathType} from "@/game/gameobject/common/DeathType";
import type {TemporalExperienceCase,runTemporalExperience} from "./NpatchTemporalExperience";

export const temporalExperienceCases:TemporalExperienceCase[]=[
    {relation:"own",stop:true},
    {relation:"ally",stop:true},
    {relation:"enemy",stop:true},
    {relation:"own",stock:true,stop:true},
    {relation:"ally",stock:true,stop:true},
    {relation:"enemy",stock:true,stop:true},
    {relation:"own",secondSource:true,stop:true},
    {relation:"ally",secondSource:true,stop:true},
    {relation:"enemy",secondSource:true,stop:true},
    {relation:"enemy",secondSource:true,stock:true,stop:true},
    {relation:"own"},
    {relation:"enemy"},
];

type Result=ReturnType<typeof runTemporalExperience>;

export function assertTemporalExperience(cfg:TemporalExperienceCase,r:Result) {
    const friendly=cfg.relation!=="enemy",owner=cfg.relation==="ally"?"Azure":cfg.relation==="own"?"Blue":"Amber";
    const ids=r.initial.sourceIds,targets=r.initial.targetIds,zero=ids.map(()=>({level:0,xp:0}));
    assert.equal(r.friendly,friendly);
    assert.equal(ids.length,cfg.secondSource?2:1);
    assert.deepEqual(r.initial.owners,[owner,"Amber"]);
    assert.deepEqual(r.initial.hp,[300,300]);
    assert.deepEqual(r.initial.xp,zero);
    assert.deepEqual(r.initial.score,r.initial.score.map(p=>({name:p.name,points:0,kills:0,losses:0})));
    const hold=(s:Result["hold"],target:number,eraseTicks:number,state:Result["initial"])=>{
        assert.equal(s.hp,300);
        assert.equal(s.warped,true);
        assert.equal(s.invulnerable,true);
        assert.deepEqual(s.temporal.attackerIds,ids);
        assert.equal(s.temporal.eraseTicks,eraseTicks);
        for(const source of s.sources){
            assert.equal(source.targetId,target);
            assert.equal(source.weaponName,"PhaseShot");
        }
        assert.deepEqual(s.xp,state.xp);
        assert.deepEqual(s.score,state.score);
    };
    hold(r.hold,targets[0],3000,r.initial);
    hold(r.progress,targets[0],3000-300*ids.length,r.initial);
    let eraseStart=r.hold.tick;
    const releases=[r.release,r.reacquire];
    if(cfg.stop){
        assert(r.release&&r.reacquire);
        assert.equal(r.release.hp,300);
        assert.equal(r.release.warped,false);
        assert.equal(r.release.invulnerable,false);
        assert.deepEqual(r.release.temporal.attackerIds,[]);
        assert.equal(r.release.temporal.eraseTicks,null);
        assert(r.release.sources.every(s=>s.targetId===null&&s.weaponName===null));
        assert.deepEqual(r.release.xp,zero);
        assert.deepEqual(r.release.score,r.initial.score);
        hold(r.reacquire,targets[0],3000,r.initial);
        eraseStart=r.reacquire.tick;
    }else assert.deepEqual(releases,[undefined,undefined]);
    const award=(previous:Result["initial"]["xp"],source:number,eligible:boolean)=>{
        const next=previous.map(s=>({...s})),idx=ids.indexOf(source);
        assert(idx>=0);
        if(eligible){
            // Authored target cost 121 and source promotion threshold 101.
            next[idx].level++;
            next[idx].xp+=20;
        }
        return next;
    };
    const score=(n:number)=>r.initial.score.map(p=>({name:p.name,
        points:p.name==="Blue"?(friendly?n-1:n)*17:0,
        kills:p.name==="Blue"?n:0,
        losses:(p.name===owner?1:0)+(n===2&&p.name==="Amber"?1:0)}));
    assert.deepEqual(r.deaths.map(e=>e.target),targets);
    assert.deepEqual(r.unspawns,r.deaths.map(e=>({tick:e.tick,target:e.target})));
    for(const [i,e] of r.deaths.entries()){
        assert.equal(e.owner,i===0?owner:"Amber");
        assert.equal(e.player,"Blue");
        assert.equal(e.weapon,"PhaseShot");
        assert.equal(e.temporal,true);
        assert.equal(e.temporalDeath,true);
        assert.equal(e.deathType,DeathType.Temporal);
        assert.equal(e.hp,0);
        assert(ids.includes(e.source));
        assert.equal(e.tick,(i===0?eraseStart:r.secondHold.tick)+3000/(100*ids.length)-1);
        assert.deepEqual(e.score,score(i+1));
    }
    const first=award(zero,r.deaths[0].source,!friendly),last=award(first,r.deaths[1].source,true);
    assert.deepEqual(r.deaths[0].xp,first);
    assert.deepEqual(r.deaths[1].xp,last);
    assert.deepEqual(r.first.xp,first);
    assert.deepEqual(r.last.xp,last);
    assert.deepEqual(r.first.score,score(1));
    assert.deepEqual(r.last.score,score(2));
    hold(r.secondHold,targets[1],3000,{...r.initial,xp:first,score:score(1)});
    assert.equal(r.first.removed,true);
    assert.equal(r.last.removed,true);
    for(const s of [...r.first.sources,...r.last.sources]){
        assert.equal(s.targetId,null);
        assert.equal(s.weaponName,null);
    }
    const promotions=r.deaths.flatMap((e,i)=>i===0&&friendly?[]:[{tick:e.tick,source:e.source,level:e.xp[ids.indexOf(e.source)].level}]);
    assert.deepEqual(r.promotions,promotions);
    const launchTicks=[r.hold.tick-1,...(r.reacquire?[r.reacquire.tick-1]:[]),r.secondHold.tick-1];
    assert.deepEqual(r.fires,launchTicks.flatMap(tick=>ids.map(source=>({tick,source,name:"PhaseShot"}))));
    assert(r.hashes.length>50);
}
