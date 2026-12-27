import "@/setupThreeGlobal";
import {startAnimationCombat} from "@/test/helpers/NpatchAnimationCombatScenario";
import {captureExtensionState,restoreExtensionState} from "@/game/state/ExtensionStateSnapshot";
let params:Parameters<typeof startAnimationCombat>, result:any;
Object.assign(window,{mountAnimationCombat:(p:Parameters<typeof startAnimationCombat>)=>{params=p;result=undefined;},readAnimationCombat:()=>result});
const fire=document.createElement("button");fire.textContent="Fire";fire.onclick=()=>{
    const a=startAnimationCombat(...params);try {a.attack();a.step(65);result=a.read();}finally{a.dispose();}
};document.body.append(fire);
const resume=document.createElement("button");resume.textContent="Resume after first animation tick";resume.onclick=()=>{
    const a=startAnimationCombat(...params),b=startAnimationCombat(...params);
    try{for(const g of [a,b]){g.attack();for(let i=0;i<55&&!g.read().impacts.length;i++)g.step();}
        const snapshot=JSON.parse(JSON.stringify(captureExtensionState(a.game)));const before=a.read();
        restoreExtensionState(b.game,snapshot,{strict:true,superWeaponWorld:b.game});
        let equal=0;for(let i=0;i<45;i++){a.step();b.step();if(a.game.getHash()===b.game.getHash()&&JSON.stringify(a.read())===JSON.stringify(b.read()))equal++;}
        result={before,after:b.read(),active:snapshot.animationDamageState.instances.length,equal};
    }finally{a.dispose();b.dispose();}
};document.body.append(resume);
