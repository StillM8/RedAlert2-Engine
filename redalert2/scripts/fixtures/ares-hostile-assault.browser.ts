import "@/setupThreeGlobal";
import {hostileAssaultCases,hostileAssaultSkirmish} from "@/test/helpers/AresHostileAssaultSkirmish";
(window as any).runHostileAssault=()=>Object.fromEntries(hostileAssaultCases.map(mode=>[mode,hostileAssaultSkirmish(mode)]));
