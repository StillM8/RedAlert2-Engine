import {
    createAresKillAttribution, resolveAresVeterancyRecipients,
    type AresKillAttribution, type AresVeterancyRecipient,
} from "@/extensions/ares/AresVeterancy";
import {validNpatchGarrisonRecipient,type GarrisonFiringAttribution} from "@/extensions/npatch/GarrisonFireAttribution";
import type { NpatchEdition } from "@/extensions/npatch/Edition";
import { VeteranLevel } from "./gameobject/unit/VeteranLevel";

export interface KillAttribution extends AresKillAttribution { firingPassenger?: any; firingGarrison?: GarrisonFiringAttribution; sourcePlayer?: any }

export function createKillAttribution(killer: any): KillAttribution {
    return { ...createAresKillAttribution(killer),
        ...(killer?.player!==undefined?{sourcePlayer:killer.player}:{}),
        firingPassenger: killer?.obj?.openToppedTrait?.getFiringPassenger?.(killer.weapon),
        ...(killer?.npatchGarrisonFiring ? {firingGarrison:killer.npatchGarrisonFiring} : {}) };
}

export function resolveKillRecipients(attribution: KillAttribution, game?: {
    rules?: { npatchEdition?: NpatchEdition; [key:string]: any };
    areFriendly?(source:any, target:any):boolean
}): readonly AresVeterancyRecipient[] {
    const {source, firingPassenger: passenger, spawner} = attribution;
    if (game?.rules?.npatchEdition !== "extended-169") return resolveAresVeterancyRecipients(attribution, game);
    if (attribution.firingGarrison) {
        return validNpatchGarrisonRecipient(attribution.firingGarrison)
            ? [{object:attribution.firingGarrison.occupant,multiplier:1}] : [];
    }
    let recipients: readonly AresVeterancyRecipient[];
    if (source?.isVehicle?.() &&
        source.rules.openTopped && source.rules.trainPassengers && passenger) {
        // NPExt #169, section 2.2: the firing infantry gets the kill
        // instead of the vehicle unless already elite or not trainable.
        const recipient = !passenger.isDestroyed && passenger.veteranTrait &&
            passenger.rules.trainable !== false && passenger.veteranLevel < VeteranLevel.Elite
            ? passenger : source;
        recipients = recipient.rules.trainable === false ? [] : [{object:recipient, multiplier:1}];
    } else if (source?.isAircraft?.() && source.rules?.spawned && source.rules.trainable &&
        source.veteranTrait && spawner?.isVehicle?.() && spawner.rules?.trainable &&
        spawner.veteranTrait && !spawner.isDestroyed && !spawner.isDisposed &&
        source.spawnLinkTrait?.getParent() === spawner) {
        // F22: both the linked aircraft and its live vehicle parent earn the
        // full cost-based award. This is not a split or a generic Ares
        // Experience.SpawnOwnerModifier. The two normal veteran traits each
        // apply their own rank cap and threshold.
        recipients = [{object:source, multiplier:1}, {object:spawner, multiplier:1}];
    } else {
        recipients = resolveAresVeterancyRecipients(attribution, game);
    }
    // F05 transfers a share of the actual controlled unit's award. A
    // passenger or airstrike designator credited instead of the unit is
    // not silently reattributed. Permanent capture has no controller.
    const ratio = game.rules.general?.veteran?.mindControllerGainExperienceRatio ?? 0;
    if (ratio <= 0 || !source?.rules.trainable) return recipients;
    const controller = source.mindControllableTrait?.getController?.();
    if (!controller || controller.isDestroyed) return recipients;
    const award = recipients.find(r => r.object === source);
    if (!award) return recipients;

    const awards = new Map(recipients.map(r => [r.object, r.multiplier]));
    if (ratio >= 1) awards.delete(source);
    else awards.set(source, award.multiplier * (1 - ratio));
    if (controller.rules.trainable && controller.veteranTrait) {
        awards.set(controller, (awards.get(controller) ?? 0) + award.multiplier * ratio);
    }
    return [...awards].map(([object, multiplier]) => ({object, multiplier}));
}
