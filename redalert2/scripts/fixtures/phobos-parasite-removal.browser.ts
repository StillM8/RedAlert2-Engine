import {parasiteRemovalBattle,type ParasiteConfig} from "@/test/helpers/PhobosParasiteRemoval";
import {Replay} from "@/network/gamestate/Replay";
const w=window as any;
let b:ReturnType<typeof parasiteRemovalBattle>|undefined,cfg:ParasiteConfig={},save:string|undefined;
w.mountParasiteRemoval=(config:ParasiteConfig)=>{
    b?.dispose();cfg=config;b=parasiteRemovalBattle(cfg);save=undefined;
};
w.readParasiteRemoval=()=>b!.read();w.parasiteEvents=()=>b!.events;
w.parasiteTrace=(n:number)=>{const result=[];for(let i=0;i<n;i++){b!.step();result.push(b!.read());}return result;};
const commands:[string,()=>void][]=[
    ["Attach drone to vehicle",()=>{b!.infect();for(let i=0;i<40&&!b!.host.parasiteableTrait.getParasite();i++)b!.step();b!.step(2);}],
    ["Order vehicle treatment",()=>b!.clean()],
    ["Continue to treatment impact",()=>{for(let i=0;i<60&&!b!.events.impacts;i++)b!.step();}],
    ["Continue to treatment projectile",()=>{for(let i=0;i<20&&!b!.read().shots;i++)b!.step();}],
    ["Move treated vehicle",()=>{b!.move();}],
    ["Save battle",()=>{save=b!.snapshot();}],
    ["Cold-load battle",()=>{const r=new Replay();r.unserialize(save!);b!.dispose();b=parasiteRemovalBattle(cfg,r);b.step(r.finishedTick!);}]
];
for(const [name,run] of commands){const button=document.createElement("button");button.textContent=name;button.onclick=run;document.body.append(button);}
w.closeParasiteRemoval=()=>b?.dispose();
