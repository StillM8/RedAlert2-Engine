import {expect,test} from "bun:test";
import {resolve} from "node:path";
// Isolated processes prevent another suite's module cache masking a cyclic registration error.
test("checkpoint and mod fixture entrypoints can each initialize a fresh module graph",()=>{
    const cwd=resolve(import.meta.dir,"../../..");
    const paths=["src/test/helpers/PhobosCampaignRedeploy","src/test/helpers/BranchingCampaign","src/game/gameobject/task/move/ExitFactoryTask","src/game/gameobject/task/PaidInfantryExitCheckpoint","src/game/state/PaidInfantryExitPreflight","src/game/state/ExtensionStateSnapshot","src/game/gameobject/task/PaidVehicleExitCheckpoint","src/game/state/PaidVehicleExitPreflight","src/game/gameobject/task/PaidInfantryTailExitCheckpoint","src/game/gameobject/task/PaidInfantryTailExitType","src/game/gameobject/task/PaidVehicleTailExitCheckpoint","src/game/gameobject/task/PaidVehicleTailExitType","src/game/state/WorldStateSnapshot","src/game/state/PendingSoloCampaignSelections","src/game/state/SelfHealingPreflight","src/game/state/PlayerGroundBoardingPreflight","src/network/gamestate/SoloPlayTurnManager","src/network/gamestate/ReplayTurnManager"];
    for(const file of paths){
        const r=Bun.spawnSync([process.execPath,"-e",'import * as entry from "./'+file+'";if(!Object.keys(entry).length)throw Error("Missing exports");'],{cwd,stdout:"pipe",stderr:"pipe"});
        expect(r.exitCode,new TextDecoder().decode(r.stderr)).toBe(0);
    }
    const ordered=Bun.spawnSync([process.execPath,"-e",'import {Replay} from "@/network/gamestate/Replay";import {captureWorldState} from "@/game/state/WorldStateSnapshot";import {captureExtensionState} from "@/game/state/ExtensionStateSnapshot";import {campaignRedeployBattle} from "./src/test/helpers/PhobosCampaignRedeploy"; if(![Replay,captureWorldState,captureExtensionState,campaignRedeployBattle].every(Boolean))throw Error("Missing exports");'],{cwd,stdout:"pipe",stderr:"pipe"});
    expect(ordered.exitCode,new TextDecoder().decode(ordered.stderr)).toBe(0);
    for(const paths of [["src/game/state/PendingSoloCampaignSelections","src/network/gamestate/ReplayTurnManager","src/game/state/WorldStateSnapshot","src/game/state/ExtensionStateSnapshot"],["src/game/state/SelfHealingPreflight","src/network/gamestate/SoloPlayTurnManager","src/game/state/WorldStateSnapshot","src/game/state/ExtensionStateSnapshot"]]){
        const code=paths.map(path=>`import "./${path}";`).join("");
        const entry=Bun.spawnSync([process.execPath,"-e",code],{cwd,stdout:"pipe",stderr:"pipe"});
        expect(entry.exitCode,new TextDecoder().decode(entry.stderr)).toBe(0);
    }
},30000);
