import "@/setupThreeGlobal";
import { operatorBuildingSkirmish,operatorBuildingCases,preplacedBuildingOperatorCases } from "@/test/helpers/AresOperatorBuildingSkirmish";
import { operatorSkirmish } from "@/test/helpers/AresOperatorSkirmish";
(window as any).runOperatorBuilding=()=>({
    preplaced:Object.fromEntries(preplacedBuildingOperatorCases.map(mode=>[mode,operatorSkirmish(mode)])),
    lifecycle:Object.fromEntries(operatorBuildingCases.map(mode=>[mode,operatorBuildingSkirmish(mode)])),
});
