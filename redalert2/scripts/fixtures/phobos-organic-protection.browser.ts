import {organicProtectionBattle,type OrganicProtectionConfig} from "../../src/test/helpers/PhobosOrganicProtection";
import {Replay} from "../../src/network/gamestate/Replay";
let b:ReturnType<typeof organicProtectionBattle>|undefined,cfg:OrganicProtectionConfig,save:string|undefined;
const w=window as any;
function close(){b?.dispose();b=undefined;document.body.replaceChildren();}
function button(label:string,fn:()=>void){const x=document.createElement("button");x.textContent=label;x.onclick=fn;document.body.append(x);}
function controls(){
    button("Activate protection superweapon",()=>b!.activate());
    button("Fire at protected target",()=>b!.hit());
    button("Save battle",()=>save=b!.snapshot());
    button("Load fresh battle",()=>{if(!save)throw Error("No checkpoint");const r=new Replay();r.unserialize(save);b!.dispose();b=organicProtectionBattle(cfg,r);b.step(r.finishedTick!);});
}
w.mountOrganicProtection=(c:OrganicProtectionConfig)=>{close();cfg=c;b=organicProtectionBattle(c);save=undefined;controls();return b.read();};
w.readOrganicProtection=()=>b!.read();
w.organicProtectionEvents=()=>b!.events;
w.organicProtectionWaitImpact=()=>{b!.until(()=>b!.events.impacts.length===1);return b!.read();};
w.organicProtectionWaitAirborne=()=>{b!.until(()=>b!.read().inFlight.length===1);return b!.read();};
w.organicProtectionTrace=(n:number)=>Array.from({length:n},()=>{b!.step();return b!.read();});
w.closeOrganicProtection=close;
