import {factoryPlantFilterBattle,type PlantFilterConfig,type Item} from "../../src/test/helpers/PhobosFactoryPlantFilter";
import {Replay} from "../../src/network/gamestate/Replay";
let b:ReturnType<typeof factoryPlantFilterBattle>|undefined,cfg:PlantFilterConfig,save:string|undefined;
const w=window as any;
function close(){b?.dispose();b=undefined;document.body.replaceChildren();}
function button(label:string,act:()=>void){const el=document.createElement("button");el.textContent=label;el.onclick=act;document.body.append(el);}
w.mountPlantFilter=(c:PlantFilterConfig)=>{close();cfg=c;save=undefined;b=factoryPlantFilterBattle(c);b.step(3);
    for(const name of ["SCOUT","WORKER","STEEL","ORGAN","LAB"] as Item[])button("Buy "+name,()=>b!.purchase(name));
    button("Place LAB",()=>b!.place("LAB"));button("Sell filter",()=>b!.sell());button("Sell LAB",()=>b!.sell("LAB"));
    button("Capture filter",()=>b!.capture());button("Move ORGAN",()=>b!.move("ORGAN"));
    button("Save",()=>{save=b!.snapshot();});button("Load",()=>{if(!save)throw Error("No save");const r=new Replay();r.unserialize(save);b!.dispose();b=factoryPlantFilterBattle(cfg,r);b.step(r.finishedTick!);});
    return b.read();
};
w.plantFilterRead=()=>b!.read();
w.plantFilterStep=(n:number)=>{b!.step(n);return b!.read();};
w.plantFilterTrace=(n:number)=>Array.from({length:n},()=>{b!.step();return b!.read();});
w.plantFilterWait=(event:string)=>{
    if(event==="organ")b!.waitDelivered("ORGAN");
    else if(event==="steel")b!.waitDelivered("STEEL");
    else b!.wait(()=>event==="infantry"?b!.produced("SCOUT")&&b!.produced("WORKER"):
        event==="moved"?b!.read(false).items.find(i=>i.name==="ORGAN")?.cell.join(",")==="25,23":
        event==="placed"?b!.produced("LAB"):event==="sold"?b!.read(false).filters.length===0:!b!.produced("LAB"));
    return b!.read();
};
w.plantFilterTooltip=(name:Item)=>b!.tooltip(name);
w.plantFilterRefund=(name:Item)=>b!.refund(name);
w.closePlantFilter=close;
