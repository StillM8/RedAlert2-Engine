import { expect, test } from "bun:test";
import { UnitSelectionHandler } from "@/gui/screen/game/worldInteraction/UnitSelectionHandler";
import { Replay } from "@/network/gamestate/Replay";
import { startBranchingCampaign as start } from "@/test/helpers/BranchingCampaign";

// Three identical infantry in the same cell: an untagged control and two
// targets in separate subcells. Selection of each tagged unit changes ONLY
// its own owner via action 14 and sets its own objective via action 56.
const map = (source: string) => source
    .replace("0=Lead,MECHANIC,256,20,22,1,Guard,0,PRIMARYTAG,0,0,0,0\n1=Lead,MECHANIC,256,20,21,1,Guard,0,ALTTAG,0,0,0,0",
        "0=Lead,MECHANIC,256,20,22,1,Guard,0,<none>,0,0,0,0\n1=Lead,MECHANIC,256,20,22,2,Guard,0,primarytag,0,0,0,0\n2=Lead,MECHANIC,256,20,22,3,Guard,0,ALTTAG,0,0,0,0")
    .replace("[VariableNames]", "[VariableNames]\n30=FirstCaptured,0\n31=SecondCaptured,0")
    .replace(/^PRIMARY=.*$/m, "PRIMARY=Lead,<none>,First capture,0,1,1,1,0")
    .replace(/^ALTERNATE=.*$/m, "ALTERNATE=Lead,<none>,Second capture,0,1,1,1,0")
    .replace(/^PRIMARY=5,.*$/m, "PRIMARY=2,14,0,Guard,0,0,0,0,0,56,0,30,0,0,0,0,0")
    .replace(/^ALTERNATE=5,.*$/m, "ALTERNATE=2,14,0,Guard,0,0,0,0,0,56,0,31,0,0,0,0,0");

type Run = ReturnType<typeof start>;
function unit(run: Run, subCell: number) {
    const found = run.game.world.getAllObjects().find(o =>
        o.name === "MECHANIC" && o.position.subCell === subCell);
    if (!found) throw new Error("missing authored infantry " + subCell);
    return found;
}
function choose(run: Run, subCell: number) {
    new UnitSelectionHandler(undefined, undefined, run.local, run.game.getUnitSelection(), undefined, 2)
        .selectSingleUnit(unit(run, subCell));
    run.step();
}
function snapshot(run: Run) {
    return {
        owners: [1, 2, 3].map(n => unit(run, n).owner.houseName),
        flags: [30, 31].map(n => run.game.triggers.getLocalVariable(n)),
        triggerHash: run.game.triggers.getHash(),
        retired: run.game.triggers.captureState().retired,
    };
}

test("each co-located authored infantry selection changes only the intended attached unit's owner after cold restore", () => {
    const a = start(undefined, undefined, 1, map);
    let b: Run | undefined;
    try {
        expect([1,2,3].map(n => [unit(a,n).tile.rx,unit(a,n).tile.ry,unit(a,n).position.subCell]))
            .toEqual([[20,22,1],[20,22,2],[20,22,3]]);
        expect([1,2,3].map(n => unit(a,n).tag?.id)).toEqual([undefined, "PRIMARYTAG", "ALTTAG"]);
        a.step(3);
        choose(a,1);
        expect(snapshot(a)).toMatchObject({ owners:["Lead","Lead","Lead"], flags:[false,false], retired:undefined });
        const save = new Replay(); save.unserialize(a.checkpoint());
        b = start(save, undefined, 1, map); b.step(save.finishedTick);
        expect(snapshot(b)).toEqual(snapshot(a));
        choose(a,2); choose(b,2);
        expect(snapshot(b)).toEqual(snapshot(a));
        expect(snapshot(a)).toMatchObject({ owners:["Lead","Guard","Lead"], flags:[true,false],
            retired:{tags:["PRIMARYTAG"], triggers:["PRIMARY"]} });
        choose(a,3); choose(b,3);
        expect(snapshot(b)).toEqual(snapshot(a));
        expect(snapshot(a)).toMatchObject({ owners:["Lead","Guard","Guard"], flags:[true,true],
            retired:{tags:["ALTTAG","PRIMARYTAG"], triggers:["ALTERNATE","PRIMARY"]} });
    } finally { b?.dispose(); a.dispose(); }
});
