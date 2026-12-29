import type {Page} from "@playwright/test";
import {ActionType} from "../src/game/action/ActionType";
import {OrderType} from "../src/game/order/OrderType";
import {EventType} from "../src/game/event/EventType";

/** Actual paid, owned MO 3.3.6 Archer/Bio Reactor lifecycle. It deliberately
 * does not infer the correct bonus from disputed runtime state: read the
 * exact installed authored ExtraPower field, then demand its observed
 * integer delta from a live normal boarding and exit. A baseline mismatch
 * is red only after both actions/events, not just a parsed-rule discrepancy. */
export async function verifyActualMentalOmegaBioReactor(page:Page,actorId:number,reactorId:number){
    const receipt=await page.evaluateHandle(async ({actorId,reactorId,selectionAction,orderAction,occupy,deploy,powerEvent,evacuateEvent})=>{
        const enginePath="/src/engine/Engine.ts",damagePath="/src/test/helpers/OwnedWeaponDamageEvidence.ts",
            orderPath="/src/test/helpers/OwnedUntargetedOrderEvidence.ts";
        const {Engine}=await import(enginePath);
        const {findOwnedTargetOrderTick}=await import(damagePath);
        const {findOwnedUntargetedOrderTick}=await import(orderPath);
        const d=(window as any).__ra2debug,g=d.game,p=d.localPlayer;
        const a=g.getObjectById(actorId),b=g.getObjectById(reactorId),trait=p.powerTrait;
        const ini=Engine.getRequiredIni("rulesmo.ini").getSection("YAPOWR"),source=Engine.vfs.explain("rulesmo.ini").winner;
        const expected=ini?.getNumber("ExtraPower"),base=ini?.getNumber("Power"),hp=ini?.getNumber("Strength");
        if(source?.archive?.toLowerCase()!=="expandmo99.mix"||expected!==50||base!==150||hp!==750||
            !ini?.getBool("InfantryAbsorb")||ini?.getBool("UnitAbsorb")||ini?.getNumber("Passengers")!==5)
            throw Error("Missing exact installed 3.3.6 MO Bio Reactor definition");
        // The ordinary limbo lifecycle removes a garrisoned actor from
        // the World object map, but preserves the very same owned object.
        const sameActor=()=>a?.owner===p&&p.getOwnedObjects(true).includes(a)&&
            (a.isSpawned?g.world.hasObjectId(actorId)&&g.getObjectById(actorId)===a:!g.world.hasObjectId(actorId));
        const snapshot=()=>{
            if(!sameActor()||!b?.isSpawned||b.isDestroyed||b.owner!==p||a.isDestroyed||p.defeated||g.status===2)throw Error("Actual paid actor, reactor or live match lost");
            const state=trait.debugGetState();
            return {tick:g.currentTick,power:state.power,drain:state.drain,hostPower:trait.powerByObject.get(b),
                reactorHp:b.healthTrait.getHitPoints(),actorHp:a.healthTrait.getHitPoints(),actorSpawned:a.isSpawned,
                roster:b.garrisonTrait.getOccupantsInEntryOrder().map((u:any)=>u.id),
                other:p.getOwnedObjects().filter((u:any)=>u.isBuilding()&&u!==b).map((u:any)=>({id:u.id,hp:u.healthTrait.getHitPoints(),power:trait.powerByObject.get(u)??null})).sort((x:any,y:any)=>x.id-y.id)};
        };
        if(a?.name!=="HARP"||!a.isInfantry()||!a.isSpawned||b?.name!=="YAPOWR"||!b.garrisonTrait||
            b.rules.power!==base||b.rules.strength!==hp||b.garrisonTrait.getAvailableOccupantSlots()!==5||
            !b.garrisonTrait.canAcceptOccupant(a,g)||a.healthTrait.getHitPoints()!==150)
            throw Error("Cannot legitimately board the paid Archer in the paid full-health reactor");
        const before=snapshot();if(before.hostPower!==base||before.reactorHp!==hp||before.roster.length||before.other.length!==2)
            throw Error("Reactor not an isolated full-health empty base-power control: "+JSON.stringify(before));
        const firstRecord=d.gameScreen.replay.actionRecords.length,playerId=g.getPlayerNumber(p);
        const binding={playerId,minimumTick:before.tick,actorId,targetId:reactorId,selectionAction,orderAction,order:occupy};
        const trace={actorId,reactorId,source:source.archive,expected,base,authoredCapacity:5,runtimeBonus:b.rules.occupantsPowerBonus,
            before,powers:[] as any[],evacuations:[] as any[],observerError:null as string|null,
            snapshot,enterOrderTick:()=>findOwnedTargetOrderTick(d.gameScreen.replay.actionRecords.slice(firstRecord),binding),
            issueExit:()=>{},exitOrderTick:()=>undefined as number|undefined,close:()=>{}};
        const stopPower=g.events.subscribe(powerEvent,(e:any)=>{
            if(e.target!==p)return;
            // Observers must never throw through the authoritative event loop.
            try{const s=snapshot();trace.powers.push({...s,eventPower:e.power,eventDrain:e.drain});}
            catch(error){trace.observerError=String(error);}
        });
        const stopEvacuate=g.events.subscribe(evacuateEvent,(e:any)=>{
            if(e.target===b&&e.player===p){try{trace.evacuations.push(snapshot());}catch(error){trace.observerError=String(error);}}
        });
        trace.close=()=>{stopPower();stopEvacuate();};
        trace.issueExit=()=>{
            const s=snapshot();if(s.roster.length!==1||s.roster[0]!==actorId||s.actorSpawned)throw Error("Archer is not the sole real reactor occupant");
            const count=d.gameScreen.replay.actionRecords.length;
            trace.exitOrderTick=()=>findOwnedUntargetedOrderTick(d.gameScreen.replay.actionRecords.slice(count),
                {playerId,minimumTick:s.tick,actorId:reactorId,selectionAction,orderAction,order:deploy});
            d.actionsApi.orderUnits([reactorId],deploy);
        };
        d.actionsApi.orderUnits([actorId],occupy,reactorId);
        return trace;
    },{actorId,reactorId,selectionAction:ActionType.SelectUnits,orderAction:ActionType.OrderUnits,
        occupy:OrderType.Occupy,deploy:OrderType.DeploySelected,powerEvent:EventType.PowerChange,evacuateEvent:EventType.BuildingEvacuate});
    try {
        const before=await receipt.evaluate(v=>({actor:v.actorId,reactor:v.reactorId,expected:v.expected,base:v.base,runtimeBonus:v.runtimeBonus,source:v.source,...v.before}));
        console.log("MO actual empty Bio Reactor baseline",JSON.stringify(before));
        const enteredHandle=await page.waitForFunction(v=>{
            if(v.observerError)throw Error(v.observerError);
            const s=v.snapshot(),orderTick=v.enterOrderTick();
            if(orderTick===undefined||s.actorSpawned||s.roster.length!==1||s.roster[0]!==v.actorId)return false;
            const event=v.powers.find((e:any)=>e.tick>=orderTick&&e.roster.length===1&&e.roster[0]===v.actorId&&
                !e.actorSpawned&&e.eventPower===s.power&&e.eventDrain===s.drain&&e.hostPower===s.hostPower);
            if(!event)return false;
            return {...s,orderTick,eventTick:event.tick,eventPower:event.eventPower};
        },receipt,{timeout:90_000,polling:100});
        const entered=await enteredHandle.jsonValue();
        console.log("MO actual occupied Bio Reactor live power receipt",JSON.stringify(entered));
        await receipt.evaluate(v=>v.issueExit());
        const exitedHandle=await page.waitForFunction(v=>{
            if(v.observerError)throw Error(v.observerError);
            const s=v.snapshot(),orderTick=v.exitOrderTick();
            if(orderTick===undefined||!s.actorSpawned||s.roster.length)return false;
            const evac=v.evacuations.find((e:any)=>e.tick>=orderTick&&!e.roster.length&&e.actorSpawned);
            const event=v.powers.find((e:any)=>e.tick>=orderTick&&!e.roster.length&&e.actorSpawned&&e.eventPower===s.power&&
                e.eventDrain===s.drain&&e.hostPower===s.hostPower);
            if(!event||!evac)return false;
            return {...s,orderTick,eventTick:event.tick,evacuateTick:evac.tick,eventPower:event.eventPower};
        },receipt,{timeout:90_000,polling:100});
        const exited=await exitedHandle.jsonValue();
        console.log("MO actual evacuated Bio Reactor live power receipt",JSON.stringify(exited));
        const control=JSON.stringify(before.other);
        if(entered.reactorHp!==before.reactorHp||exited.reactorHp!==before.reactorHp||entered.actorHp!==before.actorHp||exited.actorHp!==before.actorHp||
            entered.drain!==before.drain||exited.drain!==before.drain||JSON.stringify(entered.other)!==control||JSON.stringify(exited.other)!==control)
            throw Error("Power receipt contaminated by other building, health or drain changes");
        const observed={ownerEnter:entered.power-before.power,ownerExit:exited.power-entered.power,
            hostEnter:entered.hostPower-before.hostPower,hostExit:exited.hostPower-entered.hostPower};
        console.log("MO real Bio Reactor authored versus actual power delta",JSON.stringify({expected:before.expected,runtimeBonus:before.runtimeBonus,observed}));
        if(observed.ownerEnter!==before.expected||observed.hostEnter!==before.expected||observed.ownerExit!==-before.expected||
            observed.hostExit!==-before.expected||exited.power!==before.power||exited.hostPower!==before.base)
            throw Error("Actual MO Bio Reactor authored ExtraPower mismatch after real boarding and evacuation: "+JSON.stringify(observed));
        console.log("PASS: actual MO purchased Archer boarded/evacuated purchased Bio Reactor with exact authored ExtraPower");
    }catch(error){
        console.log("MO retained Bio Reactor receipt",JSON.stringify(await receipt.evaluate(v=>({snapshot:v.snapshot(),powers:v.powers,evacuations:v.evacuations,observerError:v.observerError})).catch(()=>({contextGone:true}))));
        throw error;
    }finally{await receipt.evaluate(v=>v.close()).catch(()=>{});await receipt.dispose();}
}
