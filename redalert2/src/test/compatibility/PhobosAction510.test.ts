import {test,expect} from "bun:test";
import {campaignRedeployBattle,type RedeployConfig} from "../helpers/PhobosCampaignRedeploy";
import {Replay} from "@/network/gamestate/Replay";
import {captureWorldState,restoreWorldState} from "@/game/state/WorldStateSnapshot";
import {captureExtensionState,restoreExtensionState} from "@/game/state/ExtensionStateSnapshot";
const matrix:[string,RedeployConfig,boolean,boolean,boolean][]=[
    ["Lead enable",{mapFlag:"no",action:1},false,true,true],
    ["Guard negative nonzero enable",{mapFlag:"no",action:-7,actionOwner:"Guard"},false,true,true],
    ["signed maximum enables",{mapFlag:"no",action:2147483647},false,true,true],
    ["signed minimum enables",{mapFlag:"no",action:-2147483648},false,true,true],
    ["Guard disable",{mapFlag:"yes",action:0,actionOwner:"Guard"},true,false,true],
    ["Lead redundant disable",{mapFlag:"no",action:0},false,false,true],
    ["empty operand uses existing zero default",{mapFlag:"yes",action:""},true,false,true],
    ["malformed operand preserves enabled",{mapFlag:"yes",action:"oops"},true,true,true],
    ["out-of-range operand preserves false",{mapFlag:"no",action:2147483648},false,false,true],
    ["stock unknown action untouched",{stock:true,mapFlag:"no",action:1},false,false,false],
    ["NPatch alone unchanged",{stock:true,npatch:true,mapFlag:"yes",legacy:true,action:0},true,true,false],
    ["combined profile with Guard owner",{npatch:true,mapFlag:"yes",action:0,actionOwner:"Guard"},true,false,true],
    ["selected skirmish action unknown",{skirmish:true,legacy:false,action:1},false,false,false],
    ["selected skirmish disable unknown",{skirmish:true,legacy:true,action:0},true,true,false],
    ["ordinary marker without action",{mapFlag:"no",action:1,ordinaryOnly:true,actionOwner:"Guard"},false,false,true],
];
for(const [label,config,initial,enabled,marker] of matrix)test("real timed action510 and ordinary paid move: "+label,()=>{
    const cfg={...config,actionDelay:20},b=campaignRedeployBattle(cfg);try{
        b.step(3);const paid=b.buy(),yard=b.setup();expect(paid.wallet).toBe(500);expect(yard.tick).toBeLessThan(300);
        expect(yard.repacks).toBe(initial);expect(yard.launchRepacks).toBe(initial);expect(yard.actionFlag).toBe(false);
        b.step(305-yard.tick);const after=b.read();expect(after.repacks).toBe(enabled);expect(after.launchRepacks).toBe(initial);
        expect(after.actionFlag).toBe(marker);expect(b.cursor().valid).toBe(enabled);
        const moved=b.moveOut();expect(moved.wallet).toBe(500);expect(moved.paid).toBe(500);expect(moved.health).toBe(500);
        expect(moved.form).toBe(enabled?"PACKER":"HUB");expect(moved.cell).toEqual(enabled?[24,23]:[20,18]);
    }finally{b.dispose();}
},30000);
const cfg:RedeployConfig={mapFlag:"no",action:-7,actionOwner:"Guard",actionDelay:20,secondAction:0,secondOwner:"Lead",secondDelay:40,event510:true};
const project=({morphs,...s}:ReturnType<ReturnType<typeof campaignRedeployBattle>["read"]>)=>s;
function established(b:ReturnType<typeof campaignRedeployBattle>){
    b.step(3);expect(b.read().eventFlag).toBe(true);b.buy();const yard=b.setup();expect(yard.repacks).toBe(false);expect(yard.launchRepacks).toBe(false);
    expect(b.cursor().valid).toBe(false);b.orderMove();b.step(305-yard.tick);const saved=b.read();
    expect(saved.form).toBe("HUB");expect(saved.repacks).toBe(true);expect(saved.launchRepacks).toBe(false);expect(saved.actionFlag).toBe(true);expect(saved.secondFlag).toBe(false);
    return saved;
}
function coldFrom(b:ReturnType<typeof campaignRedeployBattle>,configuration:RedeployConfig=cfg){
    const r=new Replay();r.unserialize(b.snapshot());return campaignRedeployBattle(configuration,r);
}
test("real enable then disable on different trigger houses; event510 comparison unchanged; settled cold valid continuation",()=>{
    const b=campaignRedeployBattle(cfg);let cold:typeof b|undefined,afterDisable:typeof b|undefined;
    try{
        const saved=established(b);cold=coldFrom(b);cold.step(saved.tick);expect(project(cold.read())).toEqual(project(saved));
        for(const x of [b,cold])x.orderMove();
        for(let n=0;n<260;n++){b.step();cold.step();expect(project(cold.read())).toEqual(project(b.read()));}
        expect(b.read().form).toBe("PACKER");expect(b.read().cell).toEqual([24,23]);
        for(const x of [b,cold])x.orderDeploy();
        for(let n=0;n<40;n++){b.step();cold.step();expect(project(cold.read())).toEqual(project(b.read()));}
        const disabled=b.read();expect(disabled.tick).toBe(605);expect(disabled.form).toBe("HUB");expect(disabled.repacks).toBe(false);
        expect(disabled.secondFlag).toBe(true);expect(disabled.launchRepacks).toBe(false);expect(b.cursor().valid).toBe(false);
        afterDisable=coldFrom(b);afterDisable.step(disabled.tick);expect(project(afterDisable.read())).toEqual(project(disabled));
        for(const x of [b,cold,afterDisable])x.orderMove(21,25);
        for(let n=0;n<100;n++){b.step();cold.step();afterDisable.step();expect(project(cold.read())).toEqual(project(b.read()));expect(project(afterDisable.read())).toEqual(project(b.read()));}
        expect(b.read().form).toBe("HUB");expect(b.read().cell).toEqual([24,23]);expect(b.read().paid).toBe(500);expect(b.read().health).toBe(500);
    }finally{b.dispose();cold?.dispose();afterDisable?.dispose();}
},30000);
const mutations:[name:string,mutate:(r:any)=>void][]=[
    ["missing world witness",r=>delete r.worldState.phobosCampaignRedeploy],
    ["missing extension witness",r=>delete r.extensionState.phobosCampaignRedeploy],
    ["coherent forged false bit",r=>{r.worldState.phobosCampaignRedeploy.enabled=false;r.extensionState.phobosCampaignRedeploy.enabled=false;}],
    ["initial mismatch",r=>{r.worldState.phobosCampaignRedeploy.initial=true;r.extensionState.phobosCampaignRedeploy.initial=true;}],
    ["extension-only forged false",r=>r.extensionState.phobosCampaignRedeploy.enabled=false],
    ["malformed bool",r=>r.worldState.phobosCampaignRedeploy.enabled="true"],
    ["unknown key",r=>r.extensionState.phobosCampaignRedeploy.extra=true],
    ["unsupported version",r=>r.worldState.phobosCampaignRedeploy.version=2],
    ["missing entire world checkpoint",r=>delete r.worldState],
    ["missing entire extension checkpoint",r=>delete r.extensionState],
];
for(const [name,mutate] of mutations)test("strict paired snapshot rejects before mutation: "+name,()=>{
    const b=campaignRedeployBattle(cfg);let cold:typeof b|undefined;
    try{
        const saved=established(b),expectedWorld=captureWorldState(b.game),expectedExt=captureExtensionState(b.game);
        const replay=new Replay();replay.unserialize(b.snapshot());mutate(replay);
        if(replay.worldState)(replay.worldState as any).players.find((p:any)=>p.index===b.local.playerListIndex).credits=9999;
        cold=campaignRedeployBattle(cfg,replay);expect(()=>cold!.step(saved.tick)).toThrow(/Phobos campaign redeploy/);
        expect(project(cold.read())).toEqual(project(saved));expect(captureWorldState(cold.game)).toEqual(expectedWorld);expect(captureExtensionState(cold.game)).toEqual(expectedExt);
    }finally{b.dispose();cold?.dispose();}
},30000);
test("pure action-only replay reconstructs dynamic state without persisted pair",()=>{
    const b=campaignRedeployBattle(cfg);let cold:typeof b|undefined;
    try{
        const saved=established(b),r=new Replay();r.unserialize(b.snapshot());delete r.worldState;delete r.extensionState;
        cold=campaignRedeployBattle(cfg,r);cold.step(saved.tick);expect(project(cold.read())).toEqual(project(saved));
    }finally{b.dispose();cold?.dispose();}
},30000);
test("direct strict restorer rejects forged or omitted permissions transactionally; stock rejects presence",()=>{
    const b=campaignRedeployBattle(cfg),stock=campaignRedeployBattle({stock:true});try{
        const saved=established(b),world=captureWorldState(b.game),ext=captureExtensionState(b.game);
        const forgedWorld={...world,phobosCampaignRedeploy:{version:1,initial:false,enabled:false}},forgedExt={...ext,phobosCampaignRedeploy:{version:1,initial:false,enabled:false}};
        expect(()=>restoreWorldState(b.game,forgedWorld,{strict:true})).toThrow(/replayed permission mismatch/);
        expect(()=>restoreExtensionState(b.game,forgedExt,{strict:true})).toThrow(/replayed permission mismatch/);
        expect(captureWorldState(b.game)).toEqual(world);expect(captureExtensionState(b.game)).toEqual(ext);expect(b.read().hash).toBe(saved.hash);
        stock.step(3);stock.buy();stock.setup();const sw=captureWorldState(stock.game),se=captureExtensionState(stock.game);
        expect(()=>restoreWorldState(stock.game,{...sw,phobosCampaignRedeploy:world.phobosCampaignRedeploy},{strict:true})).toThrow(/Incompatible Phobos/);
        expect(()=>restoreExtensionState(stock.game,{...se,phobosCampaignRedeploy:ext.phobosCampaignRedeploy},{strict:true})).toThrow(/Incompatible Phobos/);
        expect(captureWorldState(stock.game)).toEqual(sw);expect(captureExtensionState(stock.game)).toEqual(se);
    }finally{b.dispose();stock.dispose();}
},30000);

test("dynamic bit independently changes canonical hash and both witness snapshots without mutating immutable launch",()=>{
    const b=campaignRedeployBattle(cfg);try{
        const saved=established(b),world=captureWorldState(b.game),ext=captureExtensionState(b.game),beforePrng=b.game.prng.captureState();
        // Isolated state-hash diagnostic on the actual paid settled world:
        // no trigger progress, object or player fields are changed.
        b.game.phobosCampaignRedeploy!.applyOperand(0);
        expect(b.read().repacks).toBe(false);expect(b.read().launchRepacks).toBe(false);expect(b.read().hash).not.toBe(saved.hash);
        expect(captureWorldState(b.game).phobosCampaignRedeploy).toEqual({version:1,initial:false,enabled:false});
        expect(captureExtensionState(b.game).phobosCampaignRedeploy).toEqual({version:1,initial:false,enabled:false});
        expect(b.game.prng.captureState()).toEqual(beforePrng);
        b.game.phobosCampaignRedeploy!.applyOperand(-1);
        expect(project(b.read())).toEqual(project(saved));expect(captureWorldState(b.game)).toEqual(world);expect(captureExtensionState(b.game)).toEqual(ext);
    }finally{b.dispose();}
},30000);
