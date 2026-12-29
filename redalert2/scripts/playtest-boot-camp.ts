// The first Boot Camp level is won by its own trigger, not by eliminating a
// skirmish opponent. Issue normal player orders; all observations are read-only.
import type { Page } from "@playwright/test";
import { OrderType } from "../src/game/order/OrderType";

export async function playBootCamp(page: Page, gi: number) {
    const moveToStage = async (trigger: string) => {
        const from = await page.evaluate(({trigger, gi, move}) => {
            const d = (window as any).__ra2debug, g = d.game, soldier = g.getObjectById(gi), m = g.map.mapFile;
            if (!soldier?.isSpawned || soldier.owner !== d.localPlayer) throw Error("Original tagged GI is not available");
            const tag = m.tags.find((t: any) => t.triggerId === trigger);
            const targets = m.cellTags.filter((c: any) => c.tagId === tag?.id).map((c: any) => c.coords);
            // Use the middle of the authored zone rather than a possibly diagonal
            // edge cell: the normal pathfinder chooses the actual path.
            if (!targets.length) throw Error("No original area for Boot Camp step " + trigger);
            const target = targets[Math.floor(targets.length / 2)];
            d.actionsApi.orderUnits([gi], move, target.x, target.y);
            return { tick:g.currentTick, target, rx:soldier.tile.rx, ry:soldier.tile.ry };
        }, { trigger, gi, move: OrderType.Move });
        console.log("Boot Camp move", trigger, JSON.stringify(from));
        try {
            await page.waitForFunction(({trigger, after}) => {
                const g=(window as any).__ra2debug.game, t=g.triggers.triggerInstances.get(trigger);
                return g.currentTick>after && (!t || t.finished);
            }, {trigger, after:from.tick}, {timeout:125000, polling:100});
        } catch (error) {
            const current = await page.evaluate(gi => { const d=(window as any).__ra2debug, g=d.game, unit=g.getObjectById(gi);
                return { tick:g.currentTick, x:unit?.tile?.rx, y:unit?.tile?.ry, orders:d.gameScreen.replay.actionRecords.slice(-3).map((r:any)=>({type:r.actionType,tick:r.tick})) }; }, gi);
            throw Error("Boot Camp did not enter " + trigger + " after normal movement: " + JSON.stringify(current), {cause:error});
        }
    };
    await moveToStage("0751023C"); // scout the broken bridge
    const unit = await page.waitForFunction(() => {
        const d=(window as any).__ra2debug, g=d.game, unit=d.localPlayer.getOwnedObjects().find((o:any)=>o.rules.engineer && o.isSpawned && !o.isDestroyed && !o.transportTrait?.transporter);
        const hut=g.triggers.triggerInstances.get("0922739C")?.targets.find((o:any)=>o.name==="CABHUT" && o.isSpawned && o.cabHutTrait?.canRepairBridge());
        return unit && hut && { engineer:unit.id, hut:hut.id, tick:g.currentTick };
    }, undefined, {timeout:85_000, polling:100}).catch(async error => {
        const state = await page.evaluate(() => {
            const d=(window as any).__ra2debug, g=d.game;
            const view=(o:any)=>({name:o.name, owner:o.owner?.houseName, tile:o.tile&&[o.tile.rx,o.tile.ry], spawned:o.isSpawned, repairable:o.cabHutTrait?.canRepairBridge(), count:o.transportTrait?.units?.length, idle:o.unitOrderTrait?.isIdle(), moveResult:o.moveTrait?.lastMoveResult});
            const list=g.world.getAllObjects().filter((o:any)=>o.rules?.engineer||["SHAD","CABHUT"].includes(o.name)).map(view);
            const triggers=["0751023C","08FD02AC","07C412F4","0922739C"].map(k=>{const t=g.triggers.triggerInstances.get(k);return [k,t&&[t.disabled,t.finished]];});
            return {tick:g.currentTick,list,triggers,local:d.localPlayer.houseName,teams:g.teamRuntime?.captureState(), flag:g.triggers?.getLocalVariable?.(0)};
        });
        throw Error("Original engineer/bridge step did not become actionable: "+JSON.stringify(state), {cause:error});
    });
    const repair = await unit.jsonValue() as {engineer:number; hut:number; tick:number};
    await page.evaluate(({repair, order}) => (window as any).__ra2debug.actionsApi.orderUnits([repair.engineer], order, repair.hut), {repair, order:OrderType.Repair});
    console.log("Boot Camp engineer was ordered to repair the broken bridge", repair);
    await page.waitForFunction(({hut, tick}) => {
        const g=(window as any).__ra2debug.game, b=g.getObjectById(hut), t=g.triggers.triggerInstances.get("0922739C");
        return g.currentTick>tick && !b?.cabHutTrait?.canRepairBridge() && (!t || t.finished);
    }, repair, {timeout:125000,polling:100});
    await moveToStage("08FA93FC"); // enter practice range
    const attack = async(name:string,count:number) => {
        const targets=await page.evaluate(({name,count}) => {
            const d=(window as any).__ra2debug,g=d.game;
            const a=g.world.getAllObjects().filter((o:any)=>o.name===name && o.owner?.houseName==="BadGuy1 House" && o.isSpawned && !o.isDestroyed && o.healthTrait?.getHitPoints()>0);
            if(a.length!==count)throw Error("Wrong number of original live Boot Camp targets: "+a.length+" for "+name);
            return a.map((o:any)=>o.id);
        },{name,count});
        for(const target of targets){
            await page.evaluate(({target,gi,attack})=>(window as any).__ra2debug.actionsApi.orderUnits([gi],attack,target),{target,gi,attack:OrderType.Attack});
            console.log("Boot Camp ordered the selected GI to engage",name,target);
            await page.waitForFunction(target=>{
                const w=(window as any).__ra2debug.game.world;
                if(!w.hasObjectId(target))return true;
                const o=w.getObjectById(target);
                return o.isDestroyed || !o.isSpawned || o.healthTrait?.getHitPoints()<=0;
            },target,{timeout:125000,polling:100});
        }
    };
    await attack("CAMSC12",2);
    await moveToStage("07B499AC");
    await attack("CAMSC13",1);
    const result=await page.waitForFunction(()=>{
        const d=(window as any).__ra2debug, g=d.game, result=g.getCampaignResult?.()??g.campaignResult;
        if(g.status!==2) return false;
        if(!result?.victory || !result.scripted || result.outcome!=="win" || result.house!==d.localPlayer || d.localPlayer.defeated) throw Error("Campaign ended without authored player victory");
        return {tick:g.currentTick,house:d.localPlayer.houseName,next:result.nextScenario??null};
    },undefined,{timeout:120000,polling:100});
    console.log("PASS: Boot Camp original training mission victory:",await result.jsonValue());
}
