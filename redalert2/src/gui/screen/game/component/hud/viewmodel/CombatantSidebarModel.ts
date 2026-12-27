import { FactoryType } from "@/game/rules/TechnoRules";
import { ProductionQueue, QueueType, QueueStatus } from "@/game/player/production/ProductionQueue";
import { ObjectType } from "@/engine/type/ObjectType";
import { DockTrait } from "@/game/gameobject/trait/DockTrait";
import { SidebarModel, SidebarItemTargetType, SidebarItemStatus, SidebarCategory } from "./SidebarModel";
import { SuperWeapon, SuperWeaponStatus } from "@/game/SuperWeapon";
import { ARES_DEFAULT_CAMEO_PALETTE, normalizeAresPcxCameos, resolveAresSidebarCameo, resolveAresTechnoCameo } from "@/extensions/ares/AresPcxCameos";
import {
    isAresCameoElite,
    resolveAresCameoPcxName,
    resolveAresLegacyCameo,
    type AresCameoCategory,
} from "@/extensions/ares/AresCameoSelection";
import {
    isAresSuperWeaponCameoVisible,
    resolveAresSuperWeaponOverlayText,
} from "@/extensions/ares/AresSuperWeaponPresentation";
type SidebarTechnoItem = {
    target: {
        type: SidebarItemTargetType.Techno;
        rules: any;
    };
    cameo: any;
    cameoPcx?: string;
    cameoPalette: string;
    disabled: boolean;
    progress: number;
    quantity: number;
    status: SidebarItemStatus;
};
type SidebarSpecialItem = {
    target: {
        type: SidebarItemTargetType.Special;
        rules: any;
    };
    cameo: any;
    cameoPcx?: string;
    cameoPalette: string;
    disabled: boolean;
    progress: number;
    quantity: number;
    status: SidebarItemStatus;
    statusText?: string | null;
};
const superWeaponStatusToSidebarStatus = new Map<SuperWeaponStatus, SidebarItemStatus>()
    .set(SuperWeaponStatus.Charging, SidebarItemStatus.Started)
    .set(SuperWeaponStatus.Paused, SidebarItemStatus.OnHold)
    .set(SuperWeaponStatus.Draining, SidebarItemStatus.Started)
    .set(SuperWeaponStatus.Ready, SidebarItemStatus.Ready);
