import "@/setupThreeGlobal";
import {randomCrateCases,randomCrateSkirmish} from "@/test/helpers/AresRandomCrateSkirmish";
(window as any).runRandomCrates=()=>Object.fromEntries(randomCrateCases.map(mode=>[mode,randomCrateSkirmish(mode)]));
