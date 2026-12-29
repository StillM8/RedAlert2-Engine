import "@/setupThreeGlobal";
import {inheritanceCombat} from "@/test/helpers/PhobosInheritanceScenario";
let g:ReturnType<typeof inheritanceCombat>|undefined;
const out=document.createElement("output");
const button=(name:string,fn:()=>void)=>{const b=document.createElement("button");b.textContent=name;b.onclick=()=>{fn();out.textContent=JSON.stringify([g!.game.currentTick,g!.hp()]);};document.body.append(b);};
for(const [name,flags,override] of [
    ["Enabled inheritance","phobos-0.4.0.2,phobos-inheritance",""],
    ["Direct override","phobos-0.4.0.2,phobos-inheritance","7"],
    ["Edition without switch","phobos-0.4.0.2",""],
    ["Switch without edition","phobos,phobos-inheritance",""],
] as const)button(name,()=>{g?.dispose();g=inheritanceCombat(flags,override);});
button("Attack depot",()=>{const initial=g!.hp();g!.shoot();for(let i=0;i<55&&g!.hp()===initial;i++)g!.step();});
document.body.append(out);
