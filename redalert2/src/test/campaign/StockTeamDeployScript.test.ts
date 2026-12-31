import {expect,test} from "bun:test";
import {deploymentGoal,observeDeployMission,startDeployMission,type DeployMission,type DeployProgram,type DeployScope} from "@/test/helpers/StockTeamDeployScript";
import {StanceType} from "@/game/gameobject/infantry/StanceType";
import {ActionType} from "@/game/action/ActionType";
import {OrderType} from "@/game/order/OrderType";
import { Replay } from "@/network/gamestate/Replay";
import { ReplayTurnManager } from "@/network/gamestate/ReplayTurnManager";
import { ActionFactory } from "@/game/action/ActionFactory";
import { ActionFactoryReg } from "@/game/action/ActionFactoryReg";
import { captureWorldState,restoreWorldState } from "@/game/state/WorldStateSnapshot";
import { captureExtensionState } from "@/game/state/ExtensionStateSnapshot";
const summary=(r:ReturnType<typeof observeDeployMission>)=>({initial:r.initial,
    spawn:r.rows.find(row=>row.actor),move:r.rows.find(row=>row.actor?.tasks.includes("MoveTask")),
    arrived:r.rows.find(row=>row.actor?.pos.join(",")===deploymentGoal.join(",")),
    deployed:r.rows.find(row=>row.actor?.deployed),final:r.rows.at(-1)!,events:r.events,
    manualOrderTick:r.manualOrderTick,attackOrderTick:r.attackOrderTick,records:r.records});
function actualSuccess(program:"deploy"|"manual"){
    const r=observeDeployMission(program),s=summary(r);
    console.log("STOCK_TEAM_DEPLOY_ACTUAL",JSON.stringify({program,...s}));
    expect(s.spawn?.actor).toMatchObject({hasDeployer:true,deployed:false,stance:StanceType.None,defaultWeapon:"WalkProbe",owner:r.local});
    expect(s.move).toBeDefined();expect(s.arrived).toBeDefined();expect(s.deployed).toBeDefined();
    const actor=s.spawn!.actor!,target=s.initial.target;
    expect(s.deployed!.actor).toMatchObject({id:actor.id,hp:actor.hp,stance:StanceType.Deployed,deployed:true,defaultWeapon:"FortifiedProbe",pos:deploymentGoal});
    const deployEvents=s.events.filter(e=>e.type==="deploy");
    expect(deployEvents.length).toBe(1);
    expect(deployEvents[0]).toMatchObject({id:actor.id,kind:"deploy",stance:StanceType.Deployed});
    expect(r.events.filter(e=>e.type==="fire").length).toBeGreaterThan(0);
    expect(r.events.filter(e=>e.type==="fire").every(e=>e.id===actor.id&&e.weapon==="FortifiedProbe"&&e.secondary&&e.deployed)).toBe(true);
    expect(r.events.filter(e=>e.type==="hit").length).toBeGreaterThan(0);
    expect(r.events.filter(e=>e.type==="hit").every(e=>e.id===actor.id&&e.target===target.id&&e.damage>0&&e.secondary&&e.weapon==="FortifiedProbe")).toBe(true);
    expect(r.rows.filter(row=>row.tick<s.deployed!.tick).every(row=>row.target.hp===target.hp&&!row.target.destroyed&&!row.loss&&!row.ended)).toBe(true);
    expect(s.final.target).toMatchObject({id:target.id,hp:0,destroyed:true,inWorld:false});
    expect(s.final.result).toEqual({victory:true,scripted:true,next:"ridge.map"});
    expect(s.final.flag&&s.final.loss).toBe(true);
    expect(s.attackOrderTick).toBeGreaterThanOrEqual(s.deployed!.tick);
    expect(s.records.some(r=>r.type===ActionType.OrderUnits)).toBe(true);
    if(program==="deploy"){
        expect(s.manualOrderTick).toBeNull();
        expect(s.records.filter(r=>r.type===ActionType.OrderUnits).map(r=>r.bytes[0])).toEqual([OrderType.Attack]);
        expect(r.rows.filter(row=>row.tick<s.deployed!.tick).every(row=>!row.flag)).toBe(true);
    }else expect(s.manualOrderTick).toBeGreaterThanOrEqual(s.arrived!.tick);
}
test("authored stock ScriptType9 physically deploys after movement, enabling actual normal attack and real objective victory",()=>actualSuccess("deploy"));
test("existing real recorded player DeploySelected after supported team movement gives the same deployed stance and secondary combat",()=>actualSuccess("manual"));
test("previous supported plain movement and flag run normally but cannot win without real target loss",()=>{
    const r=observeDeployMission("plain","stock",240),s=summary(r);
    console.log("STOCK_TEAM_DEPLOY_PLAIN",JSON.stringify(s));
    expect(s.arrived).toBeDefined();
    expect(s.final.actor).toMatchObject({id:s.spawn!.actor!.id,pos:deploymentGoal,deployed:false,defaultWeapon:"WalkProbe"});
    expect(s.final.flag).toBe(true);expect(s.final.loss).toBe(false);expect(s.final.ended).toBe(false);
    expect(s.final.target.hp).toBe(s.initial.target.hp);
    expect(s.events).toEqual([]);
});
for(const [program,scope] of [["arg","stock"],["tail","stock"],["repeat","stock"],["no-deployer","stock"],["multi","stock"],["malformed-force","stock"],["area","stock"],["morph","stock"],["move-after","stock"],["deploy","legacy"],["deploy","phobos"],["deploy","npatch"],["deploy","multiplayer"]] as [DeployProgram,DeployScope][])test("whole unsupported deploy program held: "+program+"/"+scope,()=>{
    const r=observeDeployMission(program,scope,140),s=summary(r);
    console.log("STOCK_TEAM_DEPLOY_HELD",JSON.stringify({program,scope,...s}));
    expect(s.spawn?.actor).toBeDefined();
    expect(r.rows.every(row=>!row.team.scripts?.length&&!row.actor?.deployed&&!row.flag&&!row.loss&&!row.ended&&row.target.hp===s.initial.target.hp)).toBe(true);
    expect(s.final.actor).toEqual(s.spawn!.actor);expect(s.events).toEqual([]);
});

