import "@/setupThreeGlobal";
import {buildLimitQueueSkirmish,queueCases} from "@/test/helpers/PhobosBuildLimitQueue";
(window as any).runBuildLimitQueues=()=>Object.fromEntries(queueCases.map(mode=>[mode,buildLimitQueueSkirmish(mode)]));
