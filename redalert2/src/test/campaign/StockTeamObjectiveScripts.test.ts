import { expect, test } from "bun:test";
import { Replay } from "@/network/gamestate/Replay";
import { ReplayTurnManager } from "@/network/gamestate/ReplayTurnManager";
import { ActionFactory } from "@/game/action/ActionFactory";
import { ActionFactoryReg } from "@/game/action/ActionFactoryReg";
import { captureWorldState, restoreWorldState } from "@/game/state/WorldStateSnapshot";
import { captureExtensionState } from "@/game/state/ExtensionStateSnapshot";
import { validTeamProgram } from "@/game/trigger/TeamScriptProgram";
import { startTeamObjectiveMission, readTeamObjectives, type ObjectiveMission, type ObjectiveProgram, type ObjectiveScope } from "@/test/helpers/StockTeamObjectiveScripts";

function save(run: ObjectiveMission) {
    const replay = new Replay(); replay.unserialize(run.checkpoint(true)); return replay;
}
function reach(run: ObjectiveMission, pc: number) {
    run.select("primary");
    for (let i=0;i<180;i++) {
        run.step();
        const row=readTeamObjectives(run);
        if (row.scripts[0]?.pc===pc && (pc!==0 || (row.member[0]?.point?.join(",")!=="19,19" && row.member[0]?.tasks.includes("MoveTask")))) return row;
    }
    throw Error("Missing team objective phase: "+pc+" at "+JSON.stringify(readTeamObjectives(run)));
}
for (const program of ["cell","waypoint","alternate"] as const) {
    test("authored "+program+" reinforcement moves then signals globals/local before victory", () => {
        const run=startTeamObjectiveMission(program);
        try {
            run.select("primary"); run.step(2);
            const ready=readTeamObjectives(run);
            expect(ready.member[0].point).toEqual([19,19]);
            expect(ready.flags).toEqual({global1:false,global7:false,global8:true,local33:true,local8:false});
            expect(ready.scripts[0].pc).toBe(0);
            const timeline=[];
            while (!readTeamObjectives(run).ended && run.game.currentTick<180) {
                run.step();
                const row=readTeamObjectives(run);
                if (row.scripts[0]?.pc!==0) timeline.push(row);
            }
            const final=readTeamObjectives(run);
            expect(final.member[0].point).toEqual([24,23]);
            expect(final.flags).toEqual({global1:program==="alternate",global7:program!=="alternate",global8:false,local33:false,local8:true});
            expect(final.result).toMatchObject({victory:true,scripted:true,nextScenario:program==="alternate"?"river.map":"ridge.map"});
            const signalTimeline=timeline.filter(row=>row.scripts[0]?.pc);
            expect(signalTimeline.map(row=>row.scripts[0].pc)).toEqual([1,2,3,4]);
            expect(signalTimeline.map(row=>[row.flags.global1||row.flags.global7,row.flags.global8,row.flags.local33,row.flags.local8])).toEqual([
                [false,true,true,false], [true,true,true,false], [true,false,true,false], [true,false,false,false]]);
            console.log("STOCK_TEAM_OBJECTIVE_VICTORY",JSON.stringify({program,ready,signalTimeline,final}));
        } finally {run.dispose();}
    });
}
for (const pc of [0,2,3,4]) {
    test("strict replay checkpoint and viewer preserve objective program at cursor "+pc,()=>{
        const live=startTeamObjectiveMission("waypoint");
        let cold:ObjectiveMission|undefined,viewer:ObjectiveMission|undefined,turns:ReplayTurnManager|undefined;
        try {
            const boundary=reach(live,pc),record=save(live);
            expect(record.gameOpts.stockTeamObjectiveScripts).toBe(true);
            expect(record.actionRecords.map(r=>[r.tick,r.actionType])).toEqual([[0,16]]);
            expect(record.finishedTick).toBe(boundary.tick);
            cold=startTeamObjectiveMission("waypoint","stock",record);
            cold.step(boundary.tick);
            expect(readTeamObjectives(cold)).toEqual(boundary);
            expect(captureWorldState(cold.game)).toEqual(captureWorldState(live.game));
            expect(captureExtensionState(cold.game)).toEqual(captureExtensionState(live.game));
            viewer=startTeamObjectiveMission("waypoint","stock",undefined,true);
            const factory=new ActionFactory();new ActionFactoryReg().register(factory,viewer.game,undefined);
            turns=new ReplayTurnManager(viewer.game,record,factory);turns.init();
            while(!turns.isFinished())turns.doGameTurn(0);
            expect(viewer.game.localPlayer).toBeUndefined();
            expect(readTeamObjectives(viewer)).toEqual(boundary);
            let continued=0;
            while(!readTeamObjectives(live).ended && live.game.currentTick<180){
                live.step();cold.step();continued++;
                expect(readTeamObjectives(cold)).toEqual(readTeamObjectives(live));
            }
            const final=readTeamObjectives(live);
            expect(final.result).toMatchObject({victory:true,scripted:true,nextScenario:"ridge.map"});
            console.log("STOCK_TEAM_OBJECTIVE_STRICT",JSON.stringify({pc,boundary,continued,final}));
        } finally {turns?.dispose();viewer?.dispose();cold?.dispose();live.dispose();}
    });
}
test("strict checkpoint cannot change or skip the authored objective program",()=>{
    const live=startTeamObjectiveMission("waypoint");
    try {
        reach(live,2);
        const original=captureWorldState(live.game),extension=captureExtensionState(live.game),hash=live.game.getHash();
        const tamper:((state:any)=>void)[]=[
            s=>delete s.teamState.scripts,
            s=>s.teamState.scripts[0].pc++,
            s=>s.teamState.scripts[0].steps[2].argument=6,
            s=>s.teamState.scripts[0].steps[2].action=12,
            s=>s.teamState.scripts[0].steps=s.teamState.scripts[0].steps.filter((step:any)=>![12,38,40].includes(step.action)),
            s=>s.teamState.scripts[0].members=[0],
        ];
        for(const edit of tamper){
            const bad=structuredClone(original);edit(bad);
            expect(()=>restoreWorldState(live.game,bad,{strict:true})).toThrow(/stock team cell script|Invalid campaign team script/);
            expect(captureWorldState(live.game)).toEqual(original);
            expect(captureExtensionState(live.game)).toEqual(extension);
            expect(live.game.getHash()).toBe(hash);
        }
    } finally{live.dispose();}
});
const held:[ObjectiveProgram,ObjectiveScope][]=[
    ["waypoint","legacy"],["waypoint","phobos"],["waypoint","npatch"],
    ["invalid-global","stock"],["invalid-clear-global","stock"],["invalid-local","stock"],["unsupported-tail","stock"],
];
for(const [program,scope] of held) {
    test("whole unsupported program stays held: "+program+"/"+scope,()=>{
        const run=startTeamObjectiveMission(program,scope);
        try{
            run.select("primary");run.step(2);
            const first=readTeamObjectives(run);run.step(118);
            const row=readTeamObjectives(run);
            expect(row.member[0].point).toEqual([19,19]);
            expect(row.scripts).toEqual([]);
            expect(row.flags).toEqual(first.flags);
            expect(row.flags).toEqual({global1:false,global7:false,global8:scope!=="phobos",local33:scope!=="phobos",local8:false});
            expect(row.ended).toBe(false);
            if(scope==="legacy"){
                const record=save(run),cold=startTeamObjectiveMission(program,scope,record);
                try{
                    expect("stockTeamObjectiveScripts" in record.gameOpts).toBe(false);
                    cold.step(row.tick);expect(readTeamObjectives(cold)).toEqual(row);
                }finally{cold.dispose();}
            }
        }finally{run.dispose();}
    });
}
test("recorded objective instructions require exact true marker, one local campaign human and ordinary stock rules",()=>{
    const run=startTeamObjectiveMission("waypoint");
    try{
        const context=run.game;
        const stock={gameOpts:context.gameOpts,campaignMode:context.campaignMode,soloCampaignSelection:context.soloCampaignSelection,rules:context.rules};
        const program=[{action:12,argument:49},{action:38,argument:0},{action:40,argument:99}];
        expect(validTeamProgram(program,context)).toBe(true);
        expect(validTeamProgram(program,stock)).toBe(true);
        for(const opts of [{...context.gameOpts,stockTeamObjectiveScripts:"true"},{...context.gameOpts,humanPlayers:[]},
            {...context.gameOpts,cncNetSession:{}},{...context.gameOpts,cncNetInitialAlliances:{}},
            {...context.gameOpts,humanPlayers:[...context.gameOpts.humanPlayers,...context.gameOpts.humanPlayers]}]){
            expect(validTeamProgram(program,{...stock,gameOpts:opts})).toBe(false);
        }
        for(const argument of [-1,1.5,Number.MAX_SAFE_INTEGER+1]){
            expect(validTeamProgram([{action:12,argument}],context)).toBe(false);
        }
        expect(validTeamProgram(program,{...stock,campaignMode:false})).toBe(false);
        expect(validTeamProgram(program,{...stock,soloCampaignSelection:false})).toBe(false);
    } finally {run.dispose();}
});
