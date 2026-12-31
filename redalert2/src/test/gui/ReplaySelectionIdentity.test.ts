import { expect,test,spyOn } from "bun:test";
import { ReplaySelScreen } from "@/gui/screen/replay/ReplaySelScreen";
import { Engine } from "@/engine/Engine";
import { Replay } from "@/network/gamestate/Replay";
import { CompositeDisposable } from "@/util/disposable/CompositeDisposable";
import { version as appVersion } from "@/version";
import { blockedExitIdentityBefore, blockedExitIdentityAfter } from "../helpers/BlockedInfantryExitIdentity";
import { powerWeaponIdentityAfter, powerWeaponIncompatibleIdentities } from "../helpers/PowerWeaponIdentity";
import { temporalWarpPowerIdentityAfter, temporalWarpPowerIncompatibleIdentities } from "../helpers/TemporalWarpPowerIdentity";
import { aresSimpleDeployDirIdentityAfter, aresSimpleDeployDirIncompatibleIdentities } from "../helpers/AresSimpleDeployDirIdentity";
import { b87BulkIdentityCases } from "../helpers/B87BulkCompatibilityIdentity";
import { b88BulkIdentityCases } from "../helpers/B88BulkCompatibilityIdentity";
import { b89BulkIdentityCases } from "../helpers/B89BulkCompatibilityIdentity";
import { b90BulkIdentityCases } from "../helpers/B90BulkCompatibilityIdentity";
import { aresCrewLeaveRubbleIdentityCases } from "../helpers/AresCrewLeaveRubbleIdentity";
import { b90MergedIdentityCases } from "../helpers/B90MergedCompatibilityIdentity";
import { b91BulkIdentityCases } from "../helpers/B91BulkCompatibilityIdentity";
import { ordinaryPaidUnderwaterIdentityCases } from "../helpers/OrdinaryPaidUnderwaterIdentity";
import { b91UnderwaterUnionIdentityCases } from "../helpers/B91UnderwaterUnionIdentity";
import { b91ShipPaidUnionIdentityCases } from "../helpers/B91ShipPaidUnionIdentity";
import { ordinaryAiConyardPackIdentityCases } from "../helpers/OrdinaryAiConyardPackIdentity";
import { stockTeamTransportIdentityCases } from "../helpers/StockTeamTransportIdentity";
import { stockTeamInfantryDeployIdentityCases } from "../helpers/StockTeamInfantryDeployIdentity";
import { stockTeamWaypointLoopIdentityCases } from "../helpers/StockTeamWaypointLoopIdentity";
import { stockTeamTimedGuardIdentityCases } from "../helpers/StockTeamTimedGuardIdentity";
import { b95CrateShipUnionIdentityCases } from "../helpers/B95CrateShipUnionIdentity";

