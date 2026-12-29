import "@/setupThreeGlobal";
import {aiAlliedRepairBattle} from "@/test/helpers/NpatchAiAlliedRepair";
import {aiAlliedRepairCases} from "@/test/helpers/NpatchAiAlliedRepairCases";
(window as any).runAiAlliedRepair=()=>Object.fromEntries(aiAlliedRepairCases.map(c=>[c.name,
    {actual:aiAlliedRepairBattle(c),repeat:aiAlliedRepairBattle(c)}]));
