import {factoryBonusBattle,type FactoryBonusConfig} from "../../src/test/helpers/PhobosFactoryBonus";
import {Replay} from "../../src/network/gamestate/Replay";
let b:ReturnType<typeof factoryBonusBattle>|undefined,cfg:FactoryBonusConfig,save:string|undefined;
const w=window as any;
function close(){b?.dispose();b=undefined;document.body.replaceChildren();}
function button(label:string,fn:()=>void){const x=document.createElement("button");x.textContent=label;x.onclick=fn;document.body.append(x);}
function controls(){
    button("Purchase item",()=>b!.purchase());
    button("Set flagged primary",()=>b!.setPrimary("AUX"));
    button("Sell flagged factory",()=>b!.sell("AUX"));
    button("Sell normal factory",()=>b!.sell("NORM"));
    button("Capture enemy factory",()=>b!.capture());
    button("Save battle",()=>save=b!.snapshot());
    button("Load fresh battle",()=>{if(!save)throw Error("No checkpoint");const r=new Replay();r.unserialize(save);b!.dispose();b=factoryBonusBattle(cfg,r);b.step(r.finishedTick!);});
}
w.mountFactoryBonus=(c:FactoryBonusConfig)=>{close();cfg=c;b=factoryBonusBattle(c);save=undefined;controls();return b.ready();};
w.readFactoryBonus=()=>b!.read();
w.factoryBonusEvents=()=>b!.events;
w.factoryBonusTrace=(n:number)=>Array.from({length:n},()=>{b!.step();return b!.read();});
w.factoryBonusWaitCount=(count:number)=>{b!.until(()=>b!.read().count===count);return b!.read();};
w.factoryBonusWaitProduced=()=>{b!.until(()=>b!.events.produced.length===1);return b!.read();};
w.factoryBonusTraceProduced=()=>{const rows=[];for(let i=0;i<420;i++){b!.step();rows.push(b!.read());if(b!.events.produced.length===1)break;}return rows;};
w.closeFactoryBonus=close;