// Stable sort overlays Phobos priority without disturbing the ordinary
// type/house/tech/superweapon ordering for ties or missing values.
function applyCameoPriority(items: Array<{target: {rules: {cameoPriority?: number}}}>): void {
    items.sort((a,b) => (b.target.rules.cameoPriority ?? 0) - (a.target.rules.cameoPriority ?? 0));
}
export class CombatantSidebarModel extends SidebarModel {
    // Only tabs that gained, retained, or lost a special need a per-frame refresh.
    private previousSpecialTabs = new Set<SidebarCategory>();
    player: any;
    rules: any;
    get credits(): number {
        return Math.floor(this.player.credits);
    }
    get radarEnabled(): boolean {
        return !!this.player.radarTrait && !this.player.radarTrait.isDisabled();
    }
    constructor(player: any, game: any) {
        super(game);
        this.player = player;
        this.rules = game.rules;
    }
    computePurchaseCost(rules: any): number {
        return this.game.sellTrait.computePurchaseValue(rules, this.player);
    }
    updateAvailableObjects(game: any) {
        if (!this.player.production)
            throw new Error("Player is not a combatant");
        const availableObjects = this.sortAvailableObjects(this.player.production.getAvailableObjects());
        for (const tab of this.tabs) {
            tab.items.length = 0;
            tab.needsUpdate = true;
        }
        this.updateSuperWeaponItems();
        for (const obj of availableObjects) {
            const objRules = game.getObject(obj.name, obj.type);
            const tab = this.tabs[this.getSidebarCategoryForQueueType(this.player.production.getQueueTypeForObject(obj))];
            const queue = this.player.production.getQueueForObject(obj);
            const factoryType = this.player.production.getFactoryTypeForQueueType(queue.type);
            // Ares picks the cameo by asking whether the house builds the
            // type veteran, which is the country's veteran list plus the
            // factory infiltration state. The per-factory veteran flag is
            // only a fallback for a content that names neither.
            // #169 B82: the alternate icon is for a type that can actually
            // emerge promoted. A country list does not make an untrainable
            // ordinary land infantry/vehicle veteran at production time.
            const untrainableLandUnit = this.rules.npatchEdition === "extended-169" &&
                (obj.type === ObjectType.Infantry || obj.type === ObjectType.Vehicle) &&
                !obj.naval && !obj.consideredAircraft && obj.trainable === false;
            const promoted = !untrainableLandUnit && (this.isCameoElite(obj, objRules) ||
                (this.player.production.hasVeteranType(factoryType) && obj.trainable));
            const pcx = normalizeAresPcxCameos({
                cameoPcx: objRules.art?.getString?.("CameoPCX"),
                altCameoPcx: objRules.art?.getString?.("AltCameoPCX"),
                cameo: objRules.cameo,
                altCameo: objRules.altCameo,
            });
            const cameoResolution = resolveAresTechnoCameo(pcx, promoted);
            const item: SidebarTechnoItem = {
                target: {
                    type: SidebarItemTargetType.Techno,
                    rules: obj,
                },
                cameo: resolveAresLegacyCameo(pcx, promoted),
                cameoPcx: resolveAresCameoPcxName(pcx, promoted),
                cameoPalette: objRules.cameoPalette ?? ARES_DEFAULT_CAMEO_PALETTE,
                disabled: false,
                progress: 0,
                quantity: 0,
                status: SidebarItemStatus.Idle,
            };
            tab.items.push(item);
            this.updateSidebarTechnoItem(item, queue, this.player.production);
        }
        for (const tab of this.tabs) {
            applyCameoPriority(tab.items);
            this.updateTabFlashing(tab);
        }
        this.updateActiveTab();
    }
    updateActiveTab() {
        if (this.activeTab.items.length !== 0)
            return;
        const found = this.tabs.find((tab) => tab.items.length > 0)?.id;
        if (found !== undefined) {
            this.selectTab(found);
        }
    }
    updateFromQueue(queue: any) {
        if (!this.player.production)
            throw new Error("Player is not a combatant");
        const tab = this.tabs[this.getSidebarCategoryForQueueType(queue.type)];
        tab.needsUpdate = true;
        for (const item of tab.items) {
            if (item.target.type === SidebarItemTargetType.Techno &&
                this.player.production.getQueueForObject(item.target.rules) === queue) {
                this.updateSidebarTechnoItem(item, queue, this.player.production);
            }
        }
        this.updateTabFlashing(tab);
    }
    updateSuperWeapons() {
        this.updateSuperWeaponItems();
        this.updateActiveTab();
    }
    updateSuperWeaponItems() {
        const superWeapons = this.player.superWeaponsTrait
            ?.getAll()
            .slice()
            .sort((a: any, b: any) => 1000 * (a.rules.rechargeTime - b.rules.rechargeTime) +
            a.name.charCodeAt(0) -
            b.name.charCodeAt(0));
        const itemsByTab = new Map<SidebarCategory, SidebarSpecialItem[]>();
        superWeapons
            ?.filter((sw: any) => isAresSuperWeaponCameoVisible({
                swShowCameo: sw.rules.ares?.swShowCameo,
                swAutoFire: sw.rules.ares?.swAutoFire,
            }))
            .forEach((sw: any) => {
                const status = superWeaponStatusToSidebarStatus.get(sw.status);
                if (status === undefined) {
                    throw new Error(`Unhandled super weapon status "${sw.status}"`);
                }
                const item: SidebarSpecialItem = {
                    target: {
                        type: SidebarItemTargetType.Special,
                        rules: sw.rules,
                    },
                    cameo: sw.rules.sidebarImage,
                    cameoPalette: sw.rules.sidebarPalette ??
                        sw.rules.ares?.sidebarPalette ??
                        ARES_DEFAULT_CAMEO_PALETTE,
                    cameoPcx: (() => {
                        const resolution = resolveAresSidebarCameo(normalizeAresPcxCameos({
                            sidebarPcx: sw.rules.sidebarPcx ?? sw.rules.ares?.sidebarPcx,
                            sidebarImage: sw.rules.sidebarImage,
                        }));
                        return resolution.source === "pcx" ? resolution.assetName : undefined;
                    })(),
                    disabled: false,
                    progress: sw.getChargeProgress(),
                    quantity: 1,
                    status,
                    statusText: sw.rules.ares
                        ? resolveAresSuperWeaponOverlayText(
                            sw.rules.ares,
                            sw.status === SuperWeaponStatus.Ready
                                ? "ready"
                                : sw.status === SuperWeaponStatus.Draining
                                    ? "active"
                                    : sw.status === SuperWeaponStatus.Paused
                                        ? "hold"
                                        : "charging",
                        )
                        : undefined,
                };
                const tabId = sw.rules.sidebarTabIndex ?? SidebarCategory.Armory;
                const group = itemsByTab.get(tabId);
                if (group) group.push(item);
                else itemsByTab.set(tabId, [item]);
            });
        for (const tabId of new Set([...this.previousSpecialTabs, ...itemsByTab.keys()])) {
            const tab = this.tabs[tabId];
            // Keep production item identity/progress even if a special sorts
            // between two queued items or the final grant in this tab disappears.
            const technos = tab.items.filter(item => item.target.type === SidebarItemTargetType.Techno);
            tab.items.splice(0, tab.items.length, ...(itemsByTab.get(tabId) ?? []), ...technos);
            applyCameoPriority(tab.items);
            this.updateTabFlashing(tab);
            tab.needsUpdate = true;
        }
        this.previousSpecialTabs = new Set(itemsByTab.keys());
    }
    updateTabFlashing(tab: any) {
        tab.flashing = tab.items.some((item: any) => item.status === SidebarItemStatus.Ready);
    }
    updateSidebarTechnoItem(item: SidebarTechnoItem, queue: any, production: any) {
        if ((item.target.type as any) === SidebarItemTargetType.Special) {
            throw new Error("Sidebar item must be of type Techno");
        }
        const rules = item.target.rules;
        const buildings = [...this.player.buildings];
        let buildLimitReached = false;
        if (Number.isFinite(rules.buildLimit)) {
            const builtCount = rules.buildLimit >= 0
                ? this.player.getBuildLimitCount?.(rules) ??
                    (rules.type === ObjectType.Building
                        ? buildings
                        : this.player.getOwnedObjectsByType(rules.type, true)).filter((o: any) => o.name === rules.name).length
                : this.player.getLimitedUnitsBuilt(rules.name);
            buildLimitReached = builtCount >= Math.abs(rules.buildLimit);
        }
        if (this.rules.general.padAircraft.includes(rules.name)) {
            const totalPads = buildings
                .filter((b: any) => b.factoryTrait?.type === FactoryType.AircraftType &&
                b.helipadTrait)
                .reduce((sum: number, b: any) => sum + (b.traits.find(DockTrait)?.numberOfDocks ?? 0), 0);
            const ownedAircraft = [
                ...this.player.getOwnedObjectsByType(ObjectType.Aircraft, true),
            ].filter((o: any) => this.rules.general.padAircraft.includes(o.name)).length;
            buildLimitReached = buildLimitReached || ownedAircraft >= totalPads;
        }
        const factoryType = production.getFactoryTypeForQueueType(queue.type);
        const availableFactories = buildings.filter((b: any) => b.factoryTrait?.type === factoryType && !b.warpedOutTrait.isActive());
        const found = queue.find(rules);
        item.progress = found.length ? found[0].progress : 0;
        item.quantity = found.reduce((sum: number, q: any) => sum + q.quantity, 0);
        item.status = this.computeStatus(queue, found[0]);
        item.disabled =
            (queue.maxSize === 1 && found[0] !== queue.getFirst()) ||
                buildLimitReached ||
                (!availableFactories.length &&
                    (!queue.currentSize || found[0] !== queue.getFirst()));
    }
    /**
     * Whether the house shows the veteran cameo for this type.
     *
     * Ares decides this from the country's veteran lists and the factory
     * infiltration state, not from the factory the unit happens to come
     * out of.
     */
    private isCameoElite(obj: any, objRules: any): boolean {
        const house = this.player?.country?.cameoSelection;
        if (!house) {
            return false;
        }
        const category = this.cameoCategoryOf(obj, objRules);
        if (!category) {
            return false;
        }
        const undeploysInto = objRules?.undeploysInto ?? objRules?.undeploysIntoType;
        return isAresCameoElite({
            category,
            name: obj?.name ?? objRules?.name,
            trainable: obj?.trainable ?? objRules?.trainable,
            naval: obj?.naval ?? objRules?.naval,
            ...(undeploysInto ? {
                undeploysInto: {
                    category: this.cameoCategoryOf(undeploysInto, undeploysInto) ?? "unit",
                    name: undeploysInto?.name,
                    trainable: undeploysInto?.trainable,
                    naval: undeploysInto?.naval,
                },
            } : {}),
        }, house);
    }
    /** The cameo category of a type, or undefined when it has none. */
    private cameoCategoryOf(obj: any, objRules: any): AresCameoCategory | undefined {
        const type = obj?.type ?? objRules?.type;
        switch (type) {
            case ObjectType.Infantry:
                return "infantry";
            case ObjectType.Vehicle:
                return "unit";
            case ObjectType.Aircraft:
                return "aircraft";
            case ObjectType.Building:
                return "building";
            default:
                return undefined;
        }
    }
    getTabForQueueType(type: QueueType) {
        return this.tabs[this.getSidebarCategoryForQueueType(type)];
    }
    getSidebarCategoryForQueueType(type: QueueType): SidebarCategory {
        switch (type) {
            case QueueType.Structures:
                return SidebarCategory.Structures;
            case QueueType.Armory:
                return SidebarCategory.Armory;
            case QueueType.Infantry:
                return SidebarCategory.Infantry;
            case QueueType.Vehicles:
            case QueueType.Ships:
            case QueueType.Aircrafts:
                return SidebarCategory.Vehicles;
            default:
                throw new Error("Unhandled queueType " + QueueType[type]);
        }
    }
    computeStatus(queue: any, first: any): SidebarItemStatus {
        if (!first)
            return SidebarItemStatus.Idle;
        if (queue.getFirst() === first) {
            if (queue.status === QueueStatus.Ready)
                return SidebarItemStatus.Ready;
            if (queue.status === QueueStatus.OnHold)
                return SidebarItemStatus.OnHold;
            return SidebarItemStatus.Started;
        }
        return SidebarItemStatus.InQueue;
    }
    sortAvailableObjects(objects: any[]): any[] {
        return [...objects].sort((a, b) => {
            const aVal = this.getObjectTypeSortValue(a);
            const bVal = this.getObjectTypeSortValue(b);
            if (aVal === bVal) {
                if (a.aiBasePlanningSide === b.aiBasePlanningSide) {
                    if (a.techLevel === b.techLevel) {
                        return a.prerequisite.length < b.prerequisite.length ? -1 : 1;
                    }
                    return a.techLevel < b.techLevel ? -1 : 1;
                }
                return (a.aiBasePlanningSide ?? -1) < (b.aiBasePlanningSide ?? -1)
                    ? -1
                    : 1;
            }
            return aVal - bVal;
        });
    }
    getObjectTypeSortValue(obj: any): number {
        if (obj.type === ObjectType.Aircraft)
            return 1;
        if (obj.type === ObjectType.Vehicle) {
            if (obj.naval)
                return 2;
            if (obj.consideredAircraft)
                return 1;
            return 0;
        }
        return 0;
    }
}
