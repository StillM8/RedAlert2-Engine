import {test,expect} from "bun:test";
import {playerGroundBoarding} from "../helpers/PlayerGroundBoardingScenario";
import {playerGroundGarrison} from "../helpers/PlayerGroundGarrisonScenario";
import {engineerRepairScenario} from "../helpers/PlayerEngineerRepairScenario";
import {neutralCaptureScenario} from "../helpers/PlayerNeutralCaptureScenario";
import {Replay} from "@/network/gamestate/Replay";
import {captureWorldState} from "@/game/state/WorldStateSnapshot";
import {captureExtensionState} from "@/game/state/ExtensionStateSnapshot";
import {OrderType} from "@/game/order/OrderType";
const clone=(v:any)=>JSON.parse(JSON.stringify(v));
const moveRow=(ext:any,id:number)=>ext.moveStates.find((r:any)=>r.objectId===id);
const cases=[
    {label:"transport",type:"player-ground-enter-transport",tick:8,end:51,make:(r?:Replay)=>playerGroundBoarding(false,r,true),
        actor:(g:any)=>g.rider,read:(g:any)=>g.read(),save:(g:any)=>g.snapshot(),done:(g:any)=>{
            expect(g.boarded).toEqual([46]);expect(g.cargoRead().ordinary.heldUnitIds).toEqual([g.rider.id]);
            expect(g.cargoRead().ordinary.loadQueueUnitIds).toEqual([]);}},
    {label:"garrison",type:"player-ground-enter-garrison",tick:35,end:45,make:(r?:Replay)=>playerGroundGarrison(false,r),
        actor:(g:any)=>g.actor,read:(g:any)=>g.view(),save:(g:any)=>g.save(),done:(g:any)=>{
            expect(g.entered).toEqual([39]);expect(g.view().battle.roster.occupantObjectIds).toEqual([g.actor.id]);
            expect(g.view().battle.owner).toBe("Lead");}},
    {label:"engineer repair",type:"player-engineer-repair",tick:35,end:50,make:(r?:Replay)=>engineerRepairScenario(r),
        actor:(g:any)=>g.actor,read:(g:any)=>g.view(),save:(g:any)=>g.save(),done:(g:any)=>{
            expect(g.events).toEqual([39]);expect(g.view().hp).toBe(200);expect(g.view().credits).toBe(10);expect(g.view().present).toBe(false);}},
    {label:"neutral capture",type:"player-neutral-capture",tick:35,end:50,make:(r?:Replay)=>neutralCaptureScenario(r),
        actor:(g:any)=>g.actor,read:(g:any)=>g.view(),save:(g:any)=>g.save(),done:(g:any)=>{
            expect(g.entries).toEqual([39]);expect(g.captures).toEqual([{tick:39,previous:"@@NEUTRAL@@",now:"Lead"}]);
            expect(g.view().captures).toBe(1);expect(g.view().owner).toBe("Lead");expect(g.view().credits).toBe(10);expect(g.view().present).toBe(false);}},
] as const;
for(const c of cases)test("recognized ordinary "+c.label+" uses one exact paired movement witness before either envelope",()=>{
    const a=c.make(),snapshot=(g:any)=>({world:captureWorldState(g.game),ext:captureExtensionState(g.game),view:c.read(g),hash:g.game.getHash()});
    let honest:any,otherMovingHost:any;
    try {
        a.begin();a.step(2);const id=c.actor(a).id,host=a.host.id,old=moveRow(captureExtensionState(a.game),id);
        expect(c.actor(a).unitOrderTrait.getCurrentTask().getDeterministicState().type).toBe(c.type);
        a.step(c.tick-2);const anchor=snapshot(a),current=moveRow(anchor.ext,id),hostRow=moveRow(anchor.ext,host);
        expect(c.actor(a).unitOrderTrait.getCurrentTask().getDeterministicState().type).toBe(c.type);
        expect(old.state.pathIdentity.waypointReservationIndex).toBe(0);
        expect(current.state.pathIdentity.waypointReservationIndex).toBe(-1);
        expect(old.state).not.toEqual(current.state);
        if(c.label==="transport")expect(hostRow.state.moveState).toBe(0);else expect(hostRow).toBeUndefined();
        const sentinel=anchor.world.players.find(p=>p.index!==c.actor(a).owner.playerListIndex&&!a.game.getPlayer(p.index)?.isNeutral)!;
        const saved=c.save(a),makeReplay=()=>{const r=new Replay();r.unserialize(saved);return r;};
        const r=makeReplay();honest=c.make(r);honest.step(c.tick);expect(snapshot(honest)).toEqual(anchor);
        expect(honest.repeat(r.worldState)).toBe(0);expect(snapshot(honest)).toEqual(anchor);
        const mutations:Array<[string,(e:any)=>void]>=[
            ["actual earlier same-task actor movement",e=>moveRow(e,id).state=clone(old.state)],
            ["omitted actor movement",e=>e.moveStates=e.moveStates.filter((m:any)=>m.objectId!==id)],
            ["duplicate exact actor movement",e=>e.moveStates.push(clone(moveRow(e,id)))],
            ["duplicate contradictory actor movement",e=>e.moveStates.push(clone(old))],
            ["omitted movement collection",e=>delete e.moveStates],
        ];
        if(c.label==="transport"){
            // Independent genuine host Move order supplies a valid actual
            // Drive state; no fabricated locomotor/path is necessary.
            otherMovingHost=c.make();otherMovingHost.actions.orderUnits([host],OrderType.Move,28,23);
            otherMovingHost.until(()=>otherMovingHost.host.moveTrait.captureState().moveState===3,100);
            expect(otherMovingHost.host.id).toBe(host);
            const moving=moveRow(captureExtensionState(otherMovingHost.game),host);
            expect(moving.state.moveState).toBe(3);expect(moving.state).not.toEqual(hostRow.state);
            mutations.push(["real different host motion",e=>moveRow(e,host).state=clone(moving.state)],
                ["omitted host movement",e=>e.moveStates=e.moveStates.filter((m:any)=>m.objectId!==host)],
                ["duplicate host movement",e=>e.moveStates.push(clone(moveRow(e,host)))]);
        }
        for(const [label,change] of [...mutations,["omitted entire extension",()=>{}] as [string,(e:any)=>void]]){
            const bad=makeReplay(),e=clone(bad.extensionState),w=clone(bad.worldState);
            change(e);bad.extensionState=label==="omitted entire extension"?undefined:e;
            w.players.find((p:any)=>p.index===sentinel.index).credits+=73;bad.worldState=w;
            const b=c.make(bad);try{
                expect(()=>b.step(c.tick),label).toThrow(label==="omitted entire extension"?
                    /Invalid ordinary approach movement snapshot|Missing Phobos campaign redeploy state/:/Invalid ordinary approach movement snapshot/);
                expect(snapshot(b),label).toEqual(anchor);
            }finally{b.dispose();}
        }
        for(let t=c.tick;t<c.end;t++){a.step();honest.step();expect(snapshot(honest)).toEqual(snapshot(a));}
        c.done(a);c.done(honest);
        console.log("ordinary paired approach",c.label,"actor",id,"host",host,"checkpoint",c.tick,
            "prior",2,"future",c.end,"refused",mutations.length+1,"wallet",sentinel.credits);
    }finally{a.dispose();honest?.dispose();otherMovingHost?.dispose();}
},30000);
