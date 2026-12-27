import "@/setupThreeGlobal";
import { spotlightDistanceSkirmish,spotlightDistanceCases } from "@/test/helpers/AresSpotlightDistanceSkirmish";
(window as any).runSpotlightDistance=()=>Object.fromEntries(spotlightDistanceCases.map(mode=>[mode,spotlightDistanceSkirmish(mode)]));
