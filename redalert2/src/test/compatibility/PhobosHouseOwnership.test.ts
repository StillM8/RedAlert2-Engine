import { expect, test } from "bun:test";
import { ObjectType } from "@/engine/type/ObjectType";
import { TriggerConditionFactory } from "@/game/trigger/TriggerConditionFactory";
import { startBranchingCampaign } from "@/test/helpers/BranchingCampaign";

test("Phobos ownership events dispatch an authored mission action for the specified house, not the trigger owner", () => {
    // Indigo has two couriers; Ochre alone owns a depot. All triggers are owned by Indigo's Lead.
    const cases = [
        [601, "1", "dePot", true], [602, "1", "DEPOT", false],
        [601, "0", "DEPOT", false], [602, "0", "DEPOT", true],
        [601, "0", "MECHANIC", true], [602, "0", "MECHANIC", false],
        [601, "1", "MECHANIC", false], [602, "1", "MECHANIC", true],
        // Ares 81/82 keep their count/trigger-owner interpretation.
        [81, "2", "MECHANIC", true], [82, "2", "MECHANIC", false],
        // Native 602 negates the positive condition, even for an unresolved type/house.
        [601, "1", "NOTDECLARED", false], [602, "1", "NOTDECLARED", true],
        [601, "400", "DEPOT", false], [602, "400", "DEPOT", true],
    ] as const;
    const makeMap = (text: string) => {
        const insert = (section: string, lines: string[]) => {
            text = text.replace("[" + section + "]\n", "[" + section + "]\n" + lines.join("\n") + "\n");
        };
        const lines = (map: (i: number) => string) => cases.map((_,i) => map(i));
        insert("Tags", lines(i => `probeTag${i}=0,Probe ${i},probe${i}`));
        insert("Triggers", lines(i => `probe${i}=Lead,<none>,Ownership ${i},0,1,1,1,0`));
        insert("Events", lines(i => `probe${i}=1,${cases[i][0]},2,${cases[i][1]},${cases[i][2]}`));
        insert("Actions", lines(i => `probe${i}=1,56,0,${i+20},0,0,0,0,0`));
        insert("VariableNames", lines(i => `${i+20}=Observed ${i},0`));
        return text;
    };
    const run = startBranchingCampaign(undefined, undefined, 1, makeMap);
    try {
        run.step(25);
        const observed = cases.map((_,i) => !!run.game.triggers.getLocalVariable(String(i+20)));
        expect(observed).toEqual(cases.map(c => c[3]));
    } finally { run.dispose(); }
}, 20000);

test("explicit multiplayer house references are not ordinary country indices", () => {
    const object = {name:"OBJ", type:ObjectType.Infantry, isDestroyed:false};
    const players = [
        {name:"Empty", country:{order:7}, startLocation:0, getOwnedObjects:()=>[]},
        {name:"Owner", country:{order:0}, startLocation:7, getOwnedObjects:()=>[object]},
    ];
    const context = {getAllPlayers:()=>players};
    for (const [ref,owns] of [[4475,false],[4482,true],[4476,false],[4483,false],[0,true],[7,false]] as const) {
        for(const type of [601,602]) {
            const condition = new TriggerConditionFactory().create({type,params:[2,String(ref),"OBJ"]},{});
            expect(condition.check(context,[])).toBe(type === 601 ? owns : !owns);
            expect(condition.temporal).toBe(false);
        }
    }
    const event = new TriggerConditionFactory().create({type:602,params:[2,"4482","OBJ"]},{});
    expect(event.check(context,[])).toBe(false);
    object.isDestroyed = true;
    expect(event.check(context,[])).toBe(true);
});
