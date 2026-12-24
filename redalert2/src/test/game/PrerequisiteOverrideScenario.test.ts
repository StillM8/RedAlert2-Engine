import { expect, test } from "bun:test";
import { startPrerequisiteScenario, type PrerequisiteCase } from "@/test/helpers/PrerequisiteOverrideScenario";
const cases: Array<[PrerequisiteCase,boolean]> = [
    ["permit-a",true],["permit-b",true],["blocked",false],["wrong-theater",false],
    ["stolen-required",false],["stolen-acquired",true],["no-permit",false],
    ["no-factory",false],["normal",true],
];
for (const [name,expected] of cases) test(`real game production: ${name}`,()=>{
    const game=startPrerequisiteScenario(name);
    try {
        expect(game.read().visible).toBe(expected);
        game.build();
        const next=game.step();
        expect(next.queued + next.produced).toBe(Number(expected));
        if(expected) expect(game.step(150).produced).toBe(1);
    } finally { game.dispose(); }
});
