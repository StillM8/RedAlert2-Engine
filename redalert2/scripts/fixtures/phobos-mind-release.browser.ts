import {mindReleaseBattle,type ReleaseConfig} from "@/test/helpers/PhobosMindRelease";
import {Replay} from "@/network/gamestate/Replay";
const w=window as any;
let g:ReturnType<typeof mindReleaseBattle>|undefined,cfg:ReleaseConfig={},save:string|undefined;
w.mountMindRelease=(config:ReleaseConfig)=>{
    g?.dispose();cfg=config;g=mindReleaseBattle(config);save=undefined;
};
w.readMindRelease=()=>g!.read();
w.mindReleaseEvents=()=>g!.events;
w.advanceMindRelease=(n:number)=>g!.step(n);
const buttons:[string,()=>void][]=[
    ["Capture three units",()=>g!.captureAll()],
    ["Release captured units",()=>g!.release()],
    ["Advance a turn",()=>g!.step()],
    ["Advance 60 turns",()=>g!.step(60)],
    ["Select release unit",()=>g!.switchSource()],
    ["Capture the released unit again",()=>g!.capture(0)],
    ["Save battle",()=>{save=g!.snapshot();}],
    ["Load fresh battle",()=>{const r=new Replay();r.unserialize(save!);g!.dispose();g=mindReleaseBattle(cfg,r);g.step(r.finishedTick!);}],
];
for(const [name,action] of buttons){const button=document.createElement("button");button.innerText=name;button.onclick=action;document.body.append(button);}
w.closeMindRelease=()=>g?.dispose();
