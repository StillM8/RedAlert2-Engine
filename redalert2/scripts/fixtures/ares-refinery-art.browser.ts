import "@/setupThreeGlobal";
import { refineryArtSkirmish,refineryCases } from "@/test/helpers/AresRefineryArtSkirmish";
(window as any).runRefineryArt=()=>Object.fromEntries(refineryCases.map(mode=>[mode,refineryArtSkirmish(mode)]));
