import "@/setupThreeGlobal";
import {runInitialPayloadEntryLimits,payloadCases} from "@/test/helpers/AresInitialPayloadEntryLimits";
(window as any).runInitialPayloadEntryLimits=()=>payloadCases.map(runInitialPayloadEntryLimits);
