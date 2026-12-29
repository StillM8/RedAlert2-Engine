import { expect,test } from "bun:test";
import { canRecordOfflineSkirmishReplayOpts,hasSkirmishReplayContentMarker,isPreparedOfflineSkirmishReplayOpts } from "@/game/gameopts/SkirmishReplayOpts";
import { OBS_COUNTRY_ID } from "@/game/gameopts/constants";

const opts={humanPlayers:[{name:"Player",countryId:0}],aiPlayers:[{difficulty:2}],mapDigest:"abcd"};
test("offline skirmish marker is explicit and requires actual recorded raw map identity",()=>{
    expect(canRecordOfflineSkirmishReplayOpts(opts)).toBe(true);
    expect(hasSkirmishReplayContentMarker(opts)).toBe(false);
    expect(isPreparedOfflineSkirmishReplayOpts(opts)).toBe(false);
    const marked={...opts,offlineSkirmishContentIdentity:"prepared-v1"};
    expect(hasSkirmishReplayContentMarker(marked)).toBe(true);
    expect(isPreparedOfflineSkirmishReplayOpts(marked)).toBe(true);
    expect(isPreparedOfflineSkirmishReplayOpts({...marked,humanPlayers:[{name:"Observer",countryId:OBS_COUNTRY_ID}]})).toBe(true);
    for(const bad of [
        {...marked,mapDigest:""}, {...marked,mapDigest:undefined}, {...marked,offlineSkirmishContentIdentity:"unknown"},
        {...marked,humanPlayers:[]}, {...marked,humanPlayers:[{name:" "}]},
        {...marked,humanPlayers:[...opts.humanPlayers,{name:"Rival",countryId:1}]},
        {...marked,isCampaign:true}, {...marked,cncNetSession:{gameId:5}}, {...marked,cncNetInitialAlliances:{version:1}},
    ]) {
        expect(hasSkirmishReplayContentMarker(bad)).toBe(true);
        expect(isPreparedOfflineSkirmishReplayOpts(bad)).toBe(false);
    }
});
