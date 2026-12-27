import {
    SelfHealingTrait, SELF_HEALING_STATE_KEY, validateSelfHealingCombatState,
} from "@/game/gameobject/trait/SelfHealingTrait";
import { ObjectType } from "@/engine/type/ObjectType";
import { ZoneType } from "@/game/gameobject/unit/ZoneType";
import type { WorldObjectState, WorldStateSnapshot } from "./WorldStateSnapshot";

function invalid(reason: string, id: number): never {
    throw Error(`Invalid self-healing combat checkpoint ${id}: ${reason}`);
}
const legacyKey=(key: unknown): boolean => typeof key === "string" && /^SelfHealingTrait(?:[0-9]+)?$/.test(key);
const actualTraits=(actor: any): SelfHealingTrait[] =>
    (actor?.traits?.getAll?.() ?? []).filter((t: any)=>t instanceof SelfHealingTrait);

/** Bounded exact action-replay proof, not arbitrary rewind/relative timer
 * inference. Only recognized ordinary active ground Infantry/Vehicle
 * timers are accepted. Never manufacture a trait from a saved marker. A
 * legacy missing row is harmless only if the replay's actual timer is zero.
 * Validate before any world/player/trait mutation. */
export function preflightSelfHealingTimers(parsed: WorldStateSnapshot, game: any,
    resolveObject: (id:number)=>any, liveRecord: (actor:any)=>WorldObjectState,
    objectKey: (trait:any)=>string, strict: boolean): void {
    const records=[...parsed.objects,...parsed.limboObjects];
    const byId=new Map(records.map(r=>[r.id,r]));
    // A self-heal combat timer belongs only to a concrete object trait. A
    // forged world/house trait row cannot fall through to the generic loop.
    const misplaced=(key: unknown)=>key===SELF_HEALING_STATE_KEY || legacyKey(key);
    if (parsed.traits.some(t=>misplaced(t?.key)) ||
        parsed.players.some(player=>player.traits.some(t=>misplaced(t?.key))))
        invalid("timer appears outside object trait collection",-1);
    const actors=new Map<number,any>();
    for (const actor of game?.world?.getAllObjects?.() ?? []) actors.set(actor.id,actor);
    for (const player of game?.playerList?.getAll?.() ?? []) {
        for (const actor of player?.getOwnedObjects?.(true) ?? []) {
            if (actors.has(actor.id) && actors.get(actor.id)!==actor &&
                (actualTraits(actor).length || actualTraits(actors.get(actor.id)).length))
                invalid("duplicate replay actor",actor.id);
            actors.set(actor.id,actor);
        }
    }
    const isAlias=(key: unknown, traits: SelfHealingTrait[]): boolean => legacyKey(key) ||
        (key!==SELF_HEALING_STATE_KEY && traits.some(t=>key===t.constructor.name || key===objectKey(t)));
    const savedRows=new Map<number,ReturnType<typeof validateSelfHealingCombatState>>();
    for (const record of records) {
        const traits=actualTraits(actors.get(record.id) ?? resolveObject(record.id));
        if (record.traits.some(t=>isAlias(t?.key,traits)) ||
            record.attachedTraits?.some(t=>t?.key===SELF_HEALING_STATE_KEY || isAlias(t?.key,traits)))
            invalid("legacy alias or runtime-attached timer",record.id);
        const rows=record.traits.filter(t=>t?.key===SELF_HEALING_STATE_KEY);
        if (rows.length>1) invalid("duplicate timer row",record.id);
        if (rows.length) savedRows.set(record.id,validateSelfHealingCombatState(rows[0].state));
    }
    const candidates=new Set([...savedRows.keys(),...Array.from(actors.values())
        .filter(actor=>actualTraits(actor).length).map(actor=>actor.id)]);
    for (const id of candidates) {
        const actor=actors.get(id) ?? resolveObject(id);
        const traits=actualTraits(actor),saved=savedRows.get(id),record=byId.get(id);
        if (traits.length!==1) {
            if (saved || traits.length>1) invalid("timer is not uniquely factory installed",id);
            continue;
        }
        const trait=traits[0];
        if (objectKey(trait)!==SELF_HEALING_STATE_KEY) invalid("noncanonical timer trait key",id);
        const live=validateSelfHealingCombatState(trait.captureState());
        if (!saved) {
            if (live.combatTicks) invalid("omitted active timer or actor",id);
            continue;
        }
        if (!record || !actor || resolveObject(id)!==actor || actor.id!==id ||
            actor.name!==record.name || actor.type!==record.type)
            invalid("timer actor is unresolved",id);
        if (saved.combatTicks!==live.combatTicks) invalid("timer differs from independent replay",id);
        if (!saved.combatTicks) continue; // Existing zero/settled trait, no newly supported active phase.
        const delay=trait.getCombatDelayForCheckpoint(actor);
        const ordinary=actor.type===ObjectType.Infantry || actor.type===ObjectType.Vehicle;
        if (!strict || parsed.tick!==game.currentTick || !ordinary || !parsed.objects.includes(record) ||
            !record.spawned || !record.position || record.limbo!==undefined || actor.limboData ||
            actor.isSpawned!==true || actor.isDestroyed || actor.isDisposed || actor.isCrashing ||
            actor.rules?.consideredAircraft || actor.rules?.naval || actor.rules?.slaved || actor.rules?.enslaves ||
            actor.zone!==ZoneType.Ground || actor.tileElevation!==0 || actor.onBridge ||
            actor.warpedOutTrait?.isActive?.() || actor.empTrait?.isUnderEMP?.() ||
            actor.mindControllableTrait?.isActive?.() || actor.mindControllerTrait?.isActive?.() ||
            actor.transportTrait?.units?.length || actor.transportTrait?.hasQueuedEntry?.() ||
            actor.unitOrderTrait?.hasTasks?.() || !(actor.healthTrait?.getHitPoints?.()>0) ||
            !game.world.hasObjectId(id) || game.world.getObjectById(id)!==actor ||
            actor.owner?.getOwnedObjectById?.(id)!==actor || record.ownerIndex!==actor.owner.playerListIndex ||
            !game.rules.hasObject(actor.name,actor.type) || game.rules.getObject(actor.name,actor.type)!==actor.rules ||
            !Number.isSafeInteger(delay) || (delay as number)<saved.combatTicks)
            invalid("unsupported active ground timer, rule, actor, or replay boundary",id);
        if (JSON.stringify(record)!==JSON.stringify(liveRecord(actor)))
            invalid("actor body or rank differs from independent replay",id);
    }
}
