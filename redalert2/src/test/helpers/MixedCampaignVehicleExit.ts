import {campaignRedeployBattle as make} from "./PhobosCampaignRedeploy";
import {Replay} from "@/network/gamestate/Replay";
import {captureWorldState} from "@/game/state/WorldStateSnapshot";
import {captureExtensionState} from "@/game/state/ExtensionStateSnapshot";
import {ObjectType} from "@/engine/type/ObjectType";
import {QueueType} from "@/game/player/production/ProductionQueue";
type Battle=ReturnType<typeof make>;
const same=(a:unknown,b:unknown)=>JSON.stringify(a)===JSON.stringify(b);
const config=(profile:string)=>({mixedExit:true,stock:profile==="stock"||profile==="npatch",npatch:profile==="npatch"||profile==="combined",
    mapFlag:"no",action:1,actionOwner:"Guard" as const,actionDelay:2,secondAction:0,secondDelay:10});
function actors(b:Battle){const all=b.game.world.getAllObjects() as any[];
    return {u:all.find(o=>o.name==="COURIER"&&o.owner===b.local),host:all.find(o=>o.name==="FIELD"&&o.owner===b.local)};}
function view(b:Battle){
    const {u,host}=actors(b),world=captureWorldState(b.game);
    const orders=world.objects.find(o=>o.id===u?.id)?.traits.find(tr=>tr.key==="UnitOrderTrait")?.state as any;
    return {tick:b.game.currentTick,hash:b.game.getHash(),wallet:b.local.credits,built:b.local.getUnitsBuilt(ObjectType.Vehicle),
        id:u?.id,price:u?.purchaseValue,hp:u?.healthTrait.getHitPoints(),cell:u?[u.tile.rx,u.tile.ry]:null,
        delivering:host.factoryTrait.deliveringUnit?.id??null,task:orders?.tasks?.[0]?.type??null,
        enabled:b.read().repacks,launch:b.read().launchRepacks,first:b.read().actionFlag,second:b.read().secondFlag,
        witness:b.game.phobosCampaignRedeploy?.snapshot()??null};
}
function buy(b:Battle){b.step(10);b.actions.queueForProduction(QueueType.Vehicles,ObjectType.Vehicle,"COURIER",1);b.wait(()=>!!actors(b).u);return b.game.currentTick;}
export function mixedCampaignVehicleExit(profile:string){
    const cfg=config(profile),a=make(cfg);let b:Battle|undefined,c:Battle|undefined;
    try{
        const born=buy(a);a.step(4);const start=view(a),r=new Replay();r.unserialize(a.snapshot());b=make(cfg,r);b.step(start.tick);
        const initial=same(start,view(b))&&same(captureWorldState(a.game),captureWorldState(b.game))&&same(captureExtensionState(a.game),captureExtensionState(b.game));
        let clear=0,free=0,settled=0,second=0,paired=0,equal=true;
        for(;a.game.currentTick<175;){a.step();b.step();const x=view(a);paired++;if(!same(x,view(b)))equal=false;
            if(x.cell?.[0]===24&&!clear)clear=x.tick;if(x.delivering===null&&!free)free=x.tick;
            if(x.task===null&&!settled)settled=x.tick;if(x.second&&!second)second=x.tick;}
        const end=view(a),r2=new Replay();r2.unserialize(a.snapshot());c=make(cfg,r2);c.step(end.tick);
        return {profile,born,start,clear,free,settled,second,paired,equal,initial,end,settledCold:same(end,view(c)),
            world:same(captureWorldState(a.game),captureWorldState(b.game)),ext:same(captureExtensionState(a.game),captureExtensionState(b.game))};
    }finally{c?.dispose();b?.dispose();a.dispose();}
}
export function pendingRedeployTamper(kind:string){
    const cfg=config("combined"),a=make(cfg);let b:Battle|undefined;
    try{
        buy(a);a.step(4);const tick=a.game.currentTick,goodWorld=captureWorldState(a.game),goodExt=captureExtensionState(a.game);
        const r=new Replay();r.unserialize(a.snapshot());const e=(r.extensionState as any),s=e.triggerState,rows=s.instances,idx=rows.findIndex((x:any)=>x.id==="SECOND");
        if(idx<0)throw Error("Missing actual pending campaign action");
        const row=rows[idx];switch(kind){
            case "disable":row.disabled=true;break;case "omit":rows.splice(idx,1);break;case "duplicate":rows.push({...row});break;
            case "retire":rows.splice(idx,1);s.retired.triggers.push("SECOND");break;
            case "unretire-first":s.retired.triggers=s.retired.triggers.filter((s:string)=>s!=="REDEPLOY");break;
            case "retire-tag":s.retired.tags.push("SECOND_TAG");break;case "pending-tag":s.pendingTagDestructions.push("SECOND_TAG");break;
            case "event-progress":row.conditionProgress[0].state={...row.conditionProgress[0].state,elapsed:0};break;
            default:throw Error("Unknown lifecycle case");
        }
        (r.worldState as any).players.find((p:any)=>p.index===a.local.playerListIndex).credits=9999;
        b=make(cfg,r);let rejected=false;try{b.step(tick);}catch(err){rejected=String(err).includes("Phobos campaign redeploy trigger lifecycle mismatch");}
        return {kind,rejected,world:same(goodWorld,captureWorldState(b.game)),ext:same(goodExt,captureExtensionState(b.game)),wallet:b.local.credits};
    }finally{b?.dispose();a.dispose();}
}
