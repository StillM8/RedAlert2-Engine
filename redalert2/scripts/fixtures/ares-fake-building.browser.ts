import "@/setupThreeGlobal";
import {fakeCases,fakeBuildingSkirmish} from "@/test/helpers/AresFakeBuildingSkirmish";
(window as any).runFakeBuildingCases=()=>Object.fromEntries(fakeCases.map(mode=>[mode,fakeBuildingSkirmish(mode)]));
