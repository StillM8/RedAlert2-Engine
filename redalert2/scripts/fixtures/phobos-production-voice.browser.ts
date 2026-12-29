import "@/setupThreeGlobal";
import {productionVoiceSkirmish,productionVoiceCases} from "@/test/helpers/PhobosProductionVoice";
(window as any).runProductionVoices=()=>Object.fromEntries(productionVoiceCases.map(mode=>[mode,productionVoiceSkirmish(mode)]));
