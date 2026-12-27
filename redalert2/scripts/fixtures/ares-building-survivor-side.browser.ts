import "@/setupThreeGlobal";
import { buildingSurvivors, survivorCases } from "@/test/helpers/AresBuildingSurvivorSide";
(window as any).runBuildingSurvivors=()=>Object.fromEntries(survivorCases.map(mode=>[mode,buildingSurvivors(mode)]));
