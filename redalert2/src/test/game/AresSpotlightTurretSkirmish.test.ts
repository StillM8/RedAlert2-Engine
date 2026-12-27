import { describe,test } from "bun:test";
import { spotlightTurretSkirmish,spotlightTurretCases } from "../helpers/AresSpotlightTurretSkirmish";
import { assertSpotlightTurret } from "../helpers/AresSpotlightTurretAssertions";
describe("Ares mobile spotlight actual turret versus body orientation",()=>{
    for(const mode of spotlightTurretCases)test(mode,()=>assertSpotlightTurret(mode,spotlightTurretSkirmish(mode)),30000);
});
