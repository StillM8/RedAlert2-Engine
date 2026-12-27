import { expect, test } from "bun:test";
import { isOfflineSoloCampaignReplayOpts } from "@/game/gameopts/CampaignReplayOpts";
import { OBS_COUNTRY_ID } from "@/game/gameopts/constants";

test("deferred campaign replay content admission requires explicit single human and no network metadata",()=>{
    const opts={isCampaign:true,humanPlayers:[{name:"Guard",countryId:0}]};
    expect(isOfflineSoloCampaignReplayOpts(opts)).toBe(true);
    expect(isOfflineSoloCampaignReplayOpts({...opts,isCampaign:false})).toBe(false);
    expect(isOfflineSoloCampaignReplayOpts({...opts,cncNetSession:{gameId:1,port:4711,isHost:true,protocol:2}})).toBe(false);
    expect(isOfflineSoloCampaignReplayOpts({...opts,cncNetInitialAlliances:{version:1}})).toBe(false);
    expect(isOfflineSoloCampaignReplayOpts({...opts,humanPlayers:[...opts.humanPlayers,{name:"Rival",countryId:1}]})).toBe(false);
    expect(isOfflineSoloCampaignReplayOpts({...opts,humanPlayers:[{name:"Viewer",countryId:OBS_COUNTRY_ID}]})).toBe(false);
    expect(isOfflineSoloCampaignReplayOpts({...opts,humanPlayers:[null]})).toBe(false);
    expect(isOfflineSoloCampaignReplayOpts({...opts,humanPlayers:[{name:" "}]})).toBe(false);
    expect(isOfflineSoloCampaignReplayOpts({...opts,humanPlayers:[]})).toBe(false);
    expect(isOfflineSoloCampaignReplayOpts(true)).toBe(false);
});
