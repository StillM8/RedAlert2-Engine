import "@/setupThreeGlobal";
import {runAresSimpleDeployDir,runAresSimpleDeployDirConversion,runAresSimpleDeployDirCheckpoint,type SimpleDeployDirCase} from "@/test/helpers/AresSimpleDeployDirScenario";
(window as any).runAresSimpleDeployDirCase=(mode:SimpleDeployDirCase|"direction-convert-control"|"checkpoint-missing"|"checkpoint-empty")=>{
    if(mode==="direction-convert-control")return runAresSimpleDeployDirConversion();
    if(mode==="checkpoint-missing")return runAresSimpleDeployDirCheckpoint("direction-no-animation");
    if(mode==="checkpoint-empty")return runAresSimpleDeployDirCheckpoint("direction-empty-animation");
    return runAresSimpleDeployDir(mode);
};
