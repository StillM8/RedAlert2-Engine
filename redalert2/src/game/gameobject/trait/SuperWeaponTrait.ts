import { ObjectType } from '@/engine/type/ObjectType';
import { NotifyOwnerChange } from '@/game/gameobject/trait/interface/NotifyOwnerChange';
import { NotifySpawn } from '@/game/gameobject/trait/interface/NotifySpawn';
import { NotifyUnspawn } from '@/game/gameobject/trait/interface/NotifyUnspawn';
import { evaluateAresSuperWeaponAvailabilityForOwner, isAresSuperWeaponDisabledFromShell } from '@/extensions/ares/AresSuperWeaponAvailability';
import { getAresInstalledUpgradeSuperWeaponNames } from "@/extensions/ares/AresSuperWeaponProviders";
import { isAresEmpOperational } from '@/extensions/ares/AresEMP';
export class SuperWeaponTrait {
    public readonly name: string;
    constructor(name: string) {
        this.name = name;
    }
    getSuperWeapon(gameObject: any) {
        return gameObject.owner.superWeaponsTrait?.get(this.name);
    }
    [NotifySpawn.onSpawn](gameObject: any, world: any): void {
        this.addSuperWeaponToPlayerIfNeeded(gameObject.owner, world);
    }
    [NotifyUnspawn.onUnspawn](gameObject: any, world: any): void {
        this.removeSuperWeaponFromPlayerIfNeeded(gameObject.owner, world);
    }
    [NotifyOwnerChange.onChange](gameObject: any, oldOwner: any, newOwner: any): void {
        this.removeSuperWeaponFromPlayerIfNeeded(oldOwner, newOwner);
        this.addSuperWeaponToPlayerIfNeeded(gameObject.owner, newOwner);
    }
    public addSuperWeaponToPlayerIfNeeded(player: any, world: any): void {
        if (!player.superWeaponsTrait || player.superWeaponsTrait.has(this.name)) return;
        const rules = world?.rules?.getSuperWeapon?.(this.name);
        if (isAresSuperWeaponDisabledFromShell(rules, world)) return;
        if (rules?.ares && !evaluateAresSuperWeaponAvailabilityForOwner(
            rules.ares,
            player,
            this.name,
            player.superWeaponsTrait.getAresShotsFired?.(this.name, player) ?? 0,
        ).available) return;
        const superWeapon = world.createSuperWeapon(this.name, player);
        player.superWeaponsTrait.add(superWeapon);
        if (superWeapon.rules.isPowered && player.powerTrait?.isLowPower()) {
            superWeapon.pauseTimer();
        }
    }
    public removeSuperWeaponFromPlayerIfNeeded(player: any, world?: any): void {
        const superWeaponsTrait = player.superWeaponsTrait;
        if (!superWeaponsTrait)
            return;
        const hasBuildingWithSuperWeapon = player
            .getOwnedObjectsByType(ObjectType.Building)
            .some(building => getBuildingSuperWeaponTraits(building)
                .some(trait => trait.name === this.name));
        const superWeapon = superWeaponsTrait.get(this.name);
        if (!superWeapon || superWeapon.isGift) return;
        const rules = world?.rules?.getSuperWeapon?.(this.name);
        if (rules?.ares) {
            const available = evaluateAresSuperWeaponAvailabilityForOwner(
                rules.ares,
                player,
                this.name,
                superWeapon.shotsFired ?? superWeaponsTrait.getAresShotsFired?.(this.name, player) ?? 0,
            ).available;
            if (!available) superWeaponsTrait.remove(this.name);
            return;
        }
        if (!hasBuildingWithSuperWeapon) {
            superWeaponsTrait.remove(this.name);
        }
    }
}

function getDirectBuildingSuperWeaponTraits(building: any): SuperWeaponTrait[] {
    return Array.isArray(building?.superWeaponTraits) && building.superWeaponTraits.length
        ? building.superWeaponTraits : building?.superWeaponTrait ? [building.superWeaponTrait] : [];
}

/** Logical views, not dynamically attached world traits. The slot state
 * already owns persistence and the native host owns all lifecycle. */
export function getInstalledUpgradeSuperWeaponTraits(building: any): SuperWeaponTrait[] {
    if (!building?.aresUpgradeTrait) return [];
    const direct = getDirectBuildingSuperWeaponTraits(building);
    const seen = new Set(direct.map(trait => trait.name.toLowerCase()));
    return getAresInstalledUpgradeSuperWeaponNames(building)
        .filter(name => !seen.has(name.toLowerCase()))
        .map(name => new SuperWeaponTrait(name));
}

/** Compatibility view for callers written before Ares added provider slots. */
export function getBuildingSuperWeaponTraits(building: any): SuperWeaponTrait[] {
    const direct = getDirectBuildingSuperWeaponTraits(building);
    return building?.aresUpgradeTrait ? [...direct, ...getInstalledUpgradeSuperWeaponTraits(building)] : direct;
}

/** First provider whose logical superweapon is currently available. */
export function getAvailableBuildingSuperWeapon(building: any): {
    trait: SuperWeaponTrait;
    superWeapon: any;
} | undefined {
    for (const trait of getBuildingSuperWeaponTraits(building)) {
        const superWeapon = trait.getSuperWeapon(building);
        if (superWeapon) return { trait, superWeapon };
    }
    return undefined;
}

/** Checks the live provider and power state required by Firestorm map action 92. */
export function hasOperationalAresFirestormProvider(player: any): boolean {
    const weapons = player?.superWeaponsTrait?.getAll?.() ?? [];
    const buildings = player?.buildings ?? player?.getOwnedObjectsByType?.(ObjectType.Building) ?? [];
    return weapons.some((weapon: any) => {
        if (weapon?.rules?.ares?.extensionType !== 'Firestorm' ||
            (weapon.rules.isPowered && player.powerTrait?.isLowPower?.())) return false;
        return [...buildings].some((building: any) =>
            getBuildingSuperWeaponTraits(building).some(trait => trait.getSuperWeapon(building) === weapon) &&
            isAresEmpOperational(building) &&
            building.poweredTrait?.isPoweredOn?.() !== false,
        );
    });
}
