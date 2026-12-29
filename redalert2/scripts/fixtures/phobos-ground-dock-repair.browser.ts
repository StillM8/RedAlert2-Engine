import {groundDockRepairBattle,type DockRepairConfig} from "../../src/test/helpers/PhobosGroundDockRepair";
let b:ReturnType<typeof groundDockRepairBattle>|undefined;
const w=window as any;
function close(){b?.dispose();b=undefined;document.body.replaceChildren();}
function button(label:string,act:()=>void){const el=document.createElement("button");el.textContent=label;el.onclick=act;document.body.append(el);}
w.mountGroundRepair=(cfg:DockRepairConfig)=>{close();b=groundDockRepairBattle(cfg);b.step(3);
    button("Buy vehicle",()=>b!.buy());button("Damage test vehicle",()=>b!.damage());button("Dock for repairs",()=>b!.dock());
    return b.read();
};
w.groundRepairRead=()=>b!.read();
w.groundRepairTrace=(n:number)=>b!.trace(n);
w.closeGroundRepair=close;
