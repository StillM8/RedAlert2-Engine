import {grinderFilterBattle,type GrinderConfig} from "../../src/test/helpers/PhobosGrinderFilter";
let b:ReturnType<typeof grinderFilterBattle>|undefined;
const w=window as any;
function close(){b?.dispose();b=undefined;document.body.replaceChildren();}
function button(label:string,act:()=>void){const el=document.createElement("button");el.textContent=label;el.onclick=act;document.body.append(el);}
w.mountGrinder=(cfg:GrinderConfig)=>{close();b=grinderFilterBattle(cfg);b.step(3);
    button("Buy unit",()=>b!.buy());button("Enter grinder",()=>b!.enter());
    button("Inject stale contact task",()=>{w.grinderStaleEligibility=b!.enterStale();});
    return b.read();
};
w.grinderRead=()=>b!.read();
w.grinderCursor=()=>b!.cursor();
w.grinderFinish=()=>b!.finish();
w.closeGrinder=close;
