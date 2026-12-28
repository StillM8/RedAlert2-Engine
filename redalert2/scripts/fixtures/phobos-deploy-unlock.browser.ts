import { deployUnlockBattle,type DeployUnlockConfig } from "../../src/test/helpers/PhobosDeployUnlock";
import { Replay } from "../../src/network/gamestate/Replay";
let b:ReturnType<typeof deployUnlockBattle>|undefined;
const w=window as any;
let converted:any;
const close=()=>{b?.dispose();b=undefined;converted=undefined;document.body.replaceChildren();};
const button=(label:string,action:()=>unknown)=>{const el=document.createElement("button");el.textContent=label;el.onclick=()=>{action();};document.body.append(el);};
w.mountDeployUnlock=(cfg:DeployUnlockConfig)=>{
    close();b=deployUnlockBattle(cfg);
    button("Buy vehicle",()=>b!.buy());
    button("Targeted deploy",()=>b!.deploy(true));
    button("Selected deploy",()=>b!.deploy(false));
    button("Fire once",()=>b!.fire());
    button("Start attack",()=>{b!.queueAttack();b!.step();});
    button("Queue deploy",()=>{b!.queueDeploy();b!.step();});
    button("Queue shot then deploy",()=>{b!.queueAttack();b!.queueDeploy();b!.step();});
    button("Enter bunker",()=>b!.enterBunker());button("Leave bunker",()=>b!.leaveBunker());
    button("Convert",()=>{converted=b!.conversion();});
};
w.deployUnlockRead=()=>b!.read();
w.deployUnlockCursor=(targeted:boolean)=>b!.cursor(targeted);
w.deployUnlockStep=(ticks:number)=>{b!.step(ticks);return b!.read();};
w.deployUnlockWait=(mode:string,value:number)=>{b!.wait(()=>{const r=b!.read();return mode==="ammo"?r.ammo===value:mode==="shots"?r.shots.length===value:!r.tasks.length&&!r.orders.length;},600);return b!.read();};
w.deployUnlockConverted=()=>converted;
w.closeDeployUnlock=close;
w.deployUnlockSettled=(signed=false)=>{
    close();
    const cfg=signed?{min:"1",addOnDeploy:"-2"}:{min:"1",max:"2"},hot=deployUnlockBattle(cfg);let cold:ReturnType<typeof deployUnlockBattle>|undefined;
    try{
        hot.buy();if(signed){hot.deploy(true);hot.fire();}else{hot.fire();hot.deploy(true);hot.fire();hot.fire();}const before=hot.read();
        const save=new Replay();save.unserialize(hot.snap());cold=deployUnlockBattle(cfg,save);cold.step(save.finishedTick);
        const same=()=>JSON.stringify(cold!.state())===JSON.stringify(hot.state());
        const restored=same(),blocked=hot.cursor(false),coldBlocked=cold.cursor(false);
        hot.deploy(false);cold.deploy(false);const afterRefusal=same();
        const hashes:number[][]=[];for(let i=0;i<320;i++){hot.step();cold.step();hashes.push([hot.game.getHash(),cold.game.getHash()]);}
        const reload=hot.read(),unlocked=cold.cursor();hot.deploy(true);cold.deploy(true);
        return {before,restored,blocked,coldBlocked,afterRefusal,hashes,reload,unlocked,same:same(),end:cold.read()};
    }finally{cold?.dispose();hot.dispose();}
};
