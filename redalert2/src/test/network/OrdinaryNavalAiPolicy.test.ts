import {readFileSync} from "node:fs";
import {IniFile} from "@/data/IniFile";
import {GameModes} from "@/game/ini/GameModes";
import {GameModeType} from "@/game/ini/GameModeType";
import { expect, test } from "bun:test";
import { assertOrdinaryNavalAiPolicy, canUseOrdinaryNavalAi, hasOrdinaryNavalAiMarker,
    ordinaryNavalAiSupportedProfile, ordinaryNavalAiStandardMode, composeOrdinaryNavalAiReplayIdentity, ORDINARY_NAVAL_AI_IDENTITY_SUFFIX, ORDINARY_NAVAL_AI_POLICY as marker, ORDINARY_COASTAL_YARD_AI_POLICY as v2, ORDINARY_COASTAL_YARD_AI_IDENTITY_SUFFIX, resolveOrdinaryNavalAiOptions } from "@/game/gameopts/OrdinaryNavalAiPolicy";
const standard:any={gameMode:1,humanPlayers:[{name:"Player"}],aiPlayers:[{difficulty:4}],mapDigest:"authored",offlineSkirmishContentIdentity:"prepared-v1"};

test("only newly admitted unmodded stock Standard solo bot games receive independently versioned ordinary navy policy",()=>{
    expect(canUseOrdinaryNavalAi(standard)).toBe(true);
    const fresh=resolveOrdinaryNavalAiOptions(standard,undefined,true,true);
    expect(fresh.ordinaryNavalAi).toBe(v2);expect(hasOrdinaryNavalAiMarker(standard)).toBe(false);
    expect(resolveOrdinaryNavalAiOptions(standard,standard,false,true)).toBe(standard);
    expect(resolveOrdinaryNavalAiOptions(fresh,{...fresh},false,true)).toBe(fresh);
    const old={...standard,ordinaryNavalAi:marker};
    expect(resolveOrdinaryNavalAiOptions(old,{...old},false,true)).toBe(old);
    expect(()=>resolveOrdinaryNavalAiOptions(old,{...fresh},false,true)).toThrow("Invalid ordinary naval AI policy marker");
    expect(()=>resolveOrdinaryNavalAiOptions(fresh,{...old},false,true)).toThrow("Invalid ordinary naval AI policy marker");
    expect(resolveOrdinaryNavalAiOptions(standard,undefined,true,false)).toBe(standard);
    for(const profile of ["ra2","yr"]){
        expect(ordinaryNavalAiSupportedProfile(profile,undefined,"none","none")).toBe(true);
        expect(ordinaryNavalAiSupportedProfile(profile,"custom","none","none")).toBe(false);
        expect(ordinaryNavalAiSupportedProfile(profile,undefined,"extended-169","none")).toBe(false);
        expect(ordinaryNavalAiSupportedProfile(profile,undefined,"none","0.4.0.2")).toBe(false);
    }
    expect(ordinaryNavalAiSupportedProfile("mental-omega",undefined,"none","none")).toBe(false);
    for(const opts of [{...standard,gameMode:8},{...standard,gameMode:0},{...standard,gameMode:9},{...standard,gameMode:2},{...standard,aiPlayers:[]},{...standard,aiPlayers:[undefined]},
        {...standard,humanPlayers:[]},{...standard,humanPlayers:[{name:"One"},{name:"Two"}]},
        {...standard,isCampaign:true},{...standard,cncNetSession:{gameId:1}},{...standard,cncNetInitialAlliances:{version:1}},
        {...standard,cncNetSession:null},{...standard,cncNetInitialAlliances:null},{...standard,phobosEffectiveMapDigest:"digest"},
        {...standard,lanCanonicalOrderHash:"ordered-v1",lanSeedMillis:1000},{...standard,lanSeedMillis:undefined},
        {...standard,aiPlayers:[{}]},{...standard,aiPlayers:[{difficulty:17}]},{...standard,aiPlayers:[{difficulty:5,customBotId:"Test"}]},{...standard,aiPlayers:[{difficulty:4,customBotId:"Test"}]},
        {...standard,mapDigest:""},{...standard,offlineSkirmishContentIdentity:undefined}]){
        expect(canUseOrdinaryNavalAi(opts)).toBe(false);
        expect(resolveOrdinaryNavalAiOptions(opts,undefined,true,true)).toBe(opts);
        expect(()=>assertOrdinaryNavalAiPolicy({...opts,ordinaryNavalAi:marker},true)).toThrow("Invalid ordinary naval AI policy marker");
    }
});

