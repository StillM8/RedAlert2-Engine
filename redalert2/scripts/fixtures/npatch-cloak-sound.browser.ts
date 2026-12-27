import "@/setupThreeGlobal";
import { startNpatchCloakSoundScenario } from "@/test/helpers/NpatchCloakSoundScenario";
let g: ReturnType<typeof startNpatchCloakSoundScenario> | undefined;
const w=window as any;
w.mountCloakSound = (args:Parameters<typeof startNpatchCloakSoundScenario>) => {
    g?.dispose();g=startNpatchCloakSoundScenario(...args);g.step(45);return g.read();
};
const attack=document.createElement("button");attack.textContent="Attack with selected vehicle";
attack.onclick=()=>{
    if(!g)throw Error("No match");
    g.attack();
    for(let i=0;i<150&&g.read().hitPoints===1000;i++)g.step();
    g.step(50);
};
document.body.append(attack);
w.readCloakSound=()=>g?.read();
w.closeCloakSound=()=>{g?.dispose();g=undefined;};