const shell="shell-identity",prepared="prepared-identity",version="fixture-version";
const opts={mapName:"map.map",mapTitle:"Map",mapDigest:"aabbccdd",humanPlayers:[{name:"Player",countryId:0}],aiPlayers:[{difficulty:2}]};
const create=(marked:boolean,hash:string,extra:any={})=>{
    const r=new Replay();r.engineVersion=version;r.modHash=hash;r.gameOpts={...opts,...(marked?{offlineSkirmishContentIdentity:"prepared-v1"}:{}),...extra};
    r.gameId="0";r.gameTimestamp=42;r.name="Replay";r.finish(8);return r;
};
function selector(r:Replay,read?:()=>Promise<Replay>){
    const entry={id:"one",name:"One"},errors:string[]=[],dialogs:string[]=[],routes:any[]=[];
    const scr:any=Object.create(ReplaySelScreen.prototype);
    Object.assign(scr,{engineVersion:version,engineModHash:shell,availableReplays:[entry],selectedReplay:entry,disposables:new CompositeDisposable(),
        strings:{get:(k:string)=>k},errorHandler:{handle:(_e:any,m:string)=>errors.push(m)},messageBoxApi:{show:(m:string)=>dialogs.push(m),destroy(){}},
        replayManager:{loadSerializedReplay:async()=>r.serialize(),loadReplay:read??(async()=>{const x=new Replay();x.unserialize(r.serialize());return x;})},
        rootController:{goToScreen:(_s:any,p:any)=>routes.push(p)},controller:{setMainComponent(){},hideSidebarButtons:async()=>{}}
    });
    return {scr,entry,errors,dialogs,routes};
}
async function withIdentity(identity:string,body:(calls:()=>number)=>Promise<void>){
    let calls=0;const spy=spyOn(Engine,"prepareCampaignReplayContentIdentity").mockImplementation(async()=>{calls++;return identity;});
    try{await body(()=>calls);}finally{spy.mockRestore();}
}
test("a cold selected skirmish recording uses its exact prepared graph, not shell identity",async()=>{
    await withIdentity(prepared,async calls=>{
        const f=selector(create(true,prepared));await f.scr.loadSelectedReplay();
        expect(f.routes).toHaveLength(1);expect(f.routes[0].replay.modHash).toBe(prepared);
        expect(calls()).toBe(1);expect(f.dialogs).toEqual([]);expect(f.errors).toEqual([]);
    });
});
test("new marked recording cannot fall back to a matching shell when the graph changed",async()=>{
    await withIdentity("different",async calls=>{
        for(const id of [prepared,shell]){
            const f=selector(create(true,id));await f.scr.loadSelectedReplay();
            expect(f.routes).toHaveLength(0);expect(f.dialogs).toEqual(["GUI:ReplayModMismatch"]);
        }
        expect(calls()).toBe(2);
    });
});
test("marked same-version replays from before ordinary blocked infantry retry are fenced",async()=>{
    await withIdentity(blockedExitIdentityAfter,async calls=>{
        for(const matching of [false,true]){
            const identity=matching?blockedExitIdentityAfter:blockedExitIdentityBefore;
            const r=create(true,identity);r.engineVersion=appVersion;
            const f=selector(r);f.scr.engineVersion=appVersion;
            expect(await new Replay().parseHeader(r.serialize())).toMatchObject({engineVersion:appVersion,modHash:identity});
            await f.scr.loadSelectedReplay();
            expect(f.routes).toHaveLength(matching?1:0);
            expect(f.dialogs).toEqual(matching?[]:["GUI:ReplayModMismatch"]);
            expect(f.errors).toEqual([]);
            if(matching)expect(f.routes[0].replay.modHash).toBe(blockedExitIdentityAfter);
        }
        expect(calls()).toBe(2);
    });
});
test("marked same-version replays missing any power or weapon revision cannot enter the current prepared match",async()=>{
    await withIdentity(powerWeaponIdentityAfter,async calls=>{
        for(const identity of [...powerWeaponIncompatibleIdentities,powerWeaponIdentityAfter]){
            const matching=identity===powerWeaponIdentityAfter;
            const r=create(true,identity);r.engineVersion=appVersion;
            const f=selector(r);f.scr.engineVersion=appVersion;
            expect(await new Replay().parseHeader(r.serialize())).toMatchObject({engineVersion:appVersion,modHash:identity});
            await f.scr.loadSelectedReplay();
            expect(f.routes).toHaveLength(matching?1:0);
            expect(f.dialogs).toEqual(matching?[]:["GUI:ReplayModMismatch"]);
            expect(f.errors).toEqual([]);
            if(matching)expect(f.routes[0].replay.modHash).toBe(powerWeaponIdentityAfter);
        }
        expect(calls()).toBe(6);
    });
});
test("marked same-version replays missing any power, weapon or temporal warp revision cannot enter the current prepared match",async()=>{
    await withIdentity(temporalWarpPowerIdentityAfter,async calls=>{
        for(const identity of [...temporalWarpPowerIncompatibleIdentities,temporalWarpPowerIdentityAfter]){
            const matching=identity===temporalWarpPowerIdentityAfter;
            const r=create(true,identity);r.engineVersion=appVersion;
            const f=selector(r);f.scr.engineVersion=appVersion;
            expect(await new Replay().parseHeader(r.serialize())).toMatchObject({engineVersion:appVersion,modHash:identity});
            await f.scr.loadSelectedReplay();
            expect(f.routes).toHaveLength(matching?1:0);
            expect(f.dialogs).toEqual(matching?[]:["GUI:ReplayModMismatch"]);
            expect(f.errors).toEqual([]);
            if(matching)expect(f.routes[0].replay.modHash).toBe(temporalWarpPowerIdentityAfter);
        }
        expect(calls()).toBe(6);
    });
});

