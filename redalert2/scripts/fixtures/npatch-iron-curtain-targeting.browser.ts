import {startNpatchIronCurtainTargeting as start} from "@/test/helpers/NpatchIronCurtainTargeting";
import type {PenetrationConfig} from "@/test/helpers/PhobosProtectionPenetration";
import {Replay} from "@/network/gamestate/Replay";
import {PointerType} from "@/engine/type/PointerType";
import {EventType} from "@/game/event/EventType";
let b:ReturnType<typeof start>|undefined,cfg:PenetrationConfig={},saved:string|undefined;
const w=window as any;
w.mountIron=(c:PenetrationConfig)=>{b?.dispose();cfg=c;b=start(c);};
w.protectIron=()=>b!.protect(cfg.protection==="force"?"force":"iron");
w.readIron=()=>b!.read();
const victim=()=>cfg.protection==="force"?b!.fort:b!.subject;
w.inspectIron=(force:boolean)=>{
    const order=b!.order(victim(),force);
    return {valid:order.isValid(),noAction:order.getPointerType(false,[b!.actor])===PointerType.NoAction};
};
w.issueIron=(force:boolean)=>b!.issue(victim(),force);
w.advanceIron=(n:number)=>{const frames=[];for(let i=0;i<n;i++){b!.step();frames.push(b!.read());}return frames;};
w.eventsIron=()=>b!.events;
w.tasksIron=()=>b!.actor.unitOrderTrait.getTasks().map((t:any)=>t.constructor.name);
w.saveIron=()=>{saved=b!.snapshot();};
w.coldIron=()=>{const r=new Replay();r.unserialize(saved!);b!.dispose();b=start(cfg,r);b.step(r.finishedTick!);return b.read();};
w.runAiIron=()=>{
    b?.dispose();cfg={stock:true,npatch:true,aiControl:true,duration:35};b=start(cfg);
    const impacts:number[][]=[];b.game.events.subscribe(EventType.WarheadDetonate,(e:any)=>{if(e.sourceObject===b!.plain)impacts.push([e.centerTile.rx,e.centerTile.ry]);});
    b.actions.activateSuperWeapon("Iron",{rx:b.actor.tile.rx,ry:b.actor.tile.ry});b.step(26);
    return {protected:b.actor.invulnerableTrait.isIronCurtained(),ai:b.plain.owner.isAi,hp:b.actor.healthTrait.getHitPoints(),
        target:b.actor.id,actual:b.plain.attackTrait.captureState().currentTargetId,tile:[b.actor.tile.rx,b.actor.tile.ry],impacts,events:b.events};
};
w.closeIron=()=>b?.dispose();
