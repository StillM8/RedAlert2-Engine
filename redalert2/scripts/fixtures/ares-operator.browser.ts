import "@/setupThreeGlobal";
import { operatorSkirmish,operatorCases } from "@/test/helpers/AresOperatorSkirmish";
(window as any).runOperator=()=>Object.fromEntries(operatorCases.map(mode=>[mode,operatorSkirmish(mode)]));
