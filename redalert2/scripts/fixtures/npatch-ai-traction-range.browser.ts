import "@/setupThreeGlobal";
import {aiTractionRangeBattle} from "@/test/helpers/NpatchAiTractionRange";
import {aiTractionRangeCases} from "@/test/helpers/NpatchAiTractionRangeCases";
(window as any).runAiTractionRange=()=>Object.fromEntries(aiTractionRangeCases.map(c=>[c.name,
    {actual:aiTractionRangeBattle(c),repeat:aiTractionRangeBattle(c)}]));
