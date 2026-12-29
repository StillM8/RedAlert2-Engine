import "@/setupThreeGlobal";
import { startNpatchTrueConversionScenario } from "@/test/helpers/NpatchTrueConversionScenario";
const w=window as any;
type Match=ReturnType<typeof startNpatchTrueConversionScenario>;
let g:Match|undefined;
w.mountConversion=(args:Parameters<typeof startNpatchTrueConversionScenario>)=>{
    g?.dispose();
    g=startNpatchTrueConversionScenario(...args);
    return g.read();
};
w.readConversion=()=>g?.read();
function button(label:string,fn:(match:Match)=>void){
    const b=document.createElement("button");
    b.textContent=label;
    b.onclick=()=>{if(!g)throw Error("Missing conversion match");fn(g);};
    document.body.append(b);
}
button("Select vehicle and create group",match=>match.selectAndGroup());
button("Deploy selected vehicle",match=>{
    const before=match.read();
    match.deploy();
    for(let i=0;i<60;i++){
        match.step();
        const now=match.read();
        if(now.forms.length>before.forms.length || now.deployed!==before.deployed ||
            now.denials.length>before.denials.length)break;
    }
});
button("Attack target building",match=>{
    match.attack();
    for(let i=0;i<80&&!match.read().shots.length;i++)match.step();
});
w.shutdownConversion=()=>{g?.dispose();g=undefined;};
