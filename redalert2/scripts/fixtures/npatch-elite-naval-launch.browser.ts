import "@/setupThreeGlobal";
import {eliteNavalLaunchBattle} from "@/test/helpers/NpatchEliteNavalLaunch";
import {eliteNavalLaunchCases} from "@/test/helpers/NpatchEliteNavalLaunchCases";
(window as any).runEliteNavalLaunch=()=>Object.fromEntries(eliteNavalLaunchCases.map(c=>[c.name,
    {actual:eliteNavalLaunchBattle(c),repeat:eliteNavalLaunchBattle(c)}]));
