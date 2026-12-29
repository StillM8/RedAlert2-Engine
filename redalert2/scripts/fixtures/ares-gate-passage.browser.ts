import "@/setupThreeGlobal";
import {gateCases,gateSkirmish} from "@/test/helpers/AresGateSkirmish";
(window as any).runGatePassage=()=>gateCases.map(mode=>gateSkirmish(mode));
