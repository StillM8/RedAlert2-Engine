import {disguiseSpeedBattle,type DisguiseSpeedConfig,travel} from "@/test/helpers/PhobosDisguiseSpeed";
import {Replay} from "@/network/gamestate/Replay";
const w=window as any;
let b:ReturnType<typeof disguiseSpeedBattle>|undefined,cfg:DisguiseSpeedConfig={},save:string|undefined;
w.mountDisguiseSpeed=(config:DisguiseSpeedConfig)=>{b?.dispose();cfg=config;b=disguiseSpeedBattle(config);b.step(2);save=undefined;};
w.readDisguiseSpeed=()=>b!.read();
w.disguiseSpeedTrace=(n:number)=>b!.trace(n);
w.disguiseSpeedMoved=(pos:[number,number,number])=>{b!.until(()=>travel(pos,b!.read().spy.pos)>0);return b!.read();};
w.disguiseSpeedUntilClear=()=>{b!.until(()=>!b!.read().spy.active);return b!.read();};
const commands:[string,()=>void][]=[
    ["Move spy",()=>{b!.move();}],
    ["Move recovered spy",()=>{b!.move(26,22);}],
    ["Copy slow enemy",()=>{b!.copy("SLOW");b!.until(()=>b!.read().spy.appearance==="SLOW");}],
    ["Copy fast enemy",()=>{b!.copy("FAST");b!.until(()=>b!.read().spy.appearance==="FAST");}],
    ["Copy fast enemy order",()=>{b!.copy("FAST");}],
    ["Remove disguise",()=>{b!.remove();}],
    ["Move terrain mirage",()=>{b!.moveMirage();}],
    ["Save battle",()=>{save=b!.snapshot();}],
    ["Load fresh battle",()=>{const r=new Replay();r.unserialize(save!);b!.dispose();b=disguiseSpeedBattle(cfg,r);b.step(r.finishedTick!);}],
];
for(const [name,run] of commands){const button=document.createElement("button");button.textContent=name;button.onclick=run;document.body.append(button);}
w.closeDisguiseSpeed=()=>b?.dispose();