test("marked same-version replays missing Ares simple tracked deploy direction revision cannot enter the current prepared match",async()=>{
    await withIdentity(aresSimpleDeployDirIdentityAfter,async calls=>{
        for(const identity of [...aresSimpleDeployDirIncompatibleIdentities,aresSimpleDeployDirIdentityAfter]){
            const matching=identity===aresSimpleDeployDirIdentityAfter;
            const r=create(true,identity);r.engineVersion=appVersion;
            const f=selector(r);f.scr.engineVersion=appVersion;
            expect(await new Replay().parseHeader(r.serialize())).toMatchObject({engineVersion:appVersion,modHash:identity});
            await f.scr.loadSelectedReplay();
            expect(f.routes).toHaveLength(matching?1:0);
            expect(f.dialogs).toEqual(matching?[]:["GUI:ReplayModMismatch"]);
            expect(f.errors).toEqual([]);
            if(matching)expect(f.routes[0].replay.modHash).toBe(aresSimpleDeployDirIdentityAfter);
        }
        expect(calls()).toBe(8);
    });
});
test("marked same-version replays missing B87 behavior revisions cannot enter the current prepared match",async()=>{
    for (const { current, incompatible } of b87BulkIdentityCases) await withIdentity(current,async calls=>{
        for(const identity of [...incompatible,current]){
            const matching=identity===current;
            const r=create(true,identity);r.engineVersion=appVersion;
            const f=selector(r);f.scr.engineVersion=appVersion;
            expect(await new Replay().parseHeader(r.serialize())).toMatchObject({engineVersion:appVersion,modHash:identity});
            await f.scr.loadSelectedReplay();
            expect(f.routes).toHaveLength(matching?1:0);
            expect(f.dialogs).toEqual(matching?[]:["GUI:ReplayModMismatch"]);
            expect(f.errors).toEqual([]);
            if(matching)expect(f.routes[0].replay.modHash).toBe(current);
        }
        expect(calls()).toBe(incompatible.length+1);
    });
});

test("marked same-version replays missing B88 behavior revisions cannot enter the current prepared match",async()=>{
    for (const { current, incompatible } of b88BulkIdentityCases) await withIdentity(current,async calls=>{
        for(const identity of [...incompatible,current]){
            const matching=identity===current;
            const r=create(true,identity);r.engineVersion=appVersion;
            const f=selector(r);f.scr.engineVersion=appVersion;
            expect(await new Replay().parseHeader(r.serialize())).toMatchObject({engineVersion:appVersion,modHash:identity});
            await f.scr.loadSelectedReplay();
            expect(f.routes).toHaveLength(matching?1:0);
            expect(f.dialogs).toEqual(matching?[]:["GUI:ReplayModMismatch"]);
            expect(f.errors).toEqual([]);
            if(matching)expect(f.routes[0].replay.modHash).toBe(current);
        }
        expect(calls()).toBe(incompatible.length+1);
    });
});
test("marked same-version replays with the old or omitted Ares crew rubble scope cannot enter the current prepared match",async()=>{
    for (const { current, incompatible } of aresCrewLeaveRubbleIdentityCases) await withIdentity(current,async calls=>{
        for(const identity of [...incompatible,current]){
            const matching=identity===current;
            const r=create(true,identity);r.engineVersion=appVersion;
            const f=selector(r);f.scr.engineVersion=appVersion;
            expect(await new Replay().parseHeader(r.serialize())).toMatchObject({engineVersion:appVersion,modHash:identity});
            await f.scr.loadSelectedReplay();
            expect(f.routes).toHaveLength(matching?1:0);
            expect(f.dialogs).toEqual(matching?[]:["GUI:ReplayModMismatch"]);
            expect(f.errors).toEqual([]);
            if(matching)expect(f.routes[0].replay.modHash).toBe(current);
        }
        expect(calls()).toBe(incompatible.length+1);
    });
});

