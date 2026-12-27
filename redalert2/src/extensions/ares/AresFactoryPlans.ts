/** Antares BuildingExt::UpdateFactoryPlans: inspect the host and all
 * installed upgrades, then persist the host's original country. Installing
 * an upgrade on a captured core does not change its original country. */
export function grantAresPermanentFactoryPlans(building: any, player: any): boolean {
    const original = building?.initialFactoryOwnerId;
    if (typeof original !== "string" || !original.trim() || !player?.production ||
        building.garrisonTrait?.isTemporarilyOccupied?.()) return false;
    const hasPermanent = !!building.rules?.factoryOwnersPermanent ||
        (building.aresUpgradeTrait?.getInstalledRules() ?? [])
            .some((rules: any) => rules.factoryOwnersPermanent);
    if (!hasPermanent) return false;
    player.production.addPermanentFactoryOwnerPlans(original);
    return true;
}
