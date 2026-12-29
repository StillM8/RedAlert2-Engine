import {plantEnhancerBattle,type PlantConfig} from "../../src/test/helpers/PhobosPowerPlantEnhancer";
import {Replay} from "../../src/network/gamestate/Replay";
let b:ReturnType<typeof plantEnhancerBattle>|undefined,cfg:PlantConfig,save:string|undefined;
const w=window as any;
function close(){b?.dispose();b=undefined;document.body.replaceChildren();}
function button(label:string,act:()=>void){const el=document.createElement("button");el.textContent=label;el.onclick=act;document.body.append(el);}
w.mountPlants=(c:PlantConfig)=>{close();cfg=c;save=undefined;b=plantEnhancerBattle(c);b.step(3);
    button("Buy amplifier",()=>b!.purchase());button("Place amplifier",()=>b!.place());button("Train worker",()=>b!.train());
    button("Sell amplifier",()=>b!.sell());button("Capture amplifier",()=>b!.capture());button("Demolish amplifier",()=>b!.demolish());
    button("Save",()=>{save=b!.snapshot();});button("Load",()=>{if(!save)throw Error("No save");const r=new Replay();r.unserialize(save);b!.dispose();b=plantEnhancerBattle(cfg,r);b.step(r.finishedTick!);});
    return b.read();
};
w.readPlants=()=>b!.read();
w.plantEvents=()=>b!.ownershipEvents;
w.stepPlants=(n:number)=>{b!.step(n);return b!.read();};
w.tracePlants=(n:number)=>Array.from({length:n},()=>{b!.step();return b!.read();});
w.waitPlants=(event:string)=>{b!.wait(()=>{const s=b!.read(false);return event==="paid"?!!s.structure?.ready:event==="placed"?s.amps.length===1&&s.power===180:event==="fallen"?s.amps.length===0&&s.power===122:event==="transferred"?s.power===180&&s.enemy===101:s.workers.length===1;});return b!.read();};
w.closePlants=close;
