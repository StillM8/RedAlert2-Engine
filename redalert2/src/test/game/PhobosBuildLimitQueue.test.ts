import {expect,test} from "bun:test";
import {buildLimitQueueSkirmish,queueCases} from "@/test/helpers/PhobosBuildLimitQueue";
import {summarizeQueueGroup,expectedQueueGroup} from "@/test/helpers/PhobosBuildLimitQueueAssertions";
for(const mode of queueCases)test("authored Phobos group queue "+mode,()=>{
    const result=buildLimitQueueSkirmish(mode),summary=summarizeQueueGroup(result),expected=expectedQueueGroup(mode);
    expect(result.captured.station).toBe(["bulk","ordinary","mixed","multi-record"].includes(mode)?"Amber":"Blue");
    for(const key of Object.keys(expected) as (keyof typeof expected)[])expect(summary[key]).toEqual(expected[key]);
});
