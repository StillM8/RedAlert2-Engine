import { hasAresFakeDisclosure } from "@/extensions/ares/AresFakeBuildingPresentation";
function resolveUiNameText(uiName: string | undefined, strings: any): string | undefined {
    let resolved: string | undefined;
    if (uiName !== undefined && uiName !== '') {
        if (uiName.includes('{')) {
            resolved = uiName.replace(/\{([^}]+)\}/g, (_match, key) => strings.get(key));
        }
        else if (strings.has(uiName) || uiName.match(/^NOSTR:/i)) {
            resolved = strings.get(uiName);
        }
    }
    return resolved;
}
function resolveHoverTooltipText(hover: any, strings: any, debugMode = false, localPlayer?: any, alliances?: any): string | undefined {
    let tooltip: string | undefined;
    if (hover?.entity) {
        const uiName = resolveAresEnemyUiName(hover.entity, localPlayer, alliances) ?? hover.entity.getUiName?.();
        tooltip = resolveUiNameText(uiName, strings);
        if (debugMode && tooltip !== undefined) {
            tooltip += ` (ID: ${hover.entity.gameObject.id})`;
        }
    }
    else if (hover?.uiObject) {
        tooltip = hover.uiObject.userData.tooltip;
    }
    return tooltip;
}

/**
 * Antares `EnemyUIName`: enemies see this name instead of the real one.
 * Allies, observers and houses with the documented building reveal see the real name.
 */
function resolveAresEnemyUiName(entity: any, localPlayer?: any, alliances?: any): string | undefined {
    const gameObject = entity?.gameObject ?? entity;
    const enemyUiName = gameObject?.rules?.aresUnit?.other?.enemyUiName;
    if (!enemyUiName) {
        return undefined;
    }
    if (!localPlayer || localPlayer.isObserver) {
        return undefined;
    }
    const owner = gameObject.owner;
    if (!owner || owner === localPlayer) {
        return undefined;
    }
    const allied = alliances?.areAllied?.(owner, localPlayer) === true;
    return allied || hasAresFakeDisclosure(gameObject, localPlayer) ? undefined : enemyUiName;
}
function resolveSidebarItemTooltipText(item: any, sidebarModel: any, strings: any): string | undefined {
    if (!item?.target?.rules) {
        return undefined;
    }
    const name = strings.get(item.target.rules.uiName);
    if (item.target.rules.cost === undefined) {
        return name;
    }
    let cost = item.target.rules.cost;
    if (typeof sidebarModel?.computePurchaseCost === 'function') {
        cost = sidebarModel.computePurchaseCost(item.target.rules);
    }
    return `${name}\n$${cost}`;
}
export { resolveUiNameText, resolveHoverTooltipText, resolveSidebarItemTooltipText };
