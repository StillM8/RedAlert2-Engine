import "@/setupThreeGlobal";
import {cellMission} from "@/test/helpers/PhobosCellMissionScenario";
let m:ReturnType<typeof cellMission>;
const out=document.createElement("output");document.body.append(out);
function btn(label:string,action:()=>void){
    const b=document.createElement("button");b.textContent=label;b.onclick=()=>{action();out.textContent=JSON.stringify(m.read());};document.body.append(b);
}
btn("Start type trigger",()=>{m?.dispose();m=cellMission(604,"meChaNic",-1);});
btn("Start list trigger",()=>{m?.dispose();m=cellMission(605,"1",-2,"Lead");});
btn("Start wrong-house list trigger",()=>{m?.dispose();m=cellMission(605,"1",1,"Lead");});
btn("Walk away",()=>{m.move(19,22);m.step(60);});
btn("Enter tagged cell",()=>{m.move(21,22);m.step(80);});
