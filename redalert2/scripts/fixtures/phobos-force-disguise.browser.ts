import {forceDisguiseBattle,type ForceDisguiseConfig} from "../../src/test/helpers/PhobosForceDisguise";
import {Replay} from "../../src/network/gamestate/Replay";
let b:ReturnType<typeof forceDisguiseBattle>|undefined,cfg:ForceDisguiseConfig,save:string|undefined;
const w=window as any;
function close(){b?.dispose();b=undefined;document.body.replaceChildren();}
function button(label:string,fn:()=>void){const x=document.createElement("button");x.textContent=label;x.onclick=fn;document.body.append(x);}
function controls(){
    button("Attack target",()=>b!.hit());
    button("Remove disguise",()=>b!.remove());
    button("Save battle",()=>save=b!.snapshot());
    button("Load fresh battle",()=>{if(!save)throw Error("No checkpoint");const r=new Replay();r.unserialize(save);b!.dispose();b=forceDisguiseBattle(cfg,r);b.step(r.finishedTick!);});
}
w.mountForceDisguise=(c:ForceDisguiseConfig)=>{close();cfg=c;b=forceDisguiseBattle(c);save=undefined;controls();return b.read();};
w.readForceDisguise=()=>b!.read();
w.forceDisguiseEvents=()=>b!.events;
w.forceDisguiseWaitClear=()=>{b!.until(()=>!b!.read().disguise);return b!.read();};
w.forceDisguiseWaitAirborne=()=>{b!.until(()=>b!.read().projectiles.length===1);return b!.read();};
w.forceDisguiseTrace=(n:number)=>Array.from({length:n},()=>{b!.step();return b!.read();});
w.closeForceDisguise=close;
