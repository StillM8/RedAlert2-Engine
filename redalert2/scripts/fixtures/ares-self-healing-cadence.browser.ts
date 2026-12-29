import "@/setupThreeGlobal";
import {selfHealingCases,selfHealingSkirmish} from "@/test/helpers/AresSelfHealingCadence";
(window as any).runSelfHealingCadence=()=>selfHealingCases.map(mode=>selfHealingSkirmish(mode));
