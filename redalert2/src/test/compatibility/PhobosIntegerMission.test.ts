import { expect,test } from "bun:test";
import { Replay } from "@/network/gamestate/Replay";
import { integerMission } from "@/test/helpers/PhobosIntegerMission";
import { IniFile } from "@/data/IniFile";
import { PhobosMissionVariables } from "@/extensions/phobos/MissionVariables";

test("separate full-width rule/map integers drive real actions and comparison conditions, including after a cold checkpoint",()=>{
    const live=integerMission();
    try {
        live.step(4);expect(live.read()).toEqual([-3,70000,256,false,false,false,false]);
        expect(live.game.triggers.getGlobalVariable(11)).toBe(false); // retail char getter
        live.select("primary"); live.step(8);expect(live.read()).toEqual([-15,70015,256,true,false,false,true]);
        const replay = new Replay();replay.unserialize(live.checkpoint());
        const cold=integerMission("phobos-0.4.0.2",replay);
        try{
            cold.step(replay.finishedTick);expect(cold.read()).toEqual(live.read());
            expect(cold.game.triggers.getHash()).toBe(live.game.triggers.getHash());
            for(const r of [live,cold]){r.select("alternate");r.step(5);}
            expect(cold.read()).toEqual([-15,256,256,true,true,false,true]);
            expect(cold.read()).toEqual(live.read());
            expect(cold.game.triggers.getHash()).toBe(live.game.triggers.getHash());
        }finally{cold.dispose();}
    }finally{live.dispose();}
},30000);

test("unversioned family, wrong version and no token retain the stock unknown-action fail-closed contract",()=>{
    for(const token of ["phobos","phobos-0.4.0.1",""]) {
        const g=integerMission(token);
        try{g.select("primary");g.step(10);expect(g.read()).toEqual([null,null,null,false,false,false,false]);}
        finally{g.dispose();}
    }
},25000);

test("reject changed variable catalog, cross-edition restore and invalid numeric state before mutation",()=>{
    const a=integerMission(),stock=integerMission("");
    try{
        const manager=a.game.triggers, before=manager.captureState(), ph=before.phobosVariables!;
        for(const wrong of [undefined, {...ph,local:ph.local.slice(1)}, {...ph,global:ph.global.map(([k,v],i)=>[k,i===0?1.1:v])},
            {...ph,global:ph.global.map(([k,v],i)=>[i===1?ph.global[0][0]:k,v])}]) {
            expect(()=>manager.restoreState({...before,phobosVariables:wrong},{strict:true})).toThrow();
            expect(manager.captureState()).toEqual(before);
        }
        expect(()=>stock.game.triggers.restoreState(before,{strict:true})).toThrow();
        const h=manager.getHash();manager.phobosVariables!.write(true,7,70001);expect(manager.getHash()).not.toBe(h);
        manager.restoreState(before,{strict:true});expect(manager.getHash()).toBe(h);
    }finally{a.dispose();stock.dispose();}
},20000);

test("all 36 comparison dispatch slots preserve lhs/rhs scopes and the six comparison operations",()=>{
    const v=new PhobosMissionVariables([new IniFile("[VariableNames]\n1=G,19\n2=G2,17")],new IniFile("[VariableNames]\n1=L,-5\n2=L2,2"));
    for(let event=500;event<=535;event++){
        const k=event-500, a=k%12<6 ? -5 : 19, right=k<12?-3:k<24?2:17;
        const expected=[a>right,a<right,a===right,a>=right,a<=right,!!(a&right)][k%6];
        expect(v.matches(event,[2,1,k<12?-3:2])).toBe(expected);
        expect(v.matches(event,[2,9,2])).toBe(false);
        if(k>=12)expect(v.matches(event,[2,1,9])).toBe(false);
    }
});
test("all edit operation codes, binary operation 8 discrepancy and deterministic invalid arithmetic",()=>{
    const v=new PhobosMissionVariables([new IniFile("[VariableNames]\n3=R,3")],new IniFile("[VariableNames]\n7=L,-8"));
    for(const action of [501,504]) {
        const want=[3,-5,-11,-24,-2,-2,-64,-1,action===504?3:7,-5,-5,0];
        for(let op=0;op<12;op++) {
            v.write(false,7,-8);
            v.apply(action,[0,7,op,3,0,1]);
            expect(v.read(false,7)).toBe(want[op]);
        }
    }
    for(const [a,op,b] of [[15,4,0],[15,5,0],[15,6,32],[-2147483648,4,-1],[2147483647,1,1]]) {
        v.write(false,7,a);v.apply(501,[0,7,op,b,0]);expect(v.read(false,7)).toBe(a);
    }
    v.apply(501,[0,123,0,9,0]);expect(v.read(false,123)).toBeUndefined();
});

