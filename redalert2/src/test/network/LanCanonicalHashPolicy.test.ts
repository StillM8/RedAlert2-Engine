import {expect,test} from "bun:test";
import {canonicalLanReplaySeed, hasLanCanonicalHashMarker, isCanonicalLanHashOpts, assertCanonicalLanLaunch, assertCanonicalLanAssignments, canonicalLanReplayHistory,
    composeLanCanonicalHashIdentity, LAN_CANONICAL_ORDER_HASH as policy} from "@/game/gameopts/LanCanonicalHashPolicy";
import {replaySeedTimestamp} from "@/network/gamestate/ReplaySeedTimestamp";
import {authoredCombatGameOpts} from "@/test/helpers/AuthoredLanCombat";
const stamp=1798543331456,secs=Math.floor(stamp/1000);
const opts={...authoredCombatGameOpts(),lanCanonicalOrderHash:policy,lanSeedMillis:stamp};

test("new LAN policy binds exact raw host seed, canonical map and original roster; old seed rules unchanged",()=>{
    expect(isCanonicalLanHashOpts(opts)).toBe(true);expect(hasLanCanonicalHashMarker(opts)).toBe(true);
    expect(()=>assertCanonicalLanLaunch(opts,stamp)).not.toThrow();
    expect(canonicalLanReplaySeed(opts,secs)).toBe(stamp);
    expect(replaySeedTimestamp("ordinary-real-lan-id",secs,opts)).toBe(stamp);
    const legacy=authoredCombatGameOpts();expect(hasLanCanonicalHashMarker(legacy)).toBe(false);
    expect(canonicalLanReplaySeed(legacy,secs)).toBeUndefined();expect(replaySeedTimestamp("ordinary-real-lan-id",secs,legacy)).toBe(secs);
    expect(composeLanCanonicalHashIdentity("exact-content")).toBe("exact-content|lan-order-selection-ordered-v1");
    expect(()=>assertCanonicalLanLaunch(opts,stamp+1)).toThrow("Invalid canonical LAN hash or launch seed marker");
    for(const value of [stamp+1000,stamp-1000,0,NaN,-1,1.1])
        expect(()=>canonicalLanReplaySeed(opts,Math.floor(value/1000))).toThrow("Invalid canonical LAN replay hash, exact seed or snapshot marker");
});

test("unknown, incomplete, invalid or conflicting LAN marker cannot become a legacy/solo/imported match",()=>{
    for(const bad of [
        {...opts,lanCanonicalOrderHash:"future"},{...opts,lanCanonicalOrderHash:undefined},{...opts,lanSeedMillis:undefined},
        {...opts,lanSeedMillis:NaN},{...opts,lanSeedMillis:-1},{...opts,lanSeedMillis:1.1},{...opts,lanSeedMillis:0x100000000*1000},
        {...opts,lanSeedMillis:"1798543331456"},{...opts,humanPlayers:[opts.humanPlayers[0]]},
        {...opts,humanPlayers:[]},{...opts,humanPlayers:Array(2)},{...opts,humanPlayers:[opts.humanPlayers[0],opts.humanPlayers[0]]},{...opts,humanPlayers:[{name:""},opts.humanPlayers[1]]},
        {...opts,isCampaign:true},{...opts,cncNetSession:{gameId:2}},{...opts,cncNetInitialAlliances:{}},
        {...opts,offlineSkirmishContentIdentity:"prepared-v1"},{...opts,phobosEffectiveMapDigest:"1"},{...opts,ordinaryNavalAi:"coastal-v1"},{...opts,ordinaryNavalAi:"coastal-v2"},{...opts,ordinaryNavalAi:undefined},
        {...opts,mapDigest:""},{...opts,mapDigest:"not-hex"},{...opts,mapSizeBytes:0},{...opts,mapSizeBytes:1.5},
        {...opts,mapName:""},
    ]) {
        expect(hasLanCanonicalHashMarker(bad)).toBe(true);expect(isCanonicalLanHashOpts(bad)).toBe(false);
        expect(()=>assertCanonicalLanLaunch(bad,stamp)).toThrow("Invalid canonical LAN hash or launch seed marker");
        expect(()=>canonicalLanReplaySeed(bad,secs)).toThrow("Invalid canonical LAN replay hash, exact seed or snapshot marker");
    }
    expect(()=>canonicalLanReplaySeed(opts,secs,{})).toThrow("Invalid canonical LAN replay hash, exact seed or snapshot marker");
    expect(()=>canonicalLanReplaySeed(opts,secs,undefined,{})).toThrow("Invalid canonical LAN replay hash, exact seed or snapshot marker");
});

