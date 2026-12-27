import { promoteSpawnsBattle,type PromoteSpawnsConfig } from "../../src/test/helpers/PhobosPromoteSpawns";
import { Replay } from "../../src/network/gamestate/Replay";
let b:ReturnType<typeof promoteSpawnsBattle>|undefined,loss:any;
const w=window as any;
const close=()=>{b?.dispose();b=undefined;loss=undefined;document.body.replaceChildren();};
const button=(label:string,action:()=>unknown)=>{const el=document.createElement("button");el.textContent=label;el.onclick=()=>{action();};document.body.append(el);};
w.mountPromoteSpawns=(cfg:PromoteSpawnsConfig)=>{
    close();b=promoteSpawnsBattle(cfg);
    button("Buy carrier",()=>b!.buy());button("Child kill first target",()=>b!.kill(0));
    button("Child kill second target",()=>b!.kill(1));button("Hit third target",()=>b!.hit(2));
    button("Return to carrier",()=>b!.returnToCarrier());
    button("Launch child",()=>{b!.attackTarget(2);b!.wait(()=>!!b!.read().children[0]?.air,400);});
    button("Enemy intercepts child",()=>{loss=b!.destroyChild();});
};
w.promoteSpawnsRead=()=>b!.read();
w.promoteSpawnsStep=(n:number)=>{b!.step(n);return b!.read();};
w.promoteSpawnsLoss=()=>loss;
w.closePromoteSpawns=close;
w.promoteSpawnsSettled=()=>{
    close();const cfg={include:"yes",starterVeteran:true},hot=promoteSpawnsBattle(cfg);let cold:ReturnType<typeof promoteSpawnsBattle>|undefined;
    try{
        const first=hot.buy(),save=new Replay();save.unserialize(hot.snap());
        cold=promoteSpawnsBattle(cfg,save);cold.step(save.finishedTick);
        const same=()=>JSON.stringify(cold!.state())===JSON.stringify(hot.state());
        const restored=same(),coldFirst=cold.read();
        hot.attackTarget(2);cold.attackTarget(2);
        const hashes:number[][]=[];for(let i=0;i<150;i++){hot.step();cold.step();hashes.push([hot.game.getHash(),cold.game.getHash()]);}
        return {first,coldFirst,restored,hashes,same:same(),hot:hot.read(),cold:cold.read()};
    }finally{cold?.dispose();hot.dispose();}
};