test("explicit YR package selection isolates runtime and match fingerprint from generic, stock and RA2", async()=>{
    const {Engine,EngineType}=await import("@/engine/Engine");
    const {GAME_PROFILES}=await import("@/engine/GameProfile");
    const {IniSourceLoader}=await import("@/engine/IniSourceLoader");
    const {VirtualFileSystem}=await import("@/data/vfs/VirtualFileSystem");
    const {MemArchive}=await import("@/data/vfs/MemArchive");
    const {VirtualFile}=await import("@/data/vfs/VirtualFile");
    const {ResourceLayer}=await import("@/data/vfs/ResourceLayer");
    const e=Engine as any, current=Engine.getActiveEngine(), theaters=Engine.theaterSettings.get(EngineType.YurisRevenge);
    const old=Object.fromEntries(["activeProfile","activeMod","phobosEdition","phobosInclude","phobosInheritance","npatchEdition","modHash","iniSourceLoader","vfs"].map(k=>[k,e[k]]));
    try {
        Engine.setActiveEngine(EngineType.YurisRevenge);e.activeProfile=GAME_PROFILES.yr;
        const vfs=new VirtualFileSystem(undefined,{info(){},warn(){},error(){}});
        const mem=new MemArchive();
        for(const f of ["artmd.ini","aimd.ini","rulesmd.ini",Engine.customRulesFileName,Engine.customArtFileName,Engine.customMpModesFileName,
            Engine.shroudFileName,...Engine.mixinRulesFileNames.values()]) mem.addFile(VirtualFile.fromBytes(new Uint8Array(),f));
        vfs.addArchive(mem,"base",{layer:ResourceLayer.Expansion});e.vfs=vfs;e.iniSourceLoader=new IniSourceLoader(vfs,()=>Engine.getPhobosInheritance(),()=>Engine.getPhobosInclude());
        Engine.theaterSettings.set(EngineType.YurisRevenge,[]);
        Engine.setActiveMod("anonymous",["phobos"]);const base=Engine.computeModHash();
        Engine.setActiveMod("anonymous",["phobos-0.4.0.2"]);expect(Engine.getPhobosEdition()).toBe("0.4.0.2");
        const declared=Engine.computeModHash();expect(declared).not.toBe(base);
        Engine.setActiveMod("anonymous",["phobos-0.4.0.2","phobos-inheritance"]);expect(Engine.getPhobosInheritance()).toBe(true);
        expect(Engine.computeModHash()).not.toBe(declared);
        Engine.setActiveMod("anonymous",["phobos-0.4.0.2","phobos-include"]);
        expect(Engine.getPhobosInclude()).toBe(true);expect(Engine.getPhobosInheritance()).toBe(false);
        const includeHash=Engine.computeModHash();expect(includeHash).not.toBe(declared);
        const source=new MemArchive();source.addFile(VirtualFile.fromBytes(new TextEncoder().encode("[$Include]\n1=tune.ini"),"rulesmd.ini"));
        source.addFile(VirtualFile.fromBytes(new TextEncoder().encode("[Side]\nValue=13"),"tune.ini"));vfs.addArchive(source,"rules",{layer:ResourceLayer.ModPatch});
        const beforeTune=Engine.computeModHash();const change=new MemArchive();
        change.addFile(VirtualFile.fromBytes(new TextEncoder().encode("[Side]\nValue=22"),"tune.ini"));
        vfs.addArchive(change,"updated",{layer:ResourceLayer.LooseOverride});expect(Engine.computeModHash()).not.toBe(beforeTune);
        vfs.removeArchive("updated");expect(Engine.computeModHash()).toBe(beforeTune);vfs.removeArchive("rules");
        Engine.setActiveEngine(EngineType.RedAlert2);expect(Engine.getPhobosEdition()).toBe("none");expect(Engine.getPhobosInclude()).toBe(false);expect(Engine.getPhobosInheritance()).toBe(false);
        Engine.setActiveEngine(EngineType.YurisRevenge);Engine.setActiveMod(undefined,["phobos-0.4.0.2"]);
        expect(Engine.getPhobosEdition()).toBe("none");expect(Engine.computeModHash()).not.toBe(base);
        Engine.setActiveMod("anonymous");expect(Engine.computeModHash()).toBe(base);
    }finally{
        Engine.setActiveEngine(current);Object.assign(e,old);
        if(theaters)Engine.theaterSettings.set(EngineType.YurisRevenge,theaters); else Engine.theaterSettings.delete(EngineType.YurisRevenge);
    }
});
