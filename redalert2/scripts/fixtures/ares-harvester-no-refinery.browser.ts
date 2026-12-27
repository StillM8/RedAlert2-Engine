import "@/setupThreeGlobal";
import {runHarvesterNoRefinery,noRefineryCases} from "@/test/helpers/AresHarvesterNoRefinery";
(window as any).runHarvesterNoRefinery=()=>noRefineryCases.map(runHarvesterNoRefinery);