test("marked same-version replays with either pre-merge stream or omitted merged marker cannot enter the current prepared match",async()=>{
    for (const { current, incompatible } of b90MergedIdentityCases) await withIdentity(current,async calls=>{
        for(const identity of [...incompatible,current]){
            const matching=identity===current;
            const r=create(true,identity);r.engineVersion=appVersion;
            const f=selector(r);f.scr.engineVersion=appVersion;
            expect(await new Replay().parseHeader(r.serialize())).toMatchObject({engineVersion:appVersion,modHash:identity});
            await f.scr.loadSelectedReplay();
            expect(f.routes).toHaveLength(matching?1:0);
            expect(f.dialogs).toEqual(matching?[]:["GUI:ReplayModMismatch"]);
            expect(f.errors).toEqual([]);
            if(matching)expect(f.routes[0].replay.modHash).toBe(current);
        }
        expect(calls()).toBe(incompatible.length+1);
    });
});

test("marked same-version replays missing B89 behavior revisions cannot enter the current prepared match",async()=>{
    for (const { current, incompatible } of b89BulkIdentityCases) await withIdentity(current,async calls=>{
        for(const identity of [...incompatible,current]){
            const matching=identity===current;
            const r=create(true,identity);r.engineVersion=appVersion;
            const f=selector(r);f.scr.engineVersion=appVersion;
            expect(await new Replay().parseHeader(r.serialize())).toMatchObject({engineVersion:appVersion,modHash:identity});
            await f.scr.loadSelectedReplay();
            expect(f.routes).toHaveLength(matching?1:0);
            expect(f.dialogs).toEqual(matching?[]:["GUI:ReplayModMismatch"]);
            expect(f.errors).toEqual([]);
            if(matching)expect(f.routes[0].replay.modHash).toBe(current);
        }
        expect(calls()).toBe(incompatible.length+1);
    });
});

test("marked same-version replays missing B90 behavior revisions cannot enter the current prepared match",async()=>{
    for (const { current, incompatible } of b90BulkIdentityCases) await withIdentity(current,async calls=>{
        for(const identity of [...incompatible,current]){
            const matching=identity===current;
            const r=create(true,identity);r.engineVersion=appVersion;
            const f=selector(r);f.scr.engineVersion=appVersion;
            expect(await new Replay().parseHeader(r.serialize())).toMatchObject({engineVersion:appVersion,modHash:identity});
            await f.scr.loadSelectedReplay();
            expect(f.routes).toHaveLength(matching?1:0);
            expect(f.dialogs).toEqual(matching?[]:["GUI:ReplayModMismatch"]);
            expect(f.errors).toEqual([]);
            if(matching)expect(f.routes[0].replay.modHash).toBe(current);
        }
        expect(calls()).toBe(incompatible.length+1);
    });
});

test("marked same-version replays with the older or omitted ordinary paid naval placement revision cannot enter the current prepared match",async()=>{
    for (const { current, incompatible } of ordinaryPaidUnderwaterIdentityCases) await withIdentity(current,async calls=>{
        for(const identity of [...incompatible,current]){
            const matching=identity===current;
            const r=create(true,identity);r.engineVersion=appVersion;
            const wire=r.serialize();const f=selector(r);f.scr.engineVersion=appVersion;
            expect(await new Replay().parseHeader(r.serialize())).toMatchObject({engineVersion:appVersion,modHash:identity});
            await f.scr.loadSelectedReplay();
            expect(f.routes).toHaveLength(matching?1:0);
            expect(f.dialogs).toEqual(matching?[]:["GUI:ReplayModMismatch"]);
            expect(f.errors).toEqual([]);
            if(matching)expect(f.routes[0].replay.modHash).toBe(current);
            expect(r.serialize()).toBe(wire);
        }
        expect(calls()).toBe(incompatible.length+1);
    });
});


