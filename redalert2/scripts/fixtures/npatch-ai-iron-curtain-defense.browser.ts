import "@/setupThreeGlobal";
import {aiIronCurtainDefense,defenseCases} from "@/test/helpers/NpatchAiIronCurtainDefense";
(window as any).runAiIronCurtainDefense=()=>Object.fromEntries(defenseCases.map(c=>[c.name,
    {actual:aiIronCurtainDefense(c),repeat:aiIronCurtainDefense(c)}]));
