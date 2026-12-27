import "@/setupThreeGlobal";
import {neutralDerrickBattle,derrickCases} from "@/test/helpers/NpatchNeutralDerrick";
(window as any).runDerricks=()=>Object.fromEntries(derrickCases.map(mode=>[mode,neutralDerrickBattle(mode)]));
