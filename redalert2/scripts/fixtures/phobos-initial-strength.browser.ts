import {initialStrengthBattle,type InitialStrengthConfig} from "../../src/test/helpers/PhobosInitialStrength";
import {Replay} from "../../src/network/gamestate/Replay";
let b:ReturnType<typeof initialStrengthBattle>|undefined,cfg:InitialStrengthConfig,save:string|undefined;
const w=window as any;
function close(){b?.dispose();b=undefined;document.body.replaceChildren();}
function button(label:string,fn:()=>void){const x=document.createElement("button");x.textContent=label;x.onclick=fn;document.body.append(x);}
function controls(){
    button("Purchase item",()=>b!.purchase());
    button("Place paid building",()=>b!.place());
    button("Move paid infantry",()=>b!.move());
    button("Damage paid object",()=>b!.damage());
    button("Save battle",()=>save=b!.snapshot());
    button("Load fresh battle",()=>{if(!save)throw Error("No checkpoint");const r=new Replay();r.unserialize(save);b!.dispose();b=initialStrengthBattle(cfg,r);b.step(r.finishedTick!);});
}
w.mountInitialStrength=(c:InitialStrengthConfig)=>{close();cfg=c;b=initialStrengthBattle(c);save=undefined;controls();b.ready();return b.read();};
w.readInitialStrength=()=>b!.read();
w.initialStrengthEvents=()=>b!.events;
w.initialStrengthWaitReady=()=>b!.waitReady();
w.initialStrengthWaitPlaced=()=>{b!.until(()=>b!.read().placed.length===1);return b!.read();};
w.initialStrengthWaitPartial=()=>{b!.until(()=>!!b!.read().queue&&b!.read().queue!.spent>30);return b!.read();};
w.initialStrengthWaitMove=()=>{b!.until(()=>b!.read().placed[0].cell.join(",")==="23,21");return b!.read();};
w.initialStrengthWaitDamage=()=>{b!.until(()=>b!.events.hits.length===1);return b!.read();};
w.initialStrengthTrace=(n:number)=>Array.from({length:n},()=>{b!.step();return b!.read();});
w.closeInitialStrength=close;
