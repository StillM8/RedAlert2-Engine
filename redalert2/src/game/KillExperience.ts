import {
    createAresKillAttribution, resolveAresVeterancyRecipients,
    type AresKillAttribution, type AresVeterancyRecipient,
} from "@/extensions/ares/AresVeterancy";
import type { NpatchEdition } from "@/extensions/npatch/Edition";
import { VeteranLevel } from "./gameobject/unit/VeteranLevel";

export interface KillAttribution extends AresKillAttribution { firingPassenger?: any }

export function createKillAttribution(killer: any): KillAttribution {
    return { ...createAresKillAttribution(killer),
        firingPassenger: killer?.obj?.openToppedTrait?.getFiringPassenger?.(killer.weapon) };
}

export function resolveKillRecipients(attribution: KillAttribution, game?: {
    rules?: { npatchEdition?: NpatchEdition; [key:string]: any };
    areFriendly?(source:any, target:any):boolean
}): readonly AresVeterancyRecipient[] {
    const {source, firingPassenger: passenger} = attribution;
    if (game?.rules?.npatchEdition === "extended-169" && source?.isVehicle?.() &&
        source.rules.openTopped && source.rules.trainPassengers && passenger) {
        // NPExt #169, section 2.2: the firing infantry gets the kill
        // instead of the vehicle unless already elite or not trainable.
        const recipient = !passenger.isDestroyed && passenger.veteranTrait &&
            passenger.rules.trainable !== false && passenger.veteranLevel < VeteranLevel.Elite
            ? passenger : source;
        return recipient.rules.trainable === false ? [] : [{object:recipient, multiplier:1}];
    }
    return resolveAresVeterancyRecipients(attribution, game);
}
