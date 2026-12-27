import { expect, test } from "bun:test";
import { parseServedGameFiles } from "@/content/ServedGameManifest";

test("picker/runtime share the existing all-or-nothing served manifest contract",()=>{
    const valid=["language.mix","MIX\\ExpandMD95.mix","Maps/Fixture.map"];
    expect(parseServedGameFiles({files:valid})).toEqual(valid);
    const distinct=["A/Shared.mix","B/SHARED.mix","expandmd01.mix","expandmd01 (1).mix"];
    expect(parseServedGameFiles({files:distinct})).toEqual(distinct);
    for(const manifest of [
        undefined,null,{},[],{files:"language.mix"},{files:[]},
        {files:["language.mix",null]},{files:["language.mix",42]},
        {files:["language.mix",{}]},{files:["language.mix","../escape.mix"]},
        {files:["language.mix","/absolute.mix"]},{files:["language.mix","C:\\outside.mix"]},
        {files:["language.mix",""]},
        {files:["language.mix","language.mix"]},{files:["language.mix","LANGUAGE.MIX"]},
        {files:["MIX\\expandmd01.mix","mix/./EXPANDMD01.MIX"]},
    ]){
        expect(parseServedGameFiles(manifest)).toBeUndefined();
    }
});
