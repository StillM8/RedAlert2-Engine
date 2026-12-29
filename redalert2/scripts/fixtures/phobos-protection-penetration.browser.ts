import {protectionPenetrationBattle,type PenetrationConfig} from "@/test/helpers/PhobosProtectionPenetration";
import {Replay} from "@/network/gamestate/Replay";
const w=window as any;
let b:ReturnType<typeof protectionPenetrationBattle>|undefined,cfg:PenetrationConfig={},save:string|undefined;
w.mountProtectionPenetration=(config:PenetrationConfig)=>{b?.dispose();cfg=config;b=protectionPenetrationBattle(config);save=undefined;};
w.readProtectionPenetration=()=>b!.read();w.protectionPenetrationEvents=()=>b!.events;
w.protectionPenetrationTrace=(n:number)=>{const rows=[];for(let i=0;i<n;i++){b!.step();rows.push(b!.read());}return rows;};
w.protectionWaitAirborne=()=>{b!.until(()=>b!.read().inFlight.length===1);return b!.read();};
w.protectionWaitImpact=()=>{b!.until(()=>b!.events.impacts.length===1);return b!.read();};
const commands:[string,()=>void][]=[
    ["Activate Iron Curtain",()=>{b!.protect("iron");}],
    ["Activate Force Shield",()=>{b!.protect("force");}],
    ["Shoot target and wait impact",()=>{b!.hitWait();}],
    ["Shoot target",()=>{b!.hit();}],
    ["Mind control target",()=>{b!.control();}],
    ["Save battle",()=>{save=b!.snapshot();}],
    ["Load fresh battle",()=>{const r=new Replay();r.unserialize(save!);b!.dispose();b=protectionPenetrationBattle(cfg,r);b.step(r.finishedTick!);}],
];
for(const [name,run] of commands){const button=document.createElement("button");button.textContent=name;button.onclick=run;document.body.append(button);}
w.closeProtectionPenetration=()=>b?.dispose();
