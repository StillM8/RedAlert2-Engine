import "@/setupThreeGlobal";
import { phobosSaleSkirmish,phobosSaleCases } from "@/test/helpers/AresDockSaleSkirmish";
(window as any).runPhobosSale=()=>Object.fromEntries(phobosSaleCases.map(mode=>[mode,phobosSaleSkirmish(mode)]));
