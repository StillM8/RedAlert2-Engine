import {defaultDisguiseBattle,type DefaultDisguiseConfig} from "@/test/helpers/PhobosDefaultDisguise";
import {Replay} from "@/network/gamestate/Replay";
const w=window as any;
let b:ReturnType<typeof defaultDisguiseBattle>|undefined,cfg:DefaultDisguiseConfig={},save:string|undefined;
w.mountDefaultDisguise=(config:DefaultDisguiseConfig)=>{b?.dispose();cfg=config;b=defaultDisguiseBattle(config);b.step(2);save=undefined;};
w.readDefaultDisguise=()=>b!.read();w.defaultDisguiseEvents=()=>b!.events;
w.defaultDisguiseTrace=(n:number)=>{const trace=[];for(let i=0;i<n;i++){b!.step();trace.push(b!.read());}return trace;};
const orders:[string,()=>void][]=[
    ["Train spy",()=>{b!.produce();}],
    ["Wait for delivery",()=>{b!.until(()=>b!.read().owned.length===2);b!.step(40);}],
    ["Wait for partial payment",()=>{b!.until(()=>!!b!.read().queue&&b!.read().queue!.spent>=32);}],
    ["Move spy",()=>{b!.move(b!.startId,24,20);b!.until(()=>b!.read().owned[0].cell.join(",")==="24,20");b!.step(20);}],
    ["Copy enemy appearance",()=>{b!.copy(b!.startId);b!.until(()=>b!.read().owned[0].disguise==="MODEL");}],
    ["Move copied spy into cover",()=>{b!.move(b!.startId,23,21);b!.until(()=>b!.read().owned[0].cell.join(",")==="23,21");b!.step(10);}],
    ["Move spy to checkpoint cover",()=>{b!.move(b!.startId,24,21);b!.until(()=>b!.read().owned[0].cell.join(",")==="24,21");b!.step(20);}],
    ["Remove spy disguise",()=>{b!.reveal(b!.startId);}],
    ["Move revealed spy",()=>{b!.move(b!.startId,24,23);}],
    ["Save battle",()=>{save=b!.snapshot();}],
    ["Load fresh battle",()=>{const r=new Replay();r.unserialize(save!);b!.dispose();b=defaultDisguiseBattle(cfg,r);b.step(r.finishedTick!);}],
];
for(const [name,run] of orders){const button=document.createElement("button");button.textContent=name;button.onclick=run;document.body.append(button);}
w.closeDefaultDisguise=()=>b?.dispose();
