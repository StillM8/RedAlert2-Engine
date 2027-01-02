import { expect, test } from "bun:test";
import { ObjectType } from "@/engine/type/ObjectType";
import { ActionFactory } from "@/game/action/ActionFactory";
import { ActionFactoryReg } from "@/game/action/ActionFactoryReg";
import { Replay } from "@/network/gamestate/Replay";
import { ReplayTurnManager } from "@/network/gamestate/ReplayTurnManager";
import { captureWorldState } from "@/game/state/WorldStateSnapshot";
import { captureExtensionState } from "@/game/state/ExtensionStateSnapshot";
import { startNavalCargo,type NavalCargoVariant } from "@/test/helpers/YrOrdinaryNavalCargoDeathScenario";
const same=(a:any,b:any)=>expect(JSON.stringify(a)).toBe(JSON.stringify(b));
const end=660;
const stepUntil=(run:ReturnType<typeof startNavalCargo>,tick:number,act=true)=>{
    while(run.game.currentTick<tick&&!run.read().ended){if(act)run.act();run.step();}
};
function parseCheckpoint(live:ReturnType<typeof startNavalCargo>){
    const parsed=new Replay();parsed.unserialize(live.checkpoint());return parsed;
}
function result(v:NavalCargoVariant){
    const run=startNavalCargo(v);try{
        const initial=run.read();const rows=[initial];
        while(run.game.currentTick<end&&!run.read().ended){run.act();run.step();rows.push(run.read());}
        return {initial,rows,final:rows.at(-1)!,events:run.events,witness:run.witness,records:run.replay.actionRecords};
    }finally{run.dispose();}
}
function actualDestroy(r:ReturnType<typeof result>,n:number,credited=true){
    const f=r.events.find(e=>e.kind==="ObjectDestroy"&&e.name==="FERRY")!;
    expect(f).toBeDefined();expect(f.hp).toBe(0);
    const lost=r.events.filter(e=>e.kind==="ObjectDestroy"&&e.name==="MECHANIC");
    expect(lost).toHaveLength(n);
    expect(r.final.losses).toEqual([n,1]);expect(r.final.kills).toEqual(credited?[n,1]:[0,0]);
    if(credited){
        expect(f.source).toBe(r.witness[0].source);expect(f.killerOwner).toBe("Guard");
        for(const e of lost){expect([e.tick,e.hp,e.source,e.killerOwner]).toEqual([f.tick,0,f.source,"Guard"]);}
    }
    for(const cargo of lost){
        const before=r.events.find(e=>e.kind==="ObjectUnspawn"&&e.id===cargo.id);
        expect(before).toBeDefined();expect(before!.tick).toBeLessThan(cargo.tick);
        expect(r.events.filter(e=>e.kind==="ObjectSpawn"&&e.id===cargo.id&&e.tick>=before!.tick)).toHaveLength(0);
        expect(r.final.lead.some(o=>o.id===cargo.id)).toBe(false);
    }
}
for(const [kind,tick,at,bank] of [["coast",481,[31,24],350],["preplaced",480,[31,24],500],["armed",481,[31,24],350],["deep",477,[30,22],350]] as const)
test("actual ordinary naval cargo own-cell death "+kind,()=>{
    const r=result({case:kind}),w=r.witness[0];
    expect(r.witness).toHaveLength(1);
    expect([w.tick,w.tile,w.land,w.zone,w.tileZ,w.bridge,w.onBridge,w.ordinary,w.unmodified,w.damage]).toEqual([tick,at,7,2,0,false,false,true,true,300]);
    expect(w.height).toBeGreaterThan(0);expect(w.height).toBeLessThan(208);
    expect(w.occupants).toEqual([r.events.find(e=>e.name==="FERRY"&&e.kind==="ObjectDestroy")!.id]);
    expect(w.occupants[0]).not.toBe(w.cargo[0].id);
    expect(w.hold.loadQueueUnitIds).toEqual([]);expect(w.cargo).toHaveLength(1);
    expect(w.hold.heldUnitIds).toEqual([w.cargo[0].id]);
    expect([w.cargo[0].hp,w.cargo[0].owned,w.cargo[0].spawned,w.cargo[0].world,w.cargo[0].foot,w.cargo[0].idle,w.cargo[0].tasks]).toEqual([50,true,false,false,0,true,[]]);
    expect(w.cargo[0].limbo.inTransport).toBe(true);
    expect(w.near.filter((p:any)=>p[3]>0).length).toBe(kind==="deep"?0:5);
    expect(r.final.bank).toBe(bank);
    const paid=r.events.filter(e=>e.kind==="FactoryProduceUnit"&&e.name==="FERRY");
    if(kind==="preplaced")expect(paid).toHaveLength(0);
    else {expect(paid).toHaveLength(1);expect([paid[0].tick,paid[0].paid,paid[0].price,paid[0].hp]).toEqual([75,true,150,300]);}
    expect(r.events.filter(e=>e.kind==="EnterObject"&&e.name==="FERRY")).toHaveLength(1);
    actualDestroy(r,1);
    expect(r.events.filter(e=>e.kind==="LeaveTransport"&&e.name==="FERRY")).toHaveLength(0);
});
test("normal land death still releases actual live passenger",()=>{
    const r=result({case:"land"}),w=r.witness[0];expect([w.tick,w.tile,w.cargo[0].foot]).toEqual([460,[30,25],1]);
    actualDestroy(r,0);expect(r.final.lead.find(o=>o.name==="MECHANIC")?.hp).toBe(50);
    expect(r.events.filter(e=>e.kind==="LeaveTransport"&&e.name==="FERRY")).toHaveLength(1);
});
test("normal paid manual shore evacuation remains legal",()=>{
    const r=result({case:"unload"});
    expect(r.events.filter(e=>e.kind==="EnterObject"&&e.name==="FERRY")).toHaveLength(1);
    expect(r.events.filter(e=>e.kind==="LeaveTransport"&&e.name==="FERRY")).toHaveLength(1);
    const f=r.final.lead.find(o=>o.name==="FERRY"),cargo=r.final.lead.find(o=>o.name==="MECHANIC");
    expect([f?.hp,f?.cargo,cargo?.hp,cargo?.spawned,cargo?.limbo,r.final.losses,r.final.kills]).toEqual([300,[],50,true,false,[0,0],[0,0]]);
    expect(r.witness).toEqual([]);
});
for(const profile of ["legacy","ra2","mod","mo","npatch","phobos"] as const)
test("unselected content keeps historical actual shore passenger "+profile,()=>{
    const r=result({case:"coast",profile});
    expect(r.witness[0].tile).toEqual([31,24]);actualDestroy(r,0);
    expect(r.final.lead.find(o=>o.name==="MECHANIC")?.hp).toBe(50);
});
for(const kind of ["explicit-survivor","noncanonical-water","special","multiple","passenger-by-size","cargo-metadata"] as const)
test("held ordinary boundary remains existing shore fallback "+kind,()=>{
    const r=result({case:kind});
    expect(r.witness[0].tile).toEqual([31,24]);actualDestroy(r,0);
    expect(r.final.lead.filter(o=>o.name==="MECHANIC").map(o=>o.hp)).toEqual(kind==="multiple"?[50,50]:[50]);
});
test("actual paid explicit Ares initial payload remains held even under stock identity",()=>{
    const r=result({case:"initial-payload"});
    const birth=r.events.find(e=>e.kind==="FactoryProduceUnit"&&e.name==="FERRY")!;
    expect([birth.tick,birth.paid,birth.price]).toEqual([75,true,150]);
    const born=r.rows[76].lead.find(o=>o.name==="MECHANIC")!,ferry=r.rows[76].lead.find(o=>o.name==="FERRY")!;
    expect([born.hp,born.tile,born.spawned,born.owned,born.limbo,born.inTransport]).toEqual([50,[null,null],false,true,true,true]);
    expect(ferry.cargo).toEqual([born.id]);
    expect(r.events.filter(e=>e.kind==="EnterObject"&&e.name==="FERRY")).toHaveLength(0);
    expect(r.events.filter(e=>e.kind==="ObjectUnspawn"&&e.id===born.id)).toHaveLength(0);
    expect([r.witness[0].tick,r.witness[0].tile,r.witness[0].cargo[0].id]).toEqual([481,[31,24],born.id]);
    actualDestroy(r,0);
    expect(r.final.lead.find(o=>o.id===born.id)?.hp).toBe(50);
    expect(r.events.filter(e=>e.kind==="ObjectSpawn"&&e.id===born.id).map(e=>e.tick)).toEqual([481]);
});
test("actual forced uncredited campaign cleanup unchanged",()=>{
    const r=result({case:"forced"});actualDestroy(r,1,false);
    expect(r.witness).toHaveLength(0);expect(r.events.filter(e=>e.kind==="WeaponFire")).toHaveLength(0);
});
for(const v of [{case:"coast"},{case:"deep"},{case:"land"},{case:"unload"},{case:"preplaced"},{case:"armed"},{case:"passenger-by-size"},{case:"cargo-metadata"},{case:"initial-payload"},{case:"coast",profile:"mod"}] as NavalCargoVariant[])
test("actual independently recorded playback equals every row and event "+JSON.stringify(v),()=>{
    const live=startNavalCargo(v);let viewer:ReturnType<typeof startNavalCargo>|undefined,manager:ReplayTurnManager|undefined;
    try{
        const rows=[live.read()];while(live.game.currentTick<end&&!live.read().ended){live.act();live.step();rows.push(live.read());}
        const tape=new Replay();Object.assign(tape,{gameOpts:live.replay.gameOpts,name:live.replay.name,
            actionRecords:[...live.replay.actionRecords],eventRecords:[...live.replay.eventRecords],hashCheckpoints:[...live.replay.hashCheckpoints]});
        tape.finish(live.game.currentTick);const parsed=new Replay();parsed.unserialize(tape.serialize());
        viewer=startNavalCargo(v,undefined,true);const f=new ActionFactory();new ActionFactoryReg().register(f,viewer.game,undefined);
        manager=new ReplayTurnManager(viewer.game,parsed,f);manager.init();same(viewer.read(),rows[0]);
        for(let i=1;i<rows.length;i++){manager.doGameTurn(0);same(viewer.read(),rows[i]);}
        manager.doGameTurn(0);expect(manager.isFinished()).toBe(true);same(viewer.events,live.events);same(viewer.witness,live.witness);
    }finally{manager?.dispose();viewer?.dispose();live.dispose();}
}, v.profile === undefined && ["coast", "preplaced", "armed", "passenger-by-size"].includes(v.case) ? 30_000 : undefined);
for(const [kind,tick] of [["coast",348],["coast",540],["deep",540],["land",540],["unload",540]] as const)
test("existing strict actual settled checkpoint round trip "+kind+" "+tick,()=>{
    const v={case:kind},live=startNavalCargo(v);let cold:ReturnType<typeof startNavalCargo>|undefined;
    try{
        stepUntil(live,tick);const before=live.read(),world=captureWorldState(live.game),extension=captureExtensionState(live.game);
        const tape=parseCheckpoint(live);cold=startNavalCargo(v,tape);stepUntil(cold,tick,false);
        same(cold.read(),before);same(captureWorldState(cold.game),world);same(captureExtensionState(cold.game),extension);
        while(live.game.currentTick<end&&!live.read().ended){live.act();cold.act();live.step();cold.step();same(cold.read(),live.read());}
    }finally{cold?.dispose();live.dispose();}
});
test("actual moving loaded ordinary hover transport keeps strict unsupported checkpoint refusal",()=>{
    const v={case:"coast"} as const,live=startNavalCargo(v);let cold:ReturnType<typeof startNavalCargo>|undefined;
    try{
        stepUntil(live,420);const before=live.read();
        const carrier=before.lead.find(o=>o.name==="FERRY")!,rider=before.lead.find(o=>o.name==="MECHANIC")!;
        expect(carrier.tasks).toEqual(["MoveTask"]);expect(carrier.cargo).toEqual([rider.id]);expect(rider.inTransport).toBe(true);
        const tape=parseCheckpoint(live);
        expect(()=>{cold=startNavalCargo(v,tape);stepUntil(cold,420,false);}).toThrow(/Cannot restore unit order task unclassified-plain-move/);
        same(live.read(),before);
    }finally{cold?.dispose();live.dispose();}
});
