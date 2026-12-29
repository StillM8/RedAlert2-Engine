import { describe, expect, test } from "bun:test";
import { CampaignCatalogService } from "@/campaign/CampaignService";
import { resolveCampaignGeneralBriefing } from "@/campaign/CampaignLoadingBriefing";
import { objectiveCases, prepareObjectivesFixture } from "@/test/helpers/CampaignObjectivesFixture";
describe("paused campaign general mission briefing",()=>{
    for(const c of objectiveCases)test(c.name,()=>{
        const {opts,mapFile,vfs}=prepareObjectivesFixture(c);
        const service=new CampaignCatalogService(vfs,"ra2");
        const before=JSON.stringify(opts);
        const game={gameOpts:opts,campaignMode:mapFile.isCampaign};
        let lookups=0;
        const text=resolveCampaignGeneralBriefing(game,
            c.name==="observer"?undefined:{isObserver:false,isAi:false,defeated:false},
            c.name!=="network",name=>{lookups++;return service.getGeneralMission(name);});
        expect(text).toBe(c.expected);
        expect(JSON.stringify(opts)).toBe(before);
        expect(lookups).toBe(["observer","network","cncnet","skirmish"].includes(c.name)?0:1);
    });
    test("uncontrolled, AI, defeated and unsupported missions do not expose objectives",()=>{
        const game={campaignMode:true,gameOpts:{mapName:"test.map"}};
        for(const player of [{isObserver:true},{isAi:true},{defeated:true},undefined])
            expect(resolveCampaignGeneralBriefing(game,player,true,()=>{throw Error("should not look up");})).toBeUndefined();
        expect(resolveCampaignGeneralBriefing({campaignMode:false,gameOpts:{}},{},true,()=>{throw Error("should not look up");})).toBeUndefined();
    });
});