test("marked same-version replays with either parent or an omitted combined compatibility marker cannot enter the current prepared match",async()=>{
    for (const { current, incompatible } of [...b91UnderwaterUnionIdentityCases, ...b91ShipPaidUnionIdentityCases, ...b95CrateShipUnionIdentityCases, ...ordinaryAiConyardPackIdentityCases, ...stockTeamTransportIdentityCases, ...stockTeamInfantryDeployIdentityCases, ...stockTeamWaypointLoopIdentityCases, ...stockTeamTimedGuardIdentityCases]) await withIdentity(current,async calls=>{
        for(const identity of [...incompatible,current]){
            const matching=identity===current;
            const r=create(true,identity);r.engineVersion=appVersion;
            const wire=r.serialize();const f=selector(r);f.scr.engineVersion=appVersion;
            expect(await new Replay().parseHeader(r.serialize())).toMatchObject({engineVersion:appVersion,modHash:identity});
            await f.scr.loadSelectedReplay();
            expect(f.routes).toHaveLength(matching?1:0);
            expect(f.dialogs).toEqual(matching?[]:["GUI:ReplayModMismatch"]);
            expect(f.errors).toEqual([]);
            if(matching)expect(f.routes[0].replay.modHash).toBe(current);
            expect(r.serialize()).toBe(wire);
        }
        expect(calls()).toBe(incompatible.length+1);
    });
});

test("marked same-version replays missing B91 behavior revisions cannot enter the current prepared match",async()=>{
    for (const { current, incompatible } of b91BulkIdentityCases) await withIdentity(current,async calls=>{
        for(const identity of [...incompatible,current]){
            const matching=identity===current;
            const r=create(true,identity);r.engineVersion=appVersion;
            const f=selector(r);f.scr.engineVersion=appVersion;
            expect(await new Replay().parseHeader(r.serialize())).toMatchObject({engineVersion:appVersion,modHash:identity});
            await f.scr.loadSelectedReplay();
            expect(f.routes).toHaveLength(matching?1:0);
            expect(f.dialogs).toEqual(matching?[]:["GUI:ReplayModMismatch"]);
            expect(f.errors).toEqual([]);
            if(matching)expect(f.routes[0].replay.modHash).toBe(current);
        }
        expect(calls()).toBe(incompatible.length+1);
    });
});
test("legacy and network recording retain raw shell admission; forged marker rejected",async()=>{
    await withIdentity(prepared,async calls=>{
        for(const extra of [{},{cncNetSession:{gameId:7}}]){
            const f=selector(create(false,shell,extra));await f.scr.loadSelectedReplay();
            expect(f.routes).toHaveLength(1);expect(f.errors).toEqual([]);
        }
        const bad=selector(create(true,shell,{cncNetSession:{gameId:7}}));await bad.scr.loadSelectedReplay();
        expect(bad.routes).toHaveLength(0);expect(bad.errors).toEqual(["GUI:ReplayError"]);expect(calls()).toBe(0);
    });
});
function delay<T>() {
    let resolve!:(value:T)=>void;
    const promise=new Promise<T>(r=>resolve=r);return {promise,resolve};
}
test("leaving an active replay selection after header read cannot route a late load",async()=>{
    const r=create(false,shell),held=delay<Replay>(),started=delay<boolean>();
    const f=selector(r,async()=>{started.resolve(true);return held.promise;});
    const pending=f.scr.loadSelectedReplay();await started.promise;
    await f.scr.onLeave();held.resolve(r);await pending;
    expect(f.routes).toHaveLength(0);expect(f.errors).toEqual([]);
});
test("a different row selected while loading prevents stale navigation",async()=>{
    const r=create(false,shell),held=delay<Replay>(),started=delay<boolean>();
    const f=selector(r,async()=>{started.resolve(true);return held.promise;});
    const pending=f.scr.loadSelectedReplay();await started.promise;
    f.scr.selectedReplay={id:"two"};held.resolve(r);await pending;
    expect(f.routes).toHaveLength(0);expect(f.errors).toEqual([]);
});

test("duplicate Start clicks do not launch twice, and changed replay bytes do not pass prior header admission",async()=>{
    const r=create(false,shell),held=delay<Replay>(),started=delay<boolean>();
    const f=selector(r,async()=>{started.resolve(true);return held.promise;});
    const first=f.scr.loadSelectedReplay();await started.promise;
    await f.scr.loadSelectedReplay();
    held.resolve(create(false,"other"));await first;
    expect(f.routes).toHaveLength(0);expect(f.errors).toEqual(["GUI:ReplayError"]);
});
