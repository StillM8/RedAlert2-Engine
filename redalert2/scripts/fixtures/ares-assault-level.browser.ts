import "@/setupThreeGlobal";
import {assaultLevelCases,assaultLevelSkirmish} from "@/test/helpers/AresAssaultLevelSkirmish";
(window as any).runAssaultLevel=()=>Object.fromEntries(assaultLevelCases.map(mode=>[mode,assaultLevelSkirmish(mode)]));