test("unknown, disallowed or changed save policy is fail closed, never silently upgraded or disabled",()=>{
    const valid={...standard,ordinaryNavalAi:marker};
    expect(()=>assertOrdinaryNavalAiPolicy(valid,true)).not.toThrow();
    expect(()=>assertOrdinaryNavalAiPolicy(valid,false)).toThrow("Invalid ordinary naval AI policy marker");
    for(const unknown of ["future-v2",false,true,null,0,undefined]){
        const invalid={...standard,ordinaryNavalAi:unknown};
        expect(hasOrdinaryNavalAiMarker(invalid)).toBe(true);
        expect(()=>assertOrdinaryNavalAiPolicy(invalid,true)).toThrow("Invalid ordinary naval AI policy marker");
        expect(()=>resolveOrdinaryNavalAiOptions(invalid,undefined,true,true)).toThrow("Invalid ordinary naval AI policy marker");
    }
    for(const [opts,saved,allowed] of [[valid,standard,true],[standard,valid,true],[valid,{...valid,ordinaryNavalAi:"future-v2"},true],[valid,valid,false]] as const){
        expect(()=>resolveOrdinaryNavalAiOptions(opts,saved,false,allowed)).toThrow("Invalid ordinary naval AI policy marker");
    }
});

test("actual shipped stock multiplayer registry admits Standard Battle ID1 only",()=>{
    const modes=new GameModes(new IniFile(readFileSync(new URL("../../../public/res/mpmodescd.ini",import.meta.url),"utf8")),()=>new IniFile());
    expect(modes.getById(1).type).toBe(GameModeType.Battle);
    expect(ordinaryNavalAiStandardMode(1,modes.getById(1))).toBe(true);
    for(const mode of modes.getAll().filter(mode=>mode.id!==1))expect(ordinaryNavalAiStandardMode(mode.id,mode)).toBe(false);
    expect(ordinaryNavalAiStandardMode(0,{id:0,type:GameModeType.Battle,mapFilter:"standard"})).toBe(false);
    expect(ordinaryNavalAiStandardMode(1,{id:1,type:GameModeType.Battle,mapFilter:"teamgame"})).toBe(false);
    expect(ordinaryNavalAiStandardMode(1,{id:1,type:GameModeType.FreeForAll,mapFilter:"standard"})).toBe(false);
    expect(ordinaryNavalAiStandardMode(1,undefined)).toBe(false);
});

test("only marked records derive a new identity; the old bare-graph comparator rejects them",()=>{
    const base="abcd.ra2.mod:none.none",marked={...standard,ordinaryNavalAi:marker};
    const current=composeOrdinaryNavalAiReplayIdentity(base,marked);
    expect(current).toBe(base+ORDINARY_NAVAL_AI_IDENTITY_SUFFIX);
    expect(current).not.toBe(base);
    const newIdentity=composeOrdinaryNavalAiReplayIdentity(base,{...standard,ordinaryNavalAi:v2});
    expect(newIdentity).toBe(base+ORDINARY_COASTAL_YARD_AI_IDENTITY_SUFFIX);
    expect(newIdentity).not.toBe(current);
    expect(newIdentity).not.toBe(base);
    expect(()=>assertOrdinaryNavalAiPolicy({...standard,ordinaryNavalAi:v2,lanCanonicalOrderHash:"ordered-v1"},true))
        .toThrow("Invalid ordinary naval AI policy marker");
    expect(composeOrdinaryNavalAiReplayIdentity(base,standard)).toBe(base);
    expect(composeOrdinaryNavalAiReplayIdentity(base,{isCampaign:true})).toBe(base);
    const lan=base+"|lan-order-selection-ordered-v1";
    expect(composeOrdinaryNavalAiReplayIdentity(lan,{lanCanonicalOrderHash:"ordered-v1",lanSeedMillis:1000})).toBe(lan);
    for(const invalid of [{...marked,ordinaryNavalAi:"future-v2"},{...marked,offlineSkirmishContentIdentity:undefined},
        {...marked,lanCanonicalOrderHash:"ordered-v1",lanSeedMillis:1000}])
        expect(()=>composeOrdinaryNavalAiReplayIdentity(base,invalid)).toThrow("Invalid ordinary naval AI policy marker");
    expect(()=>composeOrdinaryNavalAiReplayIdentity("",marked)).toThrow("Prepared naval AI content identity unavailable");
});
