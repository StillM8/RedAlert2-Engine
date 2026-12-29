import assert from "node:assert/strict";
import type {ParadropShrapnelCase,runParadropShrapnel} from "./NpatchParadropShrapnel";

export const paradropShrapnelCases:ParadropShrapnelCase[]=[];
for(const route of ["ParaDrop","AmerParaDrop"] as const)
    for(const stock of [false,true])
        for(const mode of ["direct","area","primary"] as const)
            for(const landed of [false,true])paradropShrapnelCases.push({route,stock,mode,landed});

export function assertParadropShrapnel(cfg:ParadropShrapnelCase,r:ReturnType<typeof runParadropShrapnel>){
    const {subject,peer,anchor,watcher}=r.ids;
    assert.equal(r.spawns.length,1);assert.equal(r.landings.length,1);
    assert.equal(r.landings[0].tick,30);
    assert.equal(r.first.subject?.id,subject);
    assert.equal(r.first.subject?.stance,r.paradropStance);
    assert.equal(r.first.subject?.fall,true);
    assert.ok(r.first.subject!.alt>0);assert.ok(r.first.subject!.occupied&&r.first.subject!.ground);
    assert.equal(r.before.subject?.hp,100);
    assert.equal(r.before.subject?.fall,!cfg.landed);
    assert.equal(r.before.subject?.alt===0,!!cfg.landed);
    assert.equal(r.shots.length,1);
    const shot=r.shots[0];
    assert.equal(shot.source,watcher);assert.equal(shot.weapon,"GameParent");
    assert.equal(r.detonations[0].tick,shot.tick);
    assert.equal(r.detonations[0].source,watcher);
    assert.deepEqual(r.detonations[0].cell,r.before.anchor.cell);
    assert.equal(r.detonations[0].subject.fall,!cfg.landed);
    const root=r.damage.filter(d=>d.weapon==="GameParent");
    assert.equal(root.filter(d=>d.target===anchor).length,1);
    assert.equal(root.find(d=>d.target===anchor)?.amount,5);
    const subjectDamage=r.damage.filter(d=>d.target===subject);
    for(const d of r.damage){
        assert.equal(d.owner,"Amber");
        assert.equal(d.tick,shot.tick);
    }
    if(cfg.mode==="primary"){
        assert.equal(r.children.length,0);
        assert.equal(r.detonations.length,1);
        assert.equal(root.length,3);
        assert.equal(subjectDamage.length,1);
        assert.equal(subjectDamage[0].weapon,"GameParent");
        assert.equal(subjectDamage[0].amount,5);
        assert.equal(subjectDamage[0].unit.fall,!cfg.landed);
        assert.equal(r.after.subject?.hp,95);
        assert.equal(r.after.peer.hp,95);
    }else{
        assert.equal(r.children.length,2);
        assert.equal(root.length,1);
        assert.equal(r.detonations.length,3);
        for(const c of r.children){
            assert.equal(c.child,true);assert.equal(c.owner,"Amber");
            assert.equal(c.tick,shot.tick);assert.equal(c.subject.fall,!cfg.landed);
        }
        assert.equal(r.children.filter(c=>c.target===subject).length,cfg.landed?1:0);
        assert.equal(r.children.filter(c=>c.target===peer).length,1);
        const peerDamage=r.damage.filter(d=>d.target===peer&&d.weapon==="GameChild");
        assert.equal(peerDamage.length,cfg.mode==="direct"?1:2);
        assert.ok(peerDamage.every(d=>d.amount===10&&d.source===null&&!d.unit.fall));
        assert.equal(r.after.peer.hp,cfg.mode==="direct"?90:80);
        assert.equal(r.after.anchor.hp,cfg.mode==="direct"?295:275);
        const count=cfg.landed?(cfg.mode==="direct"?1:2):cfg.stock&&cfg.mode==="area"?2:0;
        assert.equal(subjectDamage.length,count,"actual child damage must exclude currently paradropping infantry under #169");
        assert.ok(subjectDamage.every(d=>d.weapon==="GameChild"&&d.source===null&&d.amount===10&&d.unit.fall===!cfg.landed));
        if(!cfg.landed)assert.ok(subjectDamage.every(d=>d.unit.stance===r.paradropStance&&d.unit.alt>0));
        assert.equal(r.after.subject?.hp,100-count*10);
    }
    assert.equal(r.final.subject?.hp,r.after.subject?.hp);
    assert.equal(r.final.subject?.fall,false);assert.equal(r.final.subject?.alt,0);
    assert.notEqual(r.final.subject?.stance,r.paradropStance);
    assert.ok(r.final.subject?.spawned&&r.final.subject?.occupied&&r.final.subject?.ground);
    assert.equal(r.final.subject?.destroyed,false);
}
