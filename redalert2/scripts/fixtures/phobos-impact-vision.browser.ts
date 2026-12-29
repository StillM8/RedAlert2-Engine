import {visionBattle,type VisionConfig} from "@/test/helpers/PhobosImpactVision";
import {EventType} from "@/game/event/EventType";
import {Replay} from "@/network/gamestate/Replay";
const w=window as any;
let g:ReturnType<typeof visionBattle>|undefined,config:VisionConfig={},saved:Uint8Array|undefined;
let events:{cover:number;clear:number;labels:number;atLabel?:boolean[]}={cover:0,clear:0,labels:0};
function listen(){
    const b=g!;events={cover:0,clear:0,labels:0};
    b.game.mapShroudTrait.getPlayerShroud(b.amber).onChange.subscribe((e:any)=>{if(e.type==="cover")events.cover++;});
    b.game.mapShroudTrait.getPlayerShroud(b.blue).onChange.subscribe((e:any)=>{if(e.type==="clear")events.clear++;});
    b.game.events.subscribe(EventType.PhobosImpactCreditDisplay,()=>{events.labels++;events.atLabel=b.read().far;});
}
w.mountImpactVision=(cfg:VisionConfig)=>{
    g?.dispose();config=cfg;g=visionBattle(cfg);saved=undefined;listen();
};
w.readImpactVision=()=>({...g?.read(),events,defeated:g?.defeated?.defeated,departedSeen:g?.defeated? !g.game.mapShroudTrait.getPlayerShroud(g.defeated).isShrouded(g.remote):null});
w.advanceImpactVision=(n:number)=>g!.step(n);
const buttons:[string,()=>void][]=[
    ["Order survey strike",()=>g!.fire()],["Advance a turn",()=>g!.step()],["Advance 45 turns",()=>g!.step(45)],
    ["Resign remote player",()=>{g!.resignOther();g!.step(72);}],
    ["Save in-flight battle",()=>{saved=g!.snapshot();}],
    ["Reload in fresh battle",()=>{const replay=new Replay();replay.unserialize(saved!);g!.dispose();g=visionBattle(config,replay);g.step(replay.finishedTick!);listen();}]
];
for(const [name,action] of buttons){const button=document.createElement("button");button.innerText=name;button.onclick=action;document.body.append(button);}
w.closeImpactVision=()=>g?.dispose();