test("canonical LAN roster and committed full history reject ambiguous, sparse, incomplete or out-of-range records",()=>{
    const rows=opts.humanPlayers.map((human,i)=>({peerId:"p"+i,name:human.name,slotIndex:i}));
    expect(()=>assertCanonicalLanAssignments(opts,rows,"p0",rows[0].name)).not.toThrow();
    expect(()=>assertCanonicalLanAssignments(opts,rows.slice().reverse())).not.toThrow();
    for(const invalid of [Array(2),[rows[0]], [rows[0],rows[0]],
        [rows[0],{...rows[1],peerId:rows[0].peerId}],
        [rows[0],{...rows[1],slotIndex:opts.maxSlots}],
        [{...rows[0],name:rows[1].name},rows[1]],
        [{...rows[0],slotIndex:1},{...rows[1],slotIndex:0}]])
        expect(()=>assertCanonicalLanAssignments(opts,invalid)).toThrow("Invalid canonical LAN human assignments");
    expect(()=>assertCanonicalLanAssignments(opts,rows,"p0",rows[1].name)).toThrow("Invalid canonical LAN human assignments");
    const valid={gameOpts:opts,gameTimestamp:secs,finishedTick:301,
        actionRecords:[{tick:300,playerId:0,actionType:2,data:new Uint8Array()}],
        hashCheckpoints:[{tick:0,hash:1},{tick:300,hash:2},{tick:301,hash:3}]};
    expect(canonicalLanReplayHistory(valid)).toBe(stamp);
    expect(canonicalLanReplayHistory({...valid,finishedTick:300,actionRecords:[],hashCheckpoints:valid.hashCheckpoints.slice(0,2)})).toBe(stamp);
    expect(canonicalLanReplayHistory({...valid,finishedTick:1,actionRecords:[],hashCheckpoints:[{tick:0,hash:1},{tick:1,hash:2}]})).toBe(stamp);
    for(const bad of [{...valid,hashCheckpoints:valid.hashCheckpoints.slice(0,-1)},
        {...valid,hashCheckpoints:[...valid.hashCheckpoints,{tick:301,hash:3}]},
        {...valid,hashCheckpoints:[valid.hashCheckpoints[0],valid.hashCheckpoints[2],valid.hashCheckpoints[2]]},
        {...valid,finishedTick:0},{...valid,finishedTick:302},{...valid,hashCheckpoints:Array(3)},
        {...valid,hashCheckpoints:[{tick:0,hash:-1},...valid.hashCheckpoints.slice(1)]}])
        expect(()=>canonicalLanReplayHistory(bad)).toThrow("Invalid canonical LAN replay checkpoint or committed terminal frontier");
    for(const bad of [{...valid.actionRecords[0],tick:301},{...valid.actionRecords[0],tick:-1},
        {...valid.actionRecords[0],playerId:256},{...valid.actionRecords[0],data:[]},undefined])
        expect(()=>canonicalLanReplayHistory({...valid,actionRecords:[bad]})).toThrow("Invalid canonical LAN replay action history");
    expect(canonicalLanReplayHistory({...valid,gameOpts:authoredCombatGameOpts(),hashCheckpoints:[]})).toBeUndefined();
});
