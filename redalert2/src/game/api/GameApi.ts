import { npatchSpecialWeight } from "@/extensions/npatch/AiSpecialTargetValue";
import { PowerLevel } from "@/game/player/trait/PowerTrait";
import { getAresPreferredTargetingCell } from "@/extensions/ares/AresSuperWeaponTargetingCell";
import { setAresPlannedTarget } from "@/extensions/ares/AresSuperWeaponPlannedTarget";
import { readAresAbductionHoldState } from "@/extensions/ares/AresChronoPrisonHold";
import { MapApi } from "@/game/api/MapApi";
import { ObjectType } from "@/engine/type/ObjectType";
import { BuildStatus } from "@/game/gameobject/Building";
import { FactoryType, type TechnoRules } from "@/game/rules/TechnoRules";
import { QueueStatus, QueueType } from "@/game/player/production/ProductionQueue";
import { hasOrdinaryNavalAiMarker, hasOrdinaryCoastalYardAiPolicy, isOrdinaryNavalAiPolicy } from "@/game/gameopts/OrdinaryNavalAiPolicy";
import { resolveAresFactoryPlantCost } from "@/extensions/ares/AresFactoryPlant";
import { findOrdinaryCoastalYardExteriorBerth, hasOrdinaryNavalCloningFacility, isOrdinaryStockCoastalYardRules, isOrdinarySurfaceNavalHull } from "@/game/gameobject/trait/FactoryTrait";
import { getFoundationBounds } from "@/game/art/Foundation";
import { TerrainType } from "@/engine/type/TerrainType";
import { getEffectiveBaseNormal } from "@/game/ConstructionWorker";
import { GameSpeed } from "@/game/GameSpeed";
import { GameModeType } from "@/game/ini/GameModeType";
import { hasLanCanonicalHashMarker } from "@/game/gameopts/LanCanonicalHashPolicy";
import { isAresEmpOperational } from "@/extensions/ares/AresEMP";
import { RulesApi } from "@/game/api/RulesApi";
import { PlayerData } from "@/game/api/interface/PlayerData";
import type { GameObjectData } from "@/game/api/interface/GameObjectData";
import type { UnitData } from "@/game/api/interface/UnitData";
interface WeaponData {
    type: string;
    rules: any;
    projectileRules: any;
    warheadRules: any;
    minRange: number;
    maxRange: number;
    speed: number;
    cooldownTicks: number;
}
interface SuperWeaponData {
    playerName: string;
    /** Numeric authored action identity; custom Ares Type= values may not have a vanilla enum. */
    index: number;
    name: string;
    type: any;
    typeId?: string;
    ares?: any;
    status: any;
    timerSeconds: number;
    chargeProgress?: number;
}
interface BuildingPlacementData {
    foundation: any;
    foundationCenter: any;
}
export class GameApi {
    private game: any;
    private useGameRandom: boolean;
    public mapApi: MapApi;
    public rulesApi: RulesApi;
    constructor(game: any, useGameRandom: boolean) {
        this.game = game;
        this.useGameRandom = useGameRandom;
        this.mapApi = new MapApi(game);
        this.rulesApi = new RulesApi(game.rules);
    }
    /** Alias for mapApi — backward compatibility with builtIn bot. */
    get map(): MapApi {
        return this.mapApi;
    }
    /** Ordinary Standard solo built-in expansion packs a real operational
     * construction yard only after both of its building queues are idle.
     * Undefined preserves the existing policy outside this narrow profile.
     * This is a read-only admission check, not a human order/queue veto. */
    getOrdinaryAiConyardPackAdmission(playerName: string, conyardId: number): boolean | undefined {
        const game = this.game, opts = game.gameOpts;
        if (game.campaignMode || game.gameModeType !== GameModeType.Battle || opts?.gameMode !== 1 ||
            opts.humanPlayers?.length !== 1 || hasLanCanonicalHashMarker(opts) ||
            opts.cncNetSession !== undefined || opts.cncNetInitialAlliances !== undefined ||
            game.rules.npatchEdition !== "none" || game.rules.phobosEdition !== "none") return undefined;
        const player = game.getPlayerByName(playerName), production = player?.production;
        if (!player?.isAi || player.customBotId !== undefined) return undefined;
        const yard = player.getOwnedObjectById(conyardId);
        if (!opts.mcvRepacks || player.defeated || !production || !yard?.isBuilding() || yard.owner !== player ||
            !yard.isSpawned || yard.isDestroyed || yard.isDisposed || yard.buildStatus !== BuildStatus.Ready ||
            yard.warpedOutTrait?.isActive() || yard.poweredTrait?.isPoweredOn() === false || !isAresEmpOperational(yard) ||
            yard.rallyTrait?.getRallyPoint() || !yard.rules.constructionYard || yard.rules.factory !== FactoryType.BuildingType)
            return false;
        const mcv = yard.rules.undeploysInto;
        if (!mcv || !game.rules.general.baseUnit.includes(mcv) || !game.rules.hasObject(mcv, ObjectType.Vehicle) ||
            game.rules.getObject(mcv, ObjectType.Vehicle).deploysInto !== yard.name) return false;
        // Both independent building queues belong to this factory category;
        // even another yard cannot guarantee retention of its prerequisite.
        return [QueueType.Structures, QueueType.Armory].every(type => {
            const queue = production.getQueue(type);
            return queue.status === QueueStatus.Idle && queue.currentSize === 0 && !queue.getFirst();
        });
    }
    hasOrdinaryNavalAiPolicy(): boolean {
        return hasOrdinaryNavalAiMarker(this.game.gameOpts) && isOrdinaryNavalAiPolicy(this.game.gameOpts?.ordinaryNavalAi);
    }
    /** Quote a conservative discretionary ordinary surface ship only from
     * the actual ready winning stock-name factory. No queue, ownership,
     * spawn, shroud or randomness is changed by this query. */
    canQueueOrdinaryNavalAiShip(playerName: string, rules: TechnoRules, reserve: number): boolean {
        if (!this.hasOrdinaryNavalAiPolicy() || !["DEST", "HYD", "AEGIS"].includes(rules.name)) return false;
        const player = this.game.getPlayerByName(playerName), production = player?.production;
        if (!player?.isAi || player.defeated || !production || player.powerTrait?.isLowPower()) return false;
        if (player.getOwnedObjectsByType(ObjectType.Vehicle, true).filter((obj: any) => obj.rules.naval).length >= 2) return false;
        const buildings = [...player.buildings];
        const ready = (building: any) => building.owner === player && building.isSpawned && !building.isDestroyed &&
            !building.isDisposed && building.buildStatus === BuildStatus.Ready && !building.warpedOutTrait?.isActive();
        // Protect the existing ordinary land economy before discretionary navy.
        if (!buildings.some(b => ready(b) && b.rules.constructionYard) ||
            !buildings.some(b => ready(b) && b.rules.factory === FactoryType.UnitType && !b.rules.naval) ||
            !buildings.some(b => ready(b) && b.rules.refinery)) return false;
        const factory = production.getPrimaryFactory(FactoryType.NavalUnitType);
        if (!factory || !ready(factory) || !["GAYARD", "NAYARD"].includes(factory.name) ||
            production.usesAresFactoryRouting(rules) || !production.isAvailableForProduction(rules) ||
            !factory.factoryTrait?.hasReadyOrdinaryNavalLaunch(factory, rules, production, this.game.map)) return false;
        // Do not spend money already committed to any ordinary land ticket.
        const committed = production.getAllQueues().filter((queue: any) => queue.type !== QueueType.Ships)
            .flatMap((queue: any) => queue.getAll()).reduce((sum: number, item: any) =>
                sum + Math.max(0, item.creditsEach * item.quantity - item.creditsSpent), 0);
        const cost = resolveAresFactoryPlantCost(rules, player, this.game.rules.npatchEdition, this.game.rules.phobosEdition);
        return Number.isFinite(cost) && cost > 0 && player.credits >= reserve + committed + cost;
    }
    hasOrdinaryCoastalYardAiPolicy(): boolean {
        return hasOrdinaryCoastalYardAiPolicy(this.game.gameOpts);
    }
    isOrdinaryCoastalAiYard(rules: TechnoRules): boolean {
        return this.hasOrdinaryCoastalYardAiPolicy() && isOrdinaryStockCoastalYardRules(rules);
    }
    /** A discretionary yard is admitted only after ordinary structure and
     * ground requests yield. A committed paid ticket deliberately skips the
     * transient bank/power test, keeping its original queue/payment. */
    findOrdinaryCoastalAiYardSite(playerName: string, rules: TechnoRules, reserve: number,
        committedTicket=false): {rx:number;ry:number;berth:{rx:number;ry:number}} | undefined {
        if (!this.isOrdinaryCoastalAiYard(rules)) return undefined;
        const player=this.game.getPlayerByName(playerName),production=player?.production;
        if (!player?.isAi || player.defeated || !production || this.game.rules.getBuilding(rules.name)!==rules ||
            production.getQueueTypeForObject(rules)!==QueueType.Structures || !production.isAvailableForProduction(rules) ||
            rules.buildLimit===0) return undefined;
        const structures=production.getQueue(QueueType.Structures);
        if (committedTicket ? (structures.status!==QueueStatus.Ready || structures.getFirst()?.rules!==rules)
            : (structures.status!==QueueStatus.Idle || structures.currentSize!==0)) return undefined;
        const buildings=[...player.buildings];
        const live=(b:any)=>b.owner===player && !b.isDestroyed && !b.isDisposed;
        const ready=(b:any)=>live(b) && b.isSpawned && b.buildStatus===BuildStatus.Ready && !b.warpedOutTrait?.isActive();
        // Even a constructing or captured ordinary yard excludes a second
        // discretionary one; do not rely on currently offered ship types.
        if (player.getOwnedObjectsByType(ObjectType.Building,true).some((b:any)=>live(b) &&
            (["GAYARD","NAYARD"].includes(b.name) || b.rules?.factory===FactoryType.NavalUnitType))) return undefined;
        const conYard=buildings.filter(b=>ready(b)&&b.rules.constructionYard).sort((a,b)=>a.id-b.id)[0];
        if (!conYard) return undefined;
        if (!committedTicket) {
            const power=player.powerTrait;
            if (!power || !Number.isFinite(power.power) || !Number.isFinite(power.drain) || !Number.isFinite(player.credits) ||
                hasOrdinaryNavalCloningFacility(buildings) || !buildings.some(b=>ready(b)&&b.rules.factory===FactoryType.UnitType&&!b.rules.naval) ||
                !buildings.some(b=>ready(b)&&b.rules.refinery) || power.isLowPower() ||
                !Number.isFinite(rules.power) || power.power < power.drain + Math.max(0,-rules.power) ||
                player.getOwnedObjectsByType(ObjectType.Vehicle,true).filter((o:any)=>o.rules.naval).length>=2) return undefined;
            const quote=(r:any)=>resolveAresFactoryPlantCost(r,player,this.game.rules.npatchEdition,this.game.rules.phobosEdition);
            const cost=quote(rules);
            const hullCosts=[...this.game.rules.vehicleRules.values()].filter((r:any)=>["DEST","HYD","AEGIS"].includes(r.name) &&
                isOrdinarySurfaceNavalHull(r) && production.canOfferOrdinaryNavalAiShipAfterYard(r,rules)).map(quote)
                .filter((n:number)=>Number.isFinite(n)&&n>0);
            const unpaid=production.getAllQueues().flatMap((q:any)=>q.getAll()).reduce((sum:number,item:any)=>
                sum+Math.max(0,item.creditsEach*item.quantity-item.creditsSpent),0);
            if (!Number.isFinite(reserve) || reserve<0 || !Number.isFinite(unpaid) || !Number.isFinite(cost) || cost<=0 || !hullCosts.length ||
                player.credits < reserve+unpaid+cost+Math.min(...hullCosts)) return undefined;
        }
        const art=this.game.art.getObject(rules.name,ObjectType.Building),f=art.foundation,margin=rules.adjacent;
        // Limit this new scan to ordinary compact foundations and adjacency;
        // arbitrary map-local oversized rules keep their prior behavior.
        if (f.custom || !Number.isSafeInteger(f.width) || !Number.isSafeInteger(f.height) ||
            f.width<1 || f.height<1 || f.width>8 || f.height>8 || !Number.isSafeInteger(margin) ||
            margin<0 || margin>16) return undefined;
        const candidates=new Map<string,any>(),map=this.game.map;
        for (const b of buildings) {
            if (!ready(b) || !getEffectiveBaseNormal(b)) continue;
            const bounds=getFoundationBounds(b.getFoundation(),true);
            if (bounds.width>128 || bounds.height>128) continue;
            // Cover anchors whose full footprint could overlap the real
            // adjacency rectangle; the ConstructionWorker remains the
            // only authority on the actual legal normalized placement.
            const rect={x:b.tile.rx+bounds.x-margin-f.width+1,y:b.tile.ry+bounds.y-margin-f.height+1,
                width:bounds.width+2*margin+f.width-1,height:bounds.height+2*margin+f.height-1};
            for (const tile of this.mapApi.getTilesInRect(rect)) {
                if (tile.terrainType===TerrainType.Water) candidates.set(tile.rx+","+tile.ry,tile);
            }
        }
        const dist=(t:any)=>(t.rx-conYard.tile.rx)**2+(t.ry-conYard.tile.ry)**2;
        const worker=this.game.getConstructionWorker(player);
        for(const tile of [...candidates.values()].sort((a,b)=>dist(a)-dist(b)||a.rx-b.rx||a.ry-b.ry)){
            if (!worker.canPlaceAt(rules.name,tile,{normalizedTile:true,paidPlacement:false})) continue;
            const berth=findOrdinaryCoastalYardExteriorBerth(tile,art,map);
            if (berth) return {rx:tile.rx,ry:tile.ry,berth:{rx:berth.rx,ry:berth.ry}};
        }
        return undefined;
    }
    /** A discretionary partial yard must not permanently occupy the only
     * Structures queue after actual income collapse. Do NOT cancel merely
     * for low power, a temporarily empty bank or a missing prerequisite
     * (ordinary ProductionTrait owns prerequisite refunds). Keep any live
     * refinery, harvester or prospective passive-income actor as a source
     * of recovery, including temporarily limbo/disabled objects. */
    shouldCancelIncomeDeadCoastalYard(playerName:string,rules:TechnoRules):boolean {
        if (!this.isOrdinaryCoastalAiYard(rules)) return false;
        const player=this.game.getPlayerByName(playerName),production=player?.production;
        if (!player?.isAi || player.defeated || !production || !production.isAvailableForProduction(rules)) return false;
        const queue=production.getQueue(QueueType.Structures),item=queue.getFirst();
        if (![QueueStatus.Active,QueueStatus.OnHold].includes(queue.status) || queue.currentSize!==1 ||
            !item || item.rules!==rules || item.quantity!==1 || !Number.isFinite(item.creditsEach) ||
            !Number.isFinite(item.creditsSpent) || item.creditsSpent<0 || item.creditsSpent>=item.creditsEach ||
            !Number.isFinite(player.credits) || player.credits>=item.creditsEach-item.creditsSpent) return false;
        return !player.getOwnedObjects(true).some((o:any)=>o.owner===player && !o.isDestroyed && !o.isDisposed &&
            (o.rules.refinery || o.rules.harvester || (o.oilDerrickTrait &&
                ((o.rules.produceCashAmount>0 && o.rules.produceCashDelay>0) || o.aresUpgradeTrait?.getInstalledNames()?.length))));
    }
    isPlayerDefeated(playerName: string): boolean {
        return this.game.getPlayerByName(playerName).defeated;
    }
    areAlliedPlayers(playerName1: string, playerName2: string): boolean {
        const player1 = this.game.getPlayerByName(playerName1);
        if (!player1)
            throw new Error(`Player "${playerName1}" doesn't exist`);
        const player2 = this.game.getPlayerByName(playerName2);
        if (!player2)
            throw new Error(`Player "${playerName2}" doesn't exist`);
        return this.game.alliances.areAllied(player1, player2);
    }
    canPlaceBuilding(playerName: string, arg2: any, arg3: any): boolean {
        const player = this.game.getPlayerByName(playerName);
        if (!player)
            throw new Error(`Player "${playerName}" doesn't exist`);
        // Backward/forward compatible with both signatures:
        // canPlaceBuilding(playerName, position, buildingType)
        // canPlaceBuilding(playerName, buildingType, position)
        const buildingType = typeof arg2 === 'string' ? arg2 : arg3;
        const position = typeof arg2 === 'string' ? arg3 : arg2;
        return this.game
            .getConstructionWorker(player)
            .canPlaceAt(buildingType, position, { normalizedTile: true });
    }
    getBuildingPlacementData(buildingType: string): BuildingPlacementData {
        const buildingData = this.game.art.getObject(buildingType, ObjectType.Building);
        return {
            foundation: buildingData.foundation,
            foundationCenter: buildingData.foundationCenter,
        };
    }
    getPlayers(): string[] {
        return this.game
            .getNonNeutralPlayers()
            .map((player: any) => player.name);
    }
    /**
     * Grant a house auxiliary power.
     *
     * Antares team script action 65 adds its argument to the house's
     * auxiliary power when the team is launched, and the house keeps it
     * until the power is recalculated.
     */
    grantAresAuxiliaryPower(playerName: string, amount: number): number {
        const player = this.game.getPlayerByName(playerName);
        if (!player || !Number.isFinite(amount)) {
            return 0;
        }
        player.powerTrait?.applyAresAuxiliaryPower?.(Math.trunc(amount));
        return player.powerTrait?.power ?? 0;
    }
    getPlayerData(playerName: string): PlayerData {
        const player = this.game.getPlayerByName(playerName);
        if (!player)
            throw new Error(`Player "${playerName}" doesn't exist`);
        return {
            name: player.name,
            country: player.country,
            startLocation: this.mapApi.getStartingLocation?.(player.startLocation ?? 0) ??
                this.mapApi.getStartingLocations()[player.startLocation ?? 0],
            isObserver: player.isObserver,
            isAi: player.isAi,
            isCombatant: player.isCombatant(),
            credits: player.credits,
            aiTriggersEnabled: player.aiTriggersEnabled ?? true,
            power: {
                total: player.powerTrait?.power ?? 0,
                drain: player.powerTrait?.drain ?? 0,
                isLowPower: player.powerTrait?.level === PowerLevel.Low,
            },
            radarDisabled: !!player.radarTrait?.isDisabled(),
            // Ares Firestorm handler state; absent for a vanilla ruleset.
            aresFirestormActive: player.aresFirestormActive === true,
        };
    }
    shouldIgnoreGlobalAITriggers(): boolean {
        return Boolean(
            this.game.ignoreGlobalAITriggers ||
            this.game.map?.ignoreGlobalAITriggers,
        );
    }
    getAllTerrainObjects(): any[] {
        return this.game
            .getWorld()
            .getAllObjects()
            .filter((obj: any) => obj.isTerrain())
            .map((obj: any) => obj.id);
    }
    getAllUnits(filter: (rules: any) => boolean = () => true): any[] {
        return this.game
            .getWorld()
            .getAllObjects()
            .filter((obj: any) => obj.isTechno() && filter(obj.rules))
            .map((obj: any) => obj.id);
    }
    getNeutralUnits(filter: (rules: any) => boolean = () => true): any[] {
        return this.game
            .getCivilianPlayer()
            .getOwnedObjects()
            .filter((obj: any) => filter(obj.rules))
            .map((obj: any) => obj.id);
    }
    getUnitsInArea(area: any): any[] {
        return this.game.map.technosByTile
            .queryRange(area)
            .map((obj: any) => obj.id);
    }
    getVisibleUnits(playerName: string, type: "self" | "allied" | "hostile" | "enemy", filter: (rules: any) => boolean = () => true): any[] {
        const player = this.game.getPlayerByName(playerName);
        if (!player)
            throw new Error(`Player "${playerName}" doesn't exist`);
        if (type === "self") {
            return player
                .getOwnedObjects()
                .filter((obj: any) => filter(obj.rules))
                .map((obj: any) => obj.id);
        }
        let visibilityFilter: (obj: any) => boolean;
        if (type === "allied") {
            visibilityFilter = (obj: any) => obj.owner === player ||
                this.game.alliances.areAllied(obj.owner, player);
        }
        else if (type === "hostile" || type === "enemy") {
            const playerShroud = this.game.mapShroudTrait.getPlayerShroud(player);
            // Cheap owner/alliance checks FIRST — the per-object shroud test
            // walks every foundation tile and dominates the cost of this
            // query (bots call it constantly).
            visibilityFilter = (obj: any) => obj.owner !== player &&
                !this.game.alliances.areAllied(obj.owner, player) &&
                (type !== "enemy" || obj.owner.isCombatant()) &&
                this.game.map.tileOccupation
                    .calculateTilesForGameObject(obj.tile, obj)
                    .some((tile: any) => !playerShroud?.isShrouded(tile, obj.tileElevation));
        }
        else {
            throw new Error("Unexpected type " + type);
        }
        // Rules filter before visibility: name/class predicates are far
        // cheaper than the shroud walk.
        return this.game
            .getWorld()
            .getAllObjects()
            .filter((obj: any) => obj.isTechno() &&
            !obj.isDestroyed &&
            filter(obj.rules) &&
            visibilityFilter(obj))
            .map((obj: any) => obj.id);
    }
    /**
     * GLOBAL enemy census: every non-destroyed techno owned by a hostile
     * combatant, ignoring shroud. Retail AITriggerType conditions and force
     * appraisal (AIForcePredictionFudge) read the target house's REAL
     * inventory, so strategic censuses (trigger eligibility, counter
     * composition) must use this instead of getVisibleUnits, which starves
     * the AI against an unscouted enemy. Tactical targeting must stay on
     * getVisibleUnits — bots may not aim at what they cannot see. Cheaper
     * than the visible query: one pass over enemy-owned objects, no shroud
     * tile walks.
     */
    getEnemyUnitsGlobal(playerName: string, filter: (rules: any) => boolean = () => true): any[] {
        const player = this.game.getPlayerByName(playerName);
        if (!player)
            throw new Error(`Player "${playerName}" doesn't exist`);
        const result: any[] = [];
        for (const enemy of this.game.getCombatants()) {
            if (enemy === player || this.game.alliances.areAllied(enemy, player)) {
                continue;
            }
            for (const obj of enemy.getOwnedObjects()) {
                if (!obj.isDestroyed && filter(obj.rules)) {
                    result.push(obj.id);
                }
            }
        }
        return result;
    }
    getGameObjectData(objectId: any): GameObjectData | undefined {
        if (this.game.getWorld().hasObjectId(objectId)) {
            const obj = this.game.getObjectById(objectId);
            return {
                id: obj.id,
                type: obj.type,
                name: obj.name,
                rules: obj.rules,
                tile: obj.tile,
                tileElevation: obj.tileElevation,
                worldPosition: obj.position.worldPosition.clone(),
                foundation: obj.getFoundation(),
                hitPoints: obj.healthTrait?.getHitPoints(),
                maxHitPoints: obj.healthTrait?.maxHitPoints,
                owner: obj.isTechno() ? obj.owner.name : undefined,
            };
        }
    }
    getUnitData(objectId: any): UnitData | undefined {
        const gameObjectData = this.getGameObjectData(objectId);
        if (gameObjectData) {
            const unit = this.game.getObjectById(objectId);
            if (!unit.isTechno()) {
                throw new Error(`Game object with id ${objectId} is not a Techno type`);
            }
            return {
                ...gameObjectData,
                owner: unit.owner.name,
                sight: unit.sight,
                veteranLevel: unit.veteranLevel,
                guardMode: unit.guardMode,
                purchaseValue: unit.purchaseValue,
                primaryWeapon: unit.primaryWeapon
                    ? this.getWeaponData(unit.primaryWeapon)
                    : undefined,
                secondaryWeapon: unit.secondaryWeapon
                    ? this.getWeaponData(unit.secondaryWeapon)
                    : undefined,
                deathWeapon: unit.armedTrait?.deathWeapon
                    ? this.getWeaponData(unit.armedTrait.deathWeapon)
                    : undefined,
                attackState: unit.attackTrait?.attackState,
                direction: unit.direction,
                onBridge: unit.isInfantry() || unit.isVehicle() ? unit.onBridge : undefined,
                zone: unit.isUnit() ? unit.zone : undefined,
                buildStatus: unit.isBuilding() ? unit.buildStatus : undefined,
                factory: unit.isBuilding() && unit.factoryTrait
                    ? {
                        deliveringUnit: unit.factoryTrait.deliveringUnit?.id,
                        status: unit.factoryTrait.status,
                    }
                    : undefined,
                rallyPoint: unit.isBuilding() ? unit.rallyTrait?.getRallyPoint() : undefined,
                isPoweredOn: unit.isBuilding() && unit.poweredTrait?.isPoweredOn(),
                hasWrenchRepair: unit.isBuilding() && !unit.autoRepairTrait.isDisabled(),
                turretFacing: unit.isBuilding() || unit.isVehicle() ? unit.turretTrait?.facing : undefined,
                turretNo: unit.isVehicle() ? unit.turretNo : undefined,
                garrisonUnitCount: unit.isBuilding() ? unit.garrisonTrait?.units.length : undefined,
                garrisonUnitsMax: unit.isBuilding() ? unit.garrisonTrait?.maxOccupants : undefined,
                passengerSlotCount: unit.isVehicle() ? unit.transportTrait?.getOccupiedCapacity() : undefined,
                passengerSlotMax: unit.isVehicle() ? unit.transportTrait?.getMaxCapacity() : undefined,
                // The Ares Chrono Prison hold, in passenger-size units. The AI
                // needs the room left in an abducting transport's hold to tell
                // a capture from a kill.
                ...(() => {
                    if (!unit.isVehicle() || !unit.transportTrait) {
                        return {};
                    }
                    const hold = readAresAbductionHoldState({
                        transportTrait: unit.transportTrait as any,
                        rules: unit.rules,
                    });
                    if (hold.capacity <= 0) {
                        return {};
                    }
                    return {
                        abductionHold: {
                            capacity: hold.capacity,
                            occupied: hold.occupied,
                            available: hold.available,
                            sizeLimit: hold.sizeLimit,
                        },
                    };
                })(),
                isIdle: !unit.unitOrderTrait.hasTasks(),
                canMove: unit.isUnit() ? !unit.moveTrait.isDisabled() : undefined,
                velocity: unit.isUnit() ? unit.moveTrait.velocity.clone() : undefined,
                stance: unit.isInfantry() ? unit.stance : undefined,
                harvestedOre: unit.isVehicle() ? unit.harvesterTrait?.ore : undefined,
                harvestedGems: unit.isVehicle() ? unit.harvesterTrait?.gems : undefined,
                ammo: unit.isAircraft() ? unit.ammo : undefined,
                isWarpedOut: unit.warpedOutTrait.isActive(),
                isCloaked: unit.cloakableTrait?.isCloaked?.() ?? false,
                mindControlledBy: unit.mindControllableTrait?.getController()?.id,
                tntTimer: unit.tntChargeTrait?.getTicksLeft(),
                // Ares Ivan bomb state: only present when the object actually
                // carries a TntChargeTrait, so a vanilla ruleset never sees
                // the field and the AI's bomb handling stays inert.
                tntCharge: unit.tntChargeTrait
                    ? {
                        hasCharge: unit.tntChargeTrait.hasCharge(),
                        ticksLeft: unit.tntChargeTrait.getTicksLeft(),
                        deathBomb: unit.tntChargeTrait.isDeathBomb(),
                        canBeDisarmed: unit.tntChargeTrait.canBeDisarmed(),
                        warhead: unit.tntChargeTrait.getBombWarhead?.(),
                    }
                    : undefined,
                // Ares PoweredBy state: only present when the TechnoType
                // authors a `PoweredBy` list.
                aresPoweredBy: unit.rules?.ares?.poweredBy?.providers?.length
                    ? {
                        powered: unit.aresPoweredByTrait?.isPowered?.() === true,
                        offline: unit.aresPoweredByTrait?.isOffline?.() === true,
                        providers: [...(unit.rules.ares.poweredBy.providers ?? [])],
                    }
                    : undefined,
                // Ares AttachEffect state: only present when the TechnoType
                // authors AttachEffect fields.
                aresAttachEffect: unit.rules?.aresAttachEffect
                    ? (() => {
                        const trait = unit.aresAttachEffectTrait;
                        const aggregate = trait?.getAggregateMultipliers?.();
                        return {
                            weakened: trait?.isWeakened?.() === true,
                            armorMultiplier: aggregate?.armor ?? 1,
                            firepowerMultiplier: aggregate?.firepower ?? 1,
                            rofMultiplier: aggregate?.rof ?? 1,
                        };
                    })()
                    : undefined,
            };
        }
    }
    getAllSuperWeaponData(): SuperWeaponData[] {
        return this.game
            .getCombatants()
            .map((player: any) => player.superWeaponsTrait.getAll().map((weapon: any) => ({
            playerName: player.name,
            index: weapon.rules.index,
            name: weapon.rules.name,
            type: weapon.rules.type,
            typeId: weapon.rules.typeId,
            ares: weapon.rules.ares,
            status: weapon.status,
            timerSeconds: weapon.getTimerSeconds(),
            chargeProgress: weapon.getChargeProgress?.() ?? 0,
        })))
            .flat();
    }
    /**
     * Ares preferred AI targeting cell established by map trigger actions
     * 135/140. Consumed by the built-in bot for the documented
     * Offensive_Cell_Set/Defensive_Cell_Set constraints and preference
     * overrides; undefined while no preferred cell is known.
     */
    getAresSuperWeaponTargetingCell(
        playerName: string,
        kind: "offensive" | "defensive",
    ): { x: number; y: number } | undefined {
        const player = this.game.getPlayerByName(playerName);
        return player ? getAresPreferredTargetingCell(player, kind) : undefined;
    }
    /**
     * Record the cell the built-in AI has picked for its next superweapon
     * strike, so the presentation layer can show it on the map.
     *
     * The stored preference and the planned cell are usually the same and
     * sometimes not; the plan is what the weapon will land on, so it is the
     * one the player needs to see.
     */
    setAresSuperWeaponPlannedTarget(
        playerName: string,
        kind: "offensive" | "defensive",
        cell: { x: number; y: number } | undefined,
    ): void {
        const player = this.game.getPlayerByName(playerName);
        if (!player) return;
        setAresPlannedTarget(player, cell ? { kind, cell } : undefined);
    }
    /** Whether any combatant currently has a running effect of this SW type. */
    isSuperWeaponEffectActive(type: any): boolean {
        return this.game
            .getCombatants()
            .some((player: any) => player.superWeaponsTrait?.hasActiveEffect?.(type) === true);
    }
    getNpatchSpecialBuildingWeight(building: string, difficulty: string): number | undefined {
        return npatchSpecialWeight(this.game.rules.npatchSpecialWeights?.get(building), difficulty);
    }
    getGeneralRules(): any {
        return this.game.rules.general;
    }
    /**
     * Raise a unit to a rank without granting it experience.
     *
     * The retail AI creates the members of a team authored with
     * `TeamType.VeteranLevel=1` at veteran rank, so the bot needs a way to
     * set the rank directly. The rank is clamped to the unit's own cap, and
     * a unit that cannot be promoted is left alone.
     */
    promoteUnitToRank(objectId: any, level: number): boolean {
        const object = this.game.getObjectById?.(objectId);
        const trait = object?.veteranTrait;
        if (!object || !trait || typeof trait.promoteToRank !== "function") {
            return false;
        }
        trait.promoteToRank(level);
        return true;
    }
    getRulesIni(): string {
        return this.game.rules.getIni();
    }
    getArtIni(): string {
        return this.game.art.getIni();
    }
    getAiIni(): string {
        return this.game.ai.getIni();
    }
    generateRandomInt(min: number, max: number): number {
        if (this.useGameRandom) {
            return this.game.generateRandomInt(min, max);
        }
        const random = this.generateRandom();
        return Math.round(random * (max - min)) + min;
    }
    generateRandom(): number {
        return this.useGameRandom
            ? this.game.generateRandom()
            : Math.random();
    }
    getTickRate(): number {
        return this.game.speed.value * GameSpeed.BASE_TICKS_PER_SECOND;
    }
    getBaseTickRate(): number {
        return GameSpeed.BASE_TICKS_PER_SECOND;
    }
    getCurrentTick(): number {
        return this.game.currentTick;
    }
    getCurrentTime(): number {
        return this.game.currentTime / 1000;
    }
    private getWeaponData(weapon: any): WeaponData {
        return {
            type: weapon.type,
            rules: weapon.rules,
            projectileRules: weapon.projectileRules,
            warheadRules: weapon.warhead.rules,
            minRange: weapon.minRange,
            maxRange: weapon.range,
            speed: weapon.speed,
            cooldownTicks: weapon.getCooldownTicks(),
        };
    }
}
