import { expect, test } from "bun:test";
import { runAresSimpleDeployDir, runAresSimpleDeployDirConversion, runAresSimpleDeployDirCheckpoint, type SimpleDeployDirCase } from "../helpers/AresSimpleDeployDirScenario";

const cases: readonly SimpleDeployDirCase[] = [
    "omitted", "direction-no-animation", "direction-empty-animation", "direction-animation", "direction-land-control",
    "phobos-selected", "npatch-selected",
];
for (const mode of cases) test("ordinary Ares simple deploy direction: "+mode, () => {
    const result = runAresSimpleDeployDir(mode);
    const {before,deployed,undeployed,events,denials}=result;
    expect(denials).toEqual([]);
    expect([before.deployed,deployed.deployed,undeployed.deployed]).toEqual([false,true,false]);
    expect([deployed.id,undeployed.id]).toEqual([before.id,before.id]);
    expect([deployed.tile,undeployed.tile]).toEqual([before.tile,before.tile]);
    expect([deployed.owner,undeployed.owner]).toEqual([before.owner,before.owner]);
    expect([deployed.health,undeployed.health]).toEqual([before.health,before.health]);
    expect([deployed.spawned,undeployed.spawned]).toEqual([true,true]);
    expect(events.map(e=>[e.id,e.type])).toEqual([[before.id,"deploy"],[before.id,"undeploy"]]);
    expect(events[1].tick).toBeGreaterThan(events[0].tick);
    // The animation-authored and DeployToLand-tagged controls retain the
    // existing engine's direction semantics; the latter is a ground tag
    // control, NOT a landing or native animation qualification.
    const expected = ["direction-animation","direction-land-control","phobos-selected","npatch-selected"].includes(mode) ? 0 : before.direction;
    expect([events[0].facing,deployed.direction,events[1].facing,undeployed.direction])
        .toEqual([expected,expected,expected,expected]);
    expect(runAresSimpleDeployDir(mode)).toEqual(result);
},30000);

test("ordinary Ares Convert.Deploy retains prior authored facing through actual conversion",()=>{
    const r=runAresSimpleDeployDirConversion();
    expect(r.denials).toEqual([]);
    expect(r.events).toHaveLength(1);
    expect(r.events[0]).toMatchObject({id:r.before.id,type:"deploy",direction:0});
    expect(r.formerDisposed).toBe(true);
    expect(r.after.id).not.toBe(r.before.id);
    expect(r.after).toMatchObject({name:"TURNALT",direction:0,owner:r.before.owner,
        tile:r.before.tile,hp:r.before.hp,purchaseValue:r.before.purchaseValue});
    expect(runAresSimpleDeployDirConversion()).toEqual(r);
},30000);

test("Ares direction gate is derived only from the explicit simple unanimated case", () => {
    const {IniSection} = require("@/data/IniSection") as typeof import("@/data/IniSection");
    const {parseAresTypeEditingRules} = require("@/extensions/ares/AresAntaresTypeRules") as typeof import("@/extensions/ares/AresAntaresTypeRules");
    const parse = (values: Record<string,string>) => {
        const section = new IniSection("TURNPROBE");
        Object.entries(values).forEach(([k,v]) => section.set(k,v));
        return parseAresTypeEditingRules(section)?.skipUnanimatedSimpleDeployDir;
    };
    expect(parse({IsSimpleDeployer:"yes",DeployDir:"0"})).toBe(true);
    expect(parse({IsSimpleDeployer:"yes",DeployDir:"0",DeployToLand:"no",DeployingAnim:""})).toBe(true);
    expect(parse({IsSimpleDeployer:"yes"})).toBeUndefined();
    expect(parse({Deployer:"yes",DeployDir:"0"})).toBeUndefined();
    expect(parse({IsSimpleDeployer:"yes",DeployDir:"0",DeployingAnim:"PHASEART"})).toBeUndefined();
    expect(parse({IsSimpleDeployer:"yes",DeployDir:"0",DeployToLand:"yes"})).toBeUndefined();
    expect(parse({IsSimpleDeployer:"yes",DeployDir:"0",DeployToLand:"malformed"})).toBeUndefined();
    for (const dir of ["-1","8","1.5","malformed"])
        expect(parse({IsSimpleDeployer:"yes",DeployDir:dir})).toBeUndefined();
});

for(const mode of ["direction-no-animation","direction-empty-animation"] as const)
    test("ordinary Ares strict detached world checkpoint: "+mode,()=>{
        const r=runAresSimpleDeployDirCheckpoint(mode);
        expect([r.before.deployed,r.deployed.deployed,r.displaced.deployed,r.after.deployed]).toEqual([false,true,false,false]);
        expect([r.before.direction,r.deployed.direction,r.displaced.direction,r.after.direction]).toEqual([270,270,270,270]);
        expect([r.deployed.id,r.displaced.id,r.after.id]).toEqual([r.before.id,r.before.id,r.before.id]);
        expect(r.events.map(e=>[e.type,e.direction])).toEqual([["deploy",270],["undeploy",270]]);
        expect(r.restoredEvents).toEqual([r.events[1]]);
        expect(r.exactWholeSnapshots).toBe(true);expect(r.strictRestoreCalls).toBe(3);expect(r.settledComparisons).toBe(20);
    },30000);
