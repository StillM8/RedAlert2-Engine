import {nonprovocativeBattle,type NonprovocativeConfig} from "../../src/test/helpers/PhobosNonprovocative";
import {parasiteRemovalBattle} from "../../src/test/helpers/PhobosParasiteRemoval";
import {Replay} from "../../src/network/gamestate/Replay";
let b:ReturnType<typeof nonprovocativeBattle>|undefined,p:ReturnType<typeof parasiteRemovalBattle>|undefined,cfg:NonprovocativeConfig,save:string|undefined;
const w=window as any;
function close(){b?.dispose();p?.dispose();b=undefined;p=undefined;document.body.replaceChildren();}
function button(label:string,fn:()=>void){const x=document.createElement("button");x.textContent=label;x.onclick=fn;document.body.append(x);}
function controls(){
    button("Fire player shot",()=>b!.hit());
    button("Fire ordinary followup",()=>b!.ordinaryHit());
    button("Save battle",()=>save=b!.snapshot());
    button("Load fresh battle",()=>{if(!save)throw Error("No checkpoint");const r=new Replay();r.unserialize(save);b!.dispose();b=nonprovocativeBattle(cfg,r);b.step(r.finishedTick!);});
}
w.mountNonprovocative=(c:NonprovocativeConfig)=>{close();cfg=c;b=nonprovocativeBattle(c);save=undefined;controls();return b.read();};
w.readNonprovocative=()=>b!.read();
w.nonprovocativeEvents=()=>b!.events;
w.nonprovocativeTrace=(n:number)=>Array.from({length:n},()=>{b!.step();return b!.read();});
w.nonprovocativeWaitDamage=(n:number)=>{b!.until(()=>b!.events.damage.length>=n);return b!.read();};
w.nonprovocativeWaitAirborne=()=>{b!.until(()=>b!.read().inFlight.length===1);return b!.read();};
w.mountSonicNonprovocative=(flag:string)=>{close();p=parasiteRemovalBattle({sonicFlag:flag,damage:10,remove:"no"});
    button("Infect vehicle",()=>p!.infect());button("Fire sonic cleanup",()=>p!.clean());};
w.sonicWaitInfected=()=>{for(let i=0;i<40&&!p!.read().infested;i++)p!.step();p!.step(2);return p!.read();};
w.sonicWaitFree=()=>{for(let i=0;i<50&&p!.read().infested;i++)p!.step();return p!.read();};
w.closeNonprovocative=close;
