import type { NpatchEdition } from "./Edition";
import { isOrdinaryGarrisonWeaponHost } from "@/game/gameobject/trait/GarrisonOccupyWeapon";
import { WeaponType } from "@/game/WeaponType";

export interface GarrisonFiringAttribution {
    occupant: any;
    owner: any;
}

/** Only an actual dynamically selected ordinary host primary is a
 * garrison occupant's shot. Bind it at Weapon.fire, not at impact. */
export function captureNpatchGarrisonFiringAttribution(
    edition: NpatchEdition | undefined, host: any, weapon: any,
): GarrisonFiringAttribution | undefined {
    if (edition !== "extended-169" || !isOrdinaryGarrisonWeaponHost(host) ||
        weapon?.type !== WeaponType.Primary || host.armedTrait?.primaryWeapon !== weapon ||
        weapon.rules?.spawner || weapon.rules?.limboLaunch || weapon.rules?.isSonic ||
        weapon.rules?.isMagBeam || weapon.rules?.aresWeaponVisuals?.waveIsLaser ||
        weapon.rules?.aresWeaponVisuals?.waveIsBigLaser || weapon.warhead?.rules?.sonic ||
        weapon.warhead?.rules?.temporal || weapon.warhead?.rules?.parasite ||
        weapon.warhead?.rules?.mindControl || weapon.warhead?.rules?.isLocomotor ||
        weapon.warhead?.rules?.nukeMaker) return undefined;
    const selected = host.garrisonTrait.getOccupantWeaponSource();
    if (!selected || selected.name.toLowerCase() !== weapon.name.toLowerCase()) return undefined;
    const occupant = host.garrisonTrait.getOccupantsInEntryOrder().find((o:any)=>o.id===selected.id);
    if (!occupant?.isInfantry?.() || occupant.isDestroyed || occupant.isDisposed ||
        occupant.isSpawned || !occupant.owner || !Number.isSafeInteger(occupant.owner.playerListIndex) ||
        occupant.owner.playerListIndex < 0) return undefined;
    return {occupant, owner:occupant.owner};
}

/** The emitted projectile remembers its actual shooter even after exit.
 * An invalid/dead/changed-owner shooter cannot donate the kill to another. */
export function validNpatchGarrisonRecipient(source: GarrisonFiringAttribution): boolean {
    const {occupant,owner} = source;
    return occupant?.isInfantry?.() === true && !occupant.isDestroyed && !occupant.isDisposed &&
        occupant.owner === owner && !!occupant.veteranTrait && occupant.rules?.trainable !== false;
}
