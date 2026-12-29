import { UnitSelectionHandler } from "@/gui/screen/game/worldInteraction/UnitSelectionHandler";
import { startBranchingCampaign as start } from "./BranchingCampaign";

// Three identical infantry in the same cell: an untagged control and two
// targets in separate subcells. Selection of each tagged unit changes ONLY
// its own owner via action 14 and sets its own objective via action 56.
export const coincidentInfantryMap = (source: string) => source
    .replace("0=Lead,MECHANIC,256,20,22,1,Guard,0,PRIMARYTAG,0,0,0,0\n1=Lead,MECHANIC,256,20,21,1,Guard,0,ALTTAG,0,0,0,0",
        "0=Lead,MECHANIC,256,20,22,1,Guard,0,<none>,0,0,0,0\n1=Lead,MECHANIC,256,20,22,2,Guard,0,primarytag,0,0,0,0\n2=Lead,MECHANIC,256,20,22,3,Guard,0,ALTTAG,0,0,0,0")
    .replace("[VariableNames]", "[VariableNames]\n30=FirstCaptured,0\n31=SecondCaptured,0")
    .replace(/^PRIMARY=.*$/m, "PRIMARY=Lead,<none>,First capture,0,1,1,1,0")
    .replace(/^ALTERNATE=.*$/m, "ALTERNATE=Lead,<none>,Second capture,0,1,1,1,0")
    .replace(/^PRIMARY=5,.*$/m, "PRIMARY=2,14,0,Guard,0,0,0,0,0,56,0,30,0,0,0,0,0")
    .replace(/^ALTERNATE=5,.*$/m, "ALTERNATE=2,14,0,Guard,0,0,0,0,0,56,0,31,0,0,0,0,0");

export type Run = ReturnType<typeof start>;
export function unit(run: Run, subCell: number) {
    const found = run.game.world.getAllObjects().find(o =>
        o.name === "MECHANIC" && o.position.subCell === subCell);
    if (!found) throw new Error("missing authored infantry " + subCell);
    return found;
}
export function select(run: Run, subCell: number) {
    new UnitSelectionHandler(undefined, undefined, run.local, run.game.getUnitSelection(), undefined, 2)
        .selectSingleUnit(unit(run, subCell));
}
export function choose(run: Run, subCell: number) {
    select(run, subCell);
    run.step();
}
export function snapshot(run: Run) {
    return {
        owners: [1, 2, 3].map(n => unit(run, n).owner.houseName),
        roster: ["Lead","Guard"].map(house => [house, [1,2,3].filter(n => run.game.getPlayerByHouseName(house).getOwnedObjectById(unit(run,n).id) === unit(run,n))]),
        flags: [30, 31].map(n => run.game.triggers.getLocalVariable(n)),
        triggerHash: run.game.triggers.getHash(),
        retired: run.game.triggers.captureState().retired,
    };
}

// Both selected infantry transfer during one turn. A linked persistent tag
// consumes the first ownership event next turn and returns that infantry once.
export const pendingInfantryMap = (source: string) => coincidentInfantryMap(source)
    .replace("PRIMARYTAG=0", "PRIMARYTAG=2")
    .replace("PRIMARY=Lead,<none>,First capture", "PRIMARY=Lead,AFTER,First capture")
    .replace("[Triggers]", "[Triggers]\nAFTER=Lead,<none>,Transfer verified,0,1,1,1,0")
    .replace("[Events]", "[Events]\nAFTER=1,29,0,0")
    .replace("PRIMARY=2,14,0,Guard,0,0,0,0,0,56,0,30,0,0,0,0,0",
        "PRIMARY=3,14,0,Guard,0,0,0,0,0,56,0,30,0,0,0,0,0,54,0,PRIMARY,0,0,0,0,0")
    .replace("[Actions]", "[Actions]\nAFTER=3,14,0,Lead,0,0,0,0,0,56,0,32,0,0,0,0,0,54,0,AFTER,0,0,0,0,0")
    .replace("[VariableNames]", "[VariableNames]\n32=TransferVerified,0");

// The actual launch nickname "Guard" is also the enemy's authored house.
// A third district deliberately allies with the enemy, never with Lead.
export const authoredCollisionMap = (source:string)=>pendingInfantryMap(source)
    .replace("1=Guard","1=Guard\n2=Support")
    .replace("Country=Ochre\nColor=Red","Country=Ochre\nColor=Red\nAllies=Support\n[Support]\nCountry=Ochre\nColor=Blue")
    .replace("2=Lead,MECHANIC,256,20,22,3,Guard,0,ALTTAG,0,0,0,0",
        "2=Lead,MECHANIC,256,20,22,3,Guard,0,ALTTAG,0,0,0,0\n3=Support,MECHANIC,256,21,21,4,Guard,0,None,0,0,0,0");

// Actual recorded selection triggers DestroyObject (32). Persistent linked
// tag consumes the resulting terminal destruction event on the next turn.
export const destroyedInfantryMap = (source:string)=>pendingInfantryMap(source)
    .replace("PRIMARY=3,14,0,Guard,0,0,0,0,0,56,0,30,0,0,0,0,0,54,0,PRIMARY,0,0,0,0,0",
        "PRIMARY=3,32,0,0,0,0,0,0,0,56,0,30,0,0,0,0,0,54,0,PRIMARY,0,0,0,0,0")
    .replace("AFTER=1,29,0,0","AFTER=1,7,0,0")
    .replace("AFTER=3,14,0,Lead,0,0,0,0,0,56,0,32,0,0,0,0,0,54,0,AFTER,0,0,0,0,0",
        "AFTER=3,56,0,32,0,0,0,0,0,25,0,2,0,0,0,0,0,54,0,AFTER,0,0,0,0,0");
