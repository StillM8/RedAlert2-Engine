import "@/setupThreeGlobal";
import {buildLimitGroupSkirmish,groupCases} from "@/test/helpers/PhobosBuildLimitGroup";
(window as any).runBuildLimitGroups=()=>Object.fromEntries(groupCases.map(mode=>[mode,buildLimitGroupSkirmish(mode)]));
