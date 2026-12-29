import { describe, expect, test } from "bun:test";
import { CampaignCatalogService } from "@/campaign/CampaignService";
import { resolveCampaignLoadingBriefing } from "@/campaign/CampaignLoadingBriefing";
import { briefingCases, prepareBriefingFixture } from "@/test/helpers/CampaignLoadingBriefingFixture";

describe("selected campaign mission loading briefing",()=>{
    for(const c of briefingCases)test(c.name,()=>{
        const {opts,mapFile,vfs,singlePlayer}=prepareBriefingFixture(c);
        const service=new CampaignCatalogService(vfs,"ra2");
        const before=JSON.stringify(opts);let lookups=0;
        const actual=resolveCampaignLoadingBriefing(opts,mapFile,singlePlayer,scenario=>{lookups++;return service.getLoadingMission(scenario);});
        expect(actual).toBe(c.expected);
        expect(JSON.stringify(opts)).toBe(before);
        expect(lookups).toBe(c.name==="skirmish"||c.name==="network"||c.name==="cncnet"?0:1);
    });
});