function pendingDeploy(run:DeployMission) {
    const script=run.read().team.scripts?.[0];
    return !!script&&script.steps[script.pc]?.action===9&&script.lastOrderTick!==null;
}
function advanceUntil(run:DeployMission,test:()=>boolean,limit=150){
    while(!test()&&run.game.currentTick<limit)run.step();expect(test()).toBe(true);
}
function save(run:DeployMission){const record=new Replay();record.unserialize(run.checkpoint(true));return record;}
function history(run:DeployMission){
    const record=new Replay();Object.assign(record,{gameOpts:run.replay.gameOpts,name:run.replay.name,actionRecords:[...run.replay.actionRecords],eventRecords:[...run.replay.eventRecords],hashCheckpoints:[...run.replay.hashCheckpoints]});
    record.finish(run.game.currentTick);const fresh=new Replay();fresh.unserialize(record.serialize());return fresh;
}
test("actual program and ordinary attack repeat and record-only viewer reproduce all committed world/PRNG rows",()=>{
    const live=startDeployMission("deploy"),repeat=startDeployMission("deploy");let viewer:DeployMission|undefined,turns:ReplayTurnManager|undefined;
    try{
        const rows=[live.read()];let attackTick:number|undefined;
        while(!live.read().ended&&live.game.currentTick<430){
            if(attackTick===undefined&&live.read().actor?.deployed&&live.read().actor?.idle){attackTick=live.game.currentTick;live.attack();repeat.attack();}
            live.step();repeat.step();expect(repeat.read()).toEqual(live.read());rows.push(live.read());
        }
        const final=live.read(),record=history(live);
        expect(final.result).toEqual({victory:true,scripted:true,next:"ridge.map"});
        expect(record.gameOpts.stockTeamObjectiveScripts).toBe(true);
        expect(record.worldState).toBeUndefined();expect(record.extensionState).toBeUndefined();
        expect(record.actionRecords.map(r=>[r.tick,r.actionType])).toEqual([[attackTick,ActionType.SelectUnits],[attackTick,ActionType.OrderUnits]]);
        expect(record.actionRecords.filter(r=>r.actionType===ActionType.OrderUnits).map(r=>r.data[0])).toEqual([OrderType.Attack]);
        expect(Array.from(history(repeat).serialize())).toEqual(Array.from(record.serialize()));
        viewer=startDeployMission("deploy","stock",undefined,true);expect(viewer.game.localPlayer).toBeUndefined();
        const factory=new ActionFactory();new ActionFactoryReg().register(factory,viewer.game,undefined);
        turns=new ReplayTurnManager(viewer.game,record,factory);turns.init();expect(viewer.read()).toEqual(rows[0]);
        for(let tick=1;tick<rows.length;tick++){turns.doGameTurn(0);expect(viewer.read()).toEqual(rows[tick]);}
        turns.doGameTurn(0);expect(turns.isFinished()).toBe(true);expect(viewer.read()).toEqual(final);
        console.log("STOCK_TEAM_DEPLOY_REPLAY",JSON.stringify({ticks:final.tick,final,actions:record.actionRecords.map(r=>({tick:r.tick,type:r.actionType,bytes:Array.from(r.data)})),hashes:record.hashCheckpoints}));
    }finally{turns?.dispose();viewer?.dispose();repeat.dispose();live.dispose();}
});
for(const phase of ["before-team","deployed-before-flag","after-deploy"] as const)test("actual strict settled cold continuation "+phase,()=>{
    const live=startDeployMission("deploy");let cold:DeployMission|undefined;
    try{
        if(phase==="before-team")live.step(10);
        else advanceUntil(live,()=>!!live.read().actor?.deployed&&!!live.read().actor?.idle&&(phase==="deployed-before-flag"?!live.read().flag:live.read().flag));
        const boundary=live.read(),record=save(live);
        cold=startDeployMission("deploy","stock",record);cold.step(boundary.tick);
        expect(cold.read()).toEqual(boundary);expect(captureWorldState(cold.game)).toEqual(captureWorldState(live.game));expect(captureExtensionState(cold.game)).toEqual(captureExtensionState(live.game));
        let attack=false,continued=0;
        while(!live.read().ended&&live.game.currentTick<430){
            if(!attack&&live.read().actor?.deployed&&live.read().actor?.idle){attack=true;live.attack();cold.attack();}
            live.step();cold.step();continued++;expect(cold.read()).toEqual(live.read());
        }
        expect(live.read().result).toEqual({victory:true,scripted:true,next:"ridge.map"});
        console.log("STOCK_TEAM_DEPLOY_SETTLED",JSON.stringify({phase,boundary,continued,final:live.read()}));
    }finally{cold?.dispose();live.dispose();}
});
test("exact active autonomous deployment is refused before mutation even if order or script omitted",()=>{
    const live=startDeployMission("deploy");try{
        advanceUntil(live,()=>pendingDeploy(live));const row=live.read(),actor=row.actor!;
        expect(actor.deployed).toBe(false);expect(row.flag).toBe(false);
        const world=captureWorldState(live.game),ext=captureExtensionState(live.game),record=save(live);
        const strict=(s:typeof world)=>restoreWorldState(live.game,s,{strict:true});
        expect(()=>strict(world)).toThrow(/active stock team infantry deployment/);
        const missingScript=structuredClone(world);delete (missingScript as any).teamState.scripts;
        expect(()=>strict(missingScript)).toThrow(/stock team cell script/);
        const missingOrder=structuredClone(world);const object=(missingOrder as any).objects.find((o:any)=>o.id===actor.id);
        const contained=(obj:any):any=>!obj||typeof obj!=="object"?undefined:
            Array.isArray(obj.orders)&&obj.orders.some((o:any)=>o.orderType===OrderType.DeploySelected)?obj:Object.values(obj).map(contained).find(Boolean);
        const order=contained(object);expect(order).toBeDefined();const actualOrders=structuredClone(order.orders);order.orders=[];
        expect(()=>strict(missingOrder)).toThrow(/active stock team infantry deployment/);
        expect(captureWorldState(live.game)).toEqual(world);expect(captureExtensionState(live.game)).toEqual(ext);expect(live.read()).toEqual(row);
        let cold:DeployMission|undefined;try{expect(()=>{cold=startDeployMission("deploy","stock",record);cold.step(row.tick);}).toThrow(/active stock team infantry deployment/);}finally{cold?.dispose();}
        console.log("STOCK_TEAM_DEPLOY_ACTIVE_HELD",JSON.stringify({row,actualOrders}));
    }finally{live.dispose();}
});
for(const order of [OrderType.Stop,OrderType.DeploySelected])test("ordinary real player replacement of pending script order does not falsely advance objective: "+order,()=>{
    const run=startDeployMission("deploy");try{
        advanceUntil(run,()=>pendingDeploy(run));const pending=run.read(),id=pending.actor!.id;
        run.actions.orderUnits([id],order);run.step(70);const final=run.read(),orders=run.replay.actionRecords.filter(r=>r.actionType===ActionType.OrderUnits);
        expect(orders.map(r=>r.data[0])).toEqual([order]);expect(final.actor).toMatchObject({id,hp:pending.actor!.hp,deployed:order===OrderType.DeploySelected});
        expect(run.events.filter(e=>e.type==="deploy")).toHaveLength(order===OrderType.DeploySelected?1:0);
        expect(final.team.scripts).toBeUndefined();expect(final.flag||final.loss||final.ended).toBe(false);expect(final.target.hp).toBe(pending.target.hp);
        console.log("STOCK_TEAM_DEPLOY_INTERRUPTED",JSON.stringify({order,pending,final,records:orders.map(r=>({tick:r.tick,bytes:Array.from(r.data)}))}));
    }finally{run.dispose();}
});
test("actual authored tagged destruction of recruited actor while moving prevents deployment and false objective",()=>{
    const run=startDeployMission("destroy");try{
        const initial=run.read(),rows=[initial];while(run.game.currentTick<150){run.step();rows.push(run.read());}
        const moved=rows.find(r=>r.actor?.tasks.includes("MoveTask")),dead=run.events.find(e=>e.type==="destroy"&&e.id===initial.actor?.id),final=run.read();
        expect(initial.actor).toBeDefined();expect(moved).toBeDefined();expect(dead).toBeDefined();expect(dead!.tick).toBeGreaterThan(moved!.tick);
        expect(final.actor).toBeNull();expect(final.team.scripts).toBeUndefined();expect(rows.every(r=>!r.flag&&!r.loss&&!r.ended&&!r.actor?.deployed)).toBe(true);
        expect(run.events.filter(e=>e.type==="deploy")).toEqual([]);
        console.log("STOCK_TEAM_DEPLOY_ACTOR_LOST",JSON.stringify({initial,moved,dead,final}));
    }finally{run.dispose();}
});
