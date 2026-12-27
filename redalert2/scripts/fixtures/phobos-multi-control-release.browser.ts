import {multiReleaseBattle,type MultiReleaseConfig} from "@/test/helpers/PhobosMultiControlRelease";
import {Replay} from "@/network/gamestate/Replay";
const w=window as any;
let b:ReturnType<typeof multiReleaseBattle>|undefined,cfg:MultiReleaseConfig={},save:string|undefined;
w.mountMultiRelease=(config:MultiReleaseConfig)=>{b?.dispose();cfg=config;b=multiReleaseBattle(config);save=undefined;};
w.readMultiRelease=()=>b!.read();w.multiReleaseEvents=()=>b!.events;
w.multiReleaseCanAttack=(i:number)=>b!.canAttack(i);
w.multiReleaseTrace=(n:number)=>{const rows=[];for(let i=0;i<n;i++){b!.step();rows.push(b!.read());}return rows;};
w.multiWaitShot=(n:number)=>{b!.until(()=>b!.events.shots.length===n);return b!.read();};
w.multiWaitIncoming=(n:number)=>{b!.until(()=>b!.read().incoming.length===n);return b!.read();};
const commands:[string,()=>void][]=[
    ["Capture first two",()=>{b!.captureWait(2);b!.captureWait(0);}],
    ["Fill finite roster",()=>{b!.captureWait(2);b!.captureWait(0);b!.captureWait(3);}],
    ["Capture second index",()=>{b!.capture(1);}],
    ["Capture second index and wait",()=>{b!.captureWait(1);}],
    ["Capture fifth index and wait",()=>{b!.captureWait(4);}],
    ["Try fifth index",()=>{b!.capture(4);}],
    ["Try already controlled index",()=>{b!.capture(0);}],
    ["Recapture earliest released index",()=>{b!.capture(2);}],
    ["Capture third index",()=>{b!.capture(3);}],
    ["Capture initial oldest",()=>{b!.captureWait(2);}],
    ["Capture initial second",()=>{b!.captureWait(0);}],
    ["Capture all permanent",()=>{for(const i of [2,0,3,1,4])b!.captureWait(i);}],
    ["Cleanse index zero",()=>{b!.cleanse(0);b!.until(()=>!b!.read().linked[0]);}],
    ["Save battle",()=>{save=b!.snapshot();}],
    ["Load fresh battle",()=>{const r=new Replay();r.unserialize(save!);b!.dispose();b=multiReleaseBattle(cfg,r);b.step(r.finishedTick!);}],
];
for(const [name,run] of commands){const button=document.createElement("button");button.textContent=name;button.onclick=run;document.body.append(button);}
w.closeMultiRelease=()=>b?.dispose();
