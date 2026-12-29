import "@/setupThreeGlobal";
import {dominatorScoreBattle} from "@/test/helpers/NpatchDominatorScore";
import {dominatorScoreCases} from "@/test/helpers/NpatchDominatorScoreCases";
(window as any).runDominatorScore=()=>Object.fromEntries(dominatorScoreCases.map(c=>[c.name,
    {actual:dominatorScoreBattle(c),repeat:dominatorScoreBattle(c)}]));
