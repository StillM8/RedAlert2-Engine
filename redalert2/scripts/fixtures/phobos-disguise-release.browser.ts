import {disguiseReleaseBattle,type DisguiseConfig} from "@/test/helpers/PhobosDisguiseRelease";
import {Replay} from "@/network/gamestate/Replay";
const w=window as any;
let b:ReturnType<typeof disguiseReleaseBattle>|undefined,config:DisguiseConfig={},save:string|undefined;
w.mountDisguiseRelease=(cfg:DisguiseConfig)=>{
    b?.dispose();config=cfg;save=undefined;b=disguiseReleaseBattle(cfg);b.step(3);
};
w.readDisguiseRelease=()=>b!.read();w.disguiseEvents=()=>b!.events;
w.advanceDisguiseRelease=(n:number)=>b!.step(n);
const buttons:[string,()=>void][]=[
    ["Order disguise reveal",()=>b!.reveal()],
    ["Advance to the impact",()=>{for(let i=0;i<80&&b!.events.impacts===0;i++)b!.step();}],
    ["Advance to fired projectile",()=>{for(let i=0;i<12&&!b!.read().shots;i++)b!.step();}],
    ["Acquire a different disguise",()=>{b!.copy();for(let i=0;i<80&&b!.read().names[0]!=="MASK";i++)b!.step();}],
    ["Save battle",()=>{save=b!.snapshot();}],
    ["Load fresh battle",()=>{const r=new Replay();r.unserialize(save!);b!.dispose();b=disguiseReleaseBattle(config,r);b.step(r.finishedTick!);}],
];
for(const [name,run] of buttons){const button=document.createElement("button");button.textContent=name;button.onclick=run;document.body.append(button);}
w.closeDisguiseRelease=()=>b?.dispose();
