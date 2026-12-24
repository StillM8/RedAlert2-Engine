import { expect, test } from "bun:test";
import { IniFile } from "@/data/IniFile";
import { exerciseRulesRelease } from "../../../scripts/rulesReleaseScenario";
import { observeReleaseDeploy } from "../../../scripts/rulesReleaseDeploy";
import { rules, art } from "@/test/helpers/AuthoredRelayContent";

function deployScenario(id: string, extra = "", targeted = false) {
    const ini = rules.clone().mergeWith(new IniFile(`[VAN]\nROT=5\nSpeedType=Track\nDeploysInto=${id}\n[Clear]\nTrack=100%\n${extra}`));
    let result: ReturnType<typeof observeReleaseDeploy> | undefined;
    exerciseRulesRelease(ini, art, "Indigo", "VAN", "Ochre", ctx => { result = observeReleaseDeploy(ctx, targeted); });
    return result!;
}
test("registered vehicle deployment still morphs into its exact own yard", () => {
    const result=deployScenario("DEPOT");
    expect(result).toMatchObject({registered:true, target:"DEPOT", morphs:["DEPOT"], denials:[]});
});
for (const [name, extra] of [["undefined", ""], ["declared but unregistered", "[BAD]\nStrength=999"]]) {
    test(`reject a ${name} deployment target without replacing any units or losing control`, () => {
        const result=deployScenario("BAD", extra);
        expect(result).toMatchObject({registered:false, unchanged:true, subsequentMove:true, morphs:[],
            denials:[{code:"UNRESOLVED_DEPLOY_TARGET", source:"VAN", target:"BAD"}]});
    });
}

test("direct deploy on the unit rejects a vehicle ID used as a building target", () => {
    expect(deployScenario("VAN", "", true)).toMatchObject({
        registered:false, unchanged:true, subsequentMove:true, morphs:[],
        denials:[{code:"UNRESOLVED_DEPLOY_TARGET", source:"VAN", target:"VAN"}],
    });
});
