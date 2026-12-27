import "@/setupThreeGlobal";
import { enemyWrenchSkirmish, wrenchCases } from "@/test/helpers/AresEnemyWrenchSkirmish";

(window as any).runEnemyWrench=()=>Object.fromEntries(wrenchCases.map(mode=>[mode,enemyWrenchSkirmish(mode)]));
