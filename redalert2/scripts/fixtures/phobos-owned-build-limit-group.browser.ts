import "@/setupThreeGlobal";
import {buildLimitGroupSkirmish,groupCases} from "@/test/helpers/PhobosOwnedBuildLimitGroup";
(window as any).runBuildLimitGroups=()=>Object.fromEntries(groupCases.map(mode=>[mode,buildLimitGroupSkirmish(mode)]));
