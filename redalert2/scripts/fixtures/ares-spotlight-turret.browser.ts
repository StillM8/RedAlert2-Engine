import "@/setupThreeGlobal";
import { spotlightTurretSkirmish,spotlightTurretCases } from "@/test/helpers/AresSpotlightTurretSkirmish";
(window as any).runSpotlightTurret=()=>Object.fromEntries(spotlightTurretCases.map(mode=>[mode,spotlightTurretSkirmish(mode)]));
