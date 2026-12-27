import { describe,test } from "bun:test";
import { spotlightDistanceSkirmish,spotlightDistanceCases } from "../helpers/AresSpotlightDistanceSkirmish";
import { assertSpotlightDistance } from "../helpers/AresSpotlightDistanceAssertions";
describe("Ares mobile spotlight ground range in leptons",()=>{
    for(const mode of spotlightDistanceCases)test(mode,()=>assertSpotlightDistance(mode,spotlightDistanceSkirmish(mode)),30000);
});
