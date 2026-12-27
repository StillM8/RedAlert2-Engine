import {controlRangeBattle,type ControlRangeConfig} from "@/test/helpers/PhobosControlRange";
import {Replay} from "@/network/gamestate/Replay";
const w=window as any;
let b:ReturnType<typeof controlRangeBattle>|undefined,cfg:ControlRangeConfig={},save:string|undefined;
w.mountControlRange=(config:ControlRangeConfig)=>{b?.dispose();cfg=config;b=controlRangeBattle(config);save=undefined;};
w.readControlRange=()=>b!.read();w.controlRangeEvents=()=>b!.events;
w.controlRangeTrace=(n:number)=>{const trace=[];for(let i=0;i<n;i++){b!.step();trace.push(b!.read());}return trace;};
const commands:[string,()=>void][]=[
    ["Capture first victim",()=>{b!.capture(0);b!.step(15);}],
    ["Capture second victim",()=>{b!.capture(1);b!.step(15);}],
    ["Capture distant victim",()=>{b!.capture(2);for(let i=0;i<30&&!b!.events.captured.length;i++)b!.step();}],
    ["Stop controller",()=>{b!.stopController();b!.step(3);}],
    ["Move captured vehicle beyond range",()=>{b!.moveSubject(0,25,22);}],
    ["Move captured vehicle deep beyond range",()=>{b!.moveSubject(0,26,22);}],
    ["Move victim inside fractional range",()=>{b!.moveSubject(0,22,23);}],
    ["Move victim outside fractional range",()=>{b!.moveSubject(0,23,23);}],
    ["Move controller away",()=>{b!.moveController(20,25);}],
    ["Save battle",()=>{save=b!.snapshot();}],
    ["Load fresh battle",()=>{const r=new Replay();r.unserialize(save!);b!.dispose();b=controlRangeBattle(cfg,r);b.step(r.finishedTick!);}],
];
for(const [name,run] of commands){const button=document.createElement("button");button.textContent=name;button.onclick=run;document.body.append(button);}
w.closeControlRange=()=>b?.dispose();
