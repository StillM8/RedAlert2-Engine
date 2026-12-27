import "@/setupThreeGlobal";
import { startNpatchAiSpecialTargetScenario } from "@/test/helpers/NpatchAiSpecialTargetScenario";
let scenario: ReturnType<typeof startNpatchAiSpecialTargetScenario> | undefined;
const w = window as any;
w.mountSpecial = (args: Parameters<typeof startNpatchAiSpecialTargetScenario>) => {
    scenario?.dispose();
    scenario = startNpatchAiSpecialTargetScenario(...args);
    return scenario.read();
};
const button = document.createElement("button");
button.textContent = "Run the skirmish AI";
button.onclick = () => {
    const g = scenario;
    if (!g) throw Error("No match");
    g.runOfficer();
    for (let i = 0; i < 1575 && !g.read().strikes.length; i++) g.step();
};
document.body.append(button);
w.readSpecial = () => scenario?.read();
w.closeSpecial = () => { scenario?.dispose(); scenario = undefined; };
