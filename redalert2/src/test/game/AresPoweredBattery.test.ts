import { expect, test } from "bun:test";
import { IniFile } from "@/data/IniFile";
import { EventType } from "@/game/event/EventType";
import { SuperWeaponStatus as Status } from "@/game/SuperWeapon";
import { Replay } from "@/network/gamestate/Replay";
import { startBranchingCampaign } from "@/test/helpers/BranchingCampaign";

function station(powered: boolean, restored?: Replay, unstoppable = false, second = false) {
    const battle = startBranchingCampaign(restored, undefined, 1, src => src.replace("[Structures]", "[Structures]\n1=Lead,DEPOT,256,18,18,0,None,0,0,1,Lead,0,0,0,0,0"), {
        edition:"none", rulesOverlay:new IniFile(`[DEPOT]
SuperWeapon=Reserve
${second ? "SuperWeapon2=Chiller" : ""}
Power=25
[SuperWeaponTypes]
1=Reserve
${second ? `2=Chiller
[Chiller]
Type=Battery
Battery.Power=-15
Battery.KeepOnline=DEPOT
IsPowered=yes
RechargeTime=.02
SW.InitialReady=yes
SW.FireIntoShroud=yes` : ""}
[Reserve]
Type=Battery
IsPowered=${powered ? "yes" : "no"}
DisableableFromShell=no
RechargeTime=.01
SW.InitialReady=yes
SW.FireIntoShroud=yes
SW.ChargeToDrainRatio=2
SW.Unstoppable=${unstoppable ? "yes" : "no"}
Money.DrainAmount=-2
Money.DrainDelay=3
Battery.Power=40
Battery.Overpower=DEPOT`)});
    const w = () => battle.local.superWeaponsTrait.get("Reserve")!;
    const depot = battle.local.getOwnedObjects().find(o=>o.name==="DEPOT")!;
    const deactivated: number[] = [];
    battle.game.events.subscribe(EventType.AresSuperWeaponDeactivate, e => {
        if (e.owner===battle.local && e.name==="Reserve") deactivated.push(battle.game.currentTick);
    });
    return {...battle, w, deactivated,
        start() { battle.actions.activateSuperWeapon("Reserve", {rx:18,ry:18}); },
        stop() { battle.actions.deactivateSuperWeapon("Reserve"); },
        state() { const p=battle.local.powerTrait; return { status:w().status, timer:w().chargeTicks,
            power:p.debugGetState().power, drain:p.debugGetState().drain, aux:p.getAresAuxiliaryPower(), active:p.isAresBatteryActive(),
            over:p.isAresBatteryOverpowering(depot), cash:battle.local.credits, hash:battle.game.getHash() }; },
    };
}

for (const powered of [false,true]) test(`active ${powered?"powered":"unpowered"} Battery retains its drain phase and shuts down once`,()=>{
    const g=station(powered);
    try {
        const balance=g.local.credits;
        expect(g.state()).toMatchObject({status:Status.Ready,timer:0,power:25,aux:0,active:false,over:false});
        g.start(); g.start(); g.step();
        expect(g.state()).toMatchObject({status:Status.Draining,timer:17,power:65,aux:40,active:true,over:true});
        g.step(2);
        expect(g.local.credits).toBe(balance-2);
        g.step(15);
        expect(g.state()).toMatchObject({status:Status.Charging,timer:9,power:25,aux:0,active:false,over:false,cash:balance-10});
        expect(g.deactivated).toHaveLength(1);
        g.stop(); g.start(); g.step(8);
        expect(g.state()).toMatchObject({status:Status.Charging,timer:1,power:25,aux:0,active:false,cash:balance-10});
        g.step(); expect(g.w().status).toBe(Status.Ready);
        expect(g.deactivated).toHaveLength(1);
    } finally {g.dispose();}
});

test("powered Reserve manual stop spends only the charge used; a repeated stop is inert",()=>{
    const g=station(true);
    try {
        g.start(); g.step(6); expect(g.state()).toMatchObject({status:Status.Draining,timer:12,aux:40});
        g.stop(); g.stop(); g.step();
        expect(g.state()).toMatchObject({status:Status.Charging,timer:2,power:25,aux:0,active:false});
        expect(g.deactivated).toHaveLength(1);
        g.step(2); expect(g.w().status).toBe(Status.Ready);
        g.start(); g.step(); expect(g.state()).toMatchObject({status:Status.Draining,timer:17,aux:40});
    } finally {g.dispose();}
});

test("unstoppable powered Reserve ignores manual stop and still expires",()=>{
    const g=station(true,undefined,true);
    try {
        g.start(); g.step(3); g.stop(); g.step();
        expect(g.state()).toMatchObject({status:Status.Draining,timer:14,aux:40});
        g.step(14); expect(g.state()).toMatchObject({status:Status.Charging,timer:9,power:25,aux:0,over:false});
        expect(g.deactivated).toHaveLength(1);
    } finally {g.dispose();}
});

test("mid-drain cold restore preserves one live contribution, future transactions and expiry",()=>{
    const g=station(true);
    let cold:ReturnType<typeof station>|undefined;
    try {
        g.start(); g.step(5);
        expect(g.state()).toMatchObject({status:Status.Draining,timer:13,power:65,aux:40,active:true});
        const save=new Replay(); save.unserialize(g.checkpoint());
        cold=station(true,save); cold.step(save.finishedTick);
        expect(cold.state()).toEqual(g.state());
        for(let i=0;i<24;i++){g.step();cold.step();expect(cold.state()).toEqual(g.state());}
        expect(g.state()).toMatchObject({status:Status.Ready,timer:0,power:25,aux:0,active:false});
        expect(cold.deactivated).toEqual(g.deactivated); expect(g.deactivated).toHaveLength(1);
    } finally {cold?.dispose();g.dispose();}
});


test("mixed Battery sources retain separate output and drain across a cold save and independent stops",()=>{
    const g=station(true,undefined,false,true);
    let cold:ReturnType<typeof station>|undefined;
    try {
        g.start(); g.actions.activateSuperWeapon("Chiller",{rx:18,ry:18}); g.step(4);
        expect(g.local.powerTrait.captureState()).toMatchObject({
            power:65, drain:15, auxiliaryPower:25, activeAresBatteries:2, activeBatteryNames:["Chiller","Reserve"],
        });
        const save=new Replay();save.unserialize(g.checkpoint());
        cold=station(true,save,false,true);cold.step(save.finishedTick);
        expect(cold.state()).toEqual(g.state());
        for(const battle of [g,cold]){
            battle.stop();battle.step();
            expect(battle.state()).toMatchObject({power:25,drain:15,aux:-15,over:false,active:true});
            expect(battle.local.powerTrait.captureState()).toMatchObject({activeAresBatteries:1,activeBatteryNames:["Chiller"]});
            battle.actions.deactivateSuperWeapon("Chiller");battle.step();
            expect(battle.state()).toMatchObject({power:25,drain:0,aux:0,over:false,active:false});
        }
        expect(cold.state()).toEqual(g.state());
    } finally {cold?.dispose();g.dispose();}
});
