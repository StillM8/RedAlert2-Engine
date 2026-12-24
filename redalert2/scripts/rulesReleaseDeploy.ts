// Observe a normal player's actual deploy order. Never create a replacement
// object, rebuild rules, change ownership, or inject a successful outcome.
import { EventType } from "../src/game/event/EventType";
import { OrderType } from "../src/game/order/OrderType";
import { DeployOrder } from "../src/game/order/DeployOrder";
import { ObjectType } from "../src/engine/type/ObjectType";
import type { RunningRulesScenario } from "./rulesReleaseScenario";

export function observeReleaseDeploy({ game, player, unit, actions, step }: RunningRulesScenario, targeted = false) {
    const target: string = unit.rules.deploysInto;
    if (!target) throw Error("Qualification unit has no DeploysInto setting");
    const registered = game.rules.hasObject(target, ObjectType.Building);
    for (let i = 0; i < 45; i++) step(); // finish the previous normal move
    const tracked = () => ({
        credits: player.credits,
        objects: player.getOwnedObjects().filter((obj:any) => obj.isSpawned).map((o:any) => ({
            id:o.id, type:o.name, owner:o.owner.name, x:o.tile.rx, y:o.tile.ry, hp:o.healthTrait?.getHitPoints(),
        })).sort((a,b)=>a.id-b.id),
    });
    const before = tracked();
    const denials: {source:string; target:string; code:string}[] = [];
    const morphs: string[] = [];
    const stopDeny = game.events.subscribe(EventType.DeployNotAllowed, event => {
        if(event.target===unit) denials.push({source:event.target.name, target:event.issue?.target ?? "", code:event.issue?.code ?? ""});
    });
    const stopMorph = game.events.subscribe(EventType.ObjectMorph, event => {
        if(event.from===unit) morphs.push(event.to.name);
    });
    try {
        const preview = new DeployOrder(game, true).set(unit, game.createTarget(unit, unit.tile)) as DeployOrder;
        if (!preview.isValid() || preview.isAllowed() !== registered || denials.length) {
            throw Error("Hovering on the unit gave incorrect deploy availability or emitted an order rejection");
        }
        preview.getPointerType(); // an unresolved target must not throw just by hovering
        if (targeted) actions.orderUnits([unit.id], OrderType.Deploy, unit.id);
        else actions.orderUnits([unit.id], OrderType.DeploySelected);
        for (let i=0; i<180 && !denials.length && !morphs.length; i++) step();
        const after = tracked();
        if(registered) {
            const building = player.getOwnedObjects().find((o:any)=>o.name===target && o.isSpawned && o.isBuilding() && o.owner===player);
            if(!building || morphs.length!==1 || morphs[0]!==target || denials.length || unit.isSpawned)
                throw Error("The valid deploy order did not morph into exactly its registered owned building");
            return {target, registered, morphs, denials, unchanged:false, subsequentMove:false, tick:game.currentTick};
        }
        if(JSON.stringify(before)!==JSON.stringify(after) || !unit.isSpawned || unit.owner!==player || morphs.length
            || denials.length!==1 || denials[0].code!=="UNRESOLVED_DEPLOY_TARGET" || denials[0].target!==target)
            throw Error("Invalid deploy did not reject once while preserving the player's credits and exact owned objects");
        const end={x:unit.tile.rx+1,y:unit.tile.ry};
        actions.orderUnits([unit.id],OrderType.Move,end.x,end.y,false);
        for(let i=0;i<300 && (unit.tile.rx!==end.x || unit.tile.ry!==end.y);i++) step();
        if(!unit.isSpawned || unit.owner!==player || unit.tile.rx!==end.x || unit.tile.ry!==end.y)
            throw Error("The match stopped accepting orders after the invalid deployment");
        return {target, registered, morphs, denials, unchanged:true, subsequentMove:true, tick:game.currentTick};
    } finally { stopDeny(); stopMorph(); }
}
