import {noManualMoveBattle,type NoManualMoveConfig} from "@/test/helpers/PhobosNoManualMove";
import {Replay} from "@/network/gamestate/Replay";
const w=window as any;
let b:ReturnType<typeof noManualMoveBattle>|undefined,cfg:NoManualMoveConfig={},save:string|undefined;
w.mountNoManualMove=(config:NoManualMoveConfig)=>{b?.dispose();cfg=config;b=noManualMoveBattle(config);b.step(2);save=undefined;};
w.readNoManualMove=()=>b!.read();
w.noManualMoveCursor=(indices:number[],force=false,minimap=false)=>b!.cursor(indices,force,minimap);
w.noManualMoveTrace=(n:number)=>{const a=[];for(let i=0;i<n;i++){b!.step();a.push(b!.read());}return a;};
w.noManualMoveUntil=(index:number,cell:string)=>{b!.until(()=>b!.read().subjects[index].cell.join(",")===cell);return b!.read();};
w.noManualMoveUntilChanged=(index:number,pos:string)=>{b!.until(()=>b!.read().subjects[index].pos.join(",")!==pos);return b!.read();};
w.noManualMoveTraceUntilDamage=(max:number)=>{const rows=[];for(let i=0;i<max&&b!.read().enemy.hp===4000;i++){b!.step();rows.push(b!.read());}return rows;};
const orders:[string,()=>void][]=[
    ["Click tank movement",()=>{w.noManualMoveEvent=b!.cursor([0],false,false,true);}],
    ["Click mixed movement",()=>{w.noManualMoveEvent=b!.cursor([0,1,2],false,false,true);}],
    ["Move ground infantry",()=>{b!.move([1]);}],
    ["Force move ground infantry",()=>{b!.move([1],24,25,true);}],
    ["Force move both locked units",()=>{b!.move([0,1],25,23,true);}],
    ["Move tank to enemy",()=>{b!.explicitMoveToEnemy(0);}],
    ["Force move infantry to enemy",()=>{b!.explicitMoveToEnemy(1,true);}],
    ["Attack with tank",()=>{b!.attack(0);}],
    ["Attack with infantry",()=>{b!.attack(1);}],
    ["Override pursuit with manual move",()=>{b!.move([0],19,20,true);b!.step();}],
    ["Queue locked move",()=>{b!.queuedMove([0,1]);}],
    ["Queue locked force move",()=>{b!.queuedMove([0,1],true);}],
    ["Queue free move",()=>{b!.queuedMove([2]);}],
    ["Queue free force move",()=>{b!.queuedMove([2],true);}],
    ["Train locked infantry to rally",()=>{b!.produce();b!.until(()=>b!.read().produced.length===1);b!.step(220);}],
    ["Manually move produced unit",()=>{b!.moveProduced();}],
    ["Save battle",()=>{save=b!.snapshot();}],
    ["Load fresh battle",()=>{const r=new Replay();r.unserialize(save!);b!.dispose();b=noManualMoveBattle(cfg,r);b.step(r.finishedTick!);}],
];
for(const [name,run] of orders){const button=document.createElement("button");button.textContent=name;button.onclick=run;document.body.append(button);}
w.closeNoManualMove=()=>b?.dispose();
