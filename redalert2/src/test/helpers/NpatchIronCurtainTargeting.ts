import {protectionPenetrationBattle,type PenetrationConfig} from "@/test/helpers/PhobosProtectionPenetration";
import {OrderType} from "@/game/order/OrderType";
import {AttackOrder} from "@/game/order/AttackOrder";
import {Replay} from "@/network/gamestate/Replay";

export function startNpatchIronCurtainTargeting(cfg:PenetrationConfig={},resume?:Replay){
    const b=protectionPenetrationBattle(cfg,resume),objects=b.game.world.getAllObjects() as any[];
    const actor=objects.find(o=>o.name==="VAN"),subject=objects.find(o=>o.name==="TARGET"),fort=objects.find(o=>o.name==="FORT"),plain=objects.find(o=>o.name==="PLAIN");
    if(!actor||!subject||!fort||!plain)throw Error("Missing test subjects");
    const order=(target:any,force=false)=>new AttackOrder(b.game,{forceAttack:force,noIvanBomb:true}).set(actor,b.game.createTarget(target,target.tile));
    const issue=(target:any,force=false)=>b.actions.orderUnits([actor.id],force?OrderType.ForceAttack:OrderType.Attack,target.id);
    return {...b,actor,subject,fort,plain,order,issue};
}

