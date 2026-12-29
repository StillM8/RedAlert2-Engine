import "@/setupThreeGlobal";
import {areaWalletBattle} from "@/test/helpers/PhobosAreaWallet";
let g:ReturnType<typeof areaWalletBattle>|undefined;
(window as any).mountAreaWallet=(args:Parameters<typeof areaWalletBattle>)=>{g?.dispose();g=areaWalletBattle(...args);g.step(3);return g.read();};
(window as any).readAreaWallet=()=>g?.read();
const launch=document.createElement("button");launch.textContent="Activate selected power";launch.onclick=()=>{g!.activate();g!.step(5);};document.body.append(launch);
