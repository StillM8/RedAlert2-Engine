import "@/setupThreeGlobal";
import { secretLabPlanSkirmish,secretLabCases } from "@/test/helpers/AresSecretLabPlanSkirmish";
(window as any).runSecretLabPlan=()=>Object.fromEntries(secretLabCases.map(mode=>[mode,secretLabPlanSkirmish(mode)]));
