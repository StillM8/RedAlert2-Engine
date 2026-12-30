import { isNpatchDyingInfantry } from "@/extensions/npatch/DyingInfantrySelection";
import { isNpatchUndeliveredFactoryVehicle } from "@/extensions/npatch/FactoryDeliverySelection";
import { isNpatchLinkedAircraft } from "@/extensions/npatch/SpawnSelection";
import { resolveNpatchTrueConversionSelectionPair } from "@/extensions/npatch/TrueConversionSelection";
import * as THREE from 'three';
import { equals } from '@/util/array';
import { rectContainsPoint } from '@/util/geometry';
import { clamp } from '@/util/math';
import { EventDispatcher } from '@/util/event';
import { HealthLevel } from '@/game/gameobject/unit/HealthLevel';
import { resolveAresSelectionGroupId } from '@/extensions/ares/AresTechnoUnitRules';
import { FactoryType } from '@/game/rules/TechnoRules';
import { ObjectType } from '@/engine/type/ObjectType';
import type { NpatchEdition } from '@/extensions/npatch/Edition';

// Symbols keep implicit categories distinct from any authored GroupAs ID.
const groundFactoryGroup = Symbol("NPatch169GroundFactory");
const infantryFactoryGroup = Symbol("NPatch169InfantryFactory");
enum QueryType {
    None = 0,
    OnScreen = 1,
    OnMap = 2,
    Veteran = 3,
    Health = 4
}
interface SelectionUpdate {
    selection: any[];
    queryType?: QueryType;
    veteranLevel?: number;
    healthLevel?: number;
}
export class UnitSelectionHandler {
    private readonly _onUserSelectionChange = new EventDispatcher<UnitSelectionHandler, SelectionUpdate>();
    private readonly _onUserSelectionUpdate = new EventDispatcher<UnitSelectionHandler, SelectionUpdate>();
    private shouldSelectByTypeOnMap = false;
    private shouldSelectCombatantsOnMap = false;
    private selectVeteranState?: number;
    private selectHealthState?: number;
    private vetNavSelectionSet: any[] = [];
    private healthNavSelectionSet: any[] = [];
    private boxSelectOrigin?: {
        x: number;
        y: number;
    };
    private selectBox?: THREE.Line;
    constructor(private readonly worldScene: any, private readonly uiScene: any, public readonly player: any, private readonly unitSelection: any, private readonly entityIntersectHelper: any, private readonly veteranCap: number, private readonly npatchEdition: NpatchEdition = "none", private readonly game?: any) {
        this._onUserSelectionChange.subscribe(() => {
            this.shouldSelectByTypeOnMap = false;
            this.shouldSelectCombatantsOnMap = false;
        });
        this._onUserSelectionUpdate.subscribe(() => {
            this.selectVeteranState = undefined;
            this.selectHealthState = undefined;
        });
    }
    get onUserSelectionChange() {
        return this._onUserSelectionChange.asEvent();
    }
    get onUserSelectionUpdate() {
        return this._onUserSelectionUpdate.asEvent();
    }
    private isSelectable(unit: any): boolean {
        return !!unit?.rules?.selectable && !isNpatchDyingInfantry(this.npatchEdition,unit) && !isNpatchLinkedAircraft(this.npatchEdition, unit) &&
            !isNpatchUndeliveredFactoryVehicle(this.npatchEdition, unit, this.game);
    }
    addToSelection(unit: any): void {
        if (!this.isSelectable(unit)) {
            return;
        }
        const selected = this.unitSelection.getSelectedUnits();
        if (selected.length &&
            ((unit.owner === this.player && !selected.find((selectedUnit: any) => selectedUnit.owner !== unit.owner)) ||
                !this.player)) {
            this.unitSelection.addToSelection(unit);
            return;
        }
        if (selected.length) {
            this.unitSelection.deselectAll();
        }
        this.unitSelection.addToSelection(unit);
    }
    selectSingleUnit(unit: any): boolean {
        if (!this.isSelectable(unit)) {
            return false;
        }
        const previousSelection = this.unitSelection.getSelectedUnits();
        if (previousSelection.length) {
            this.unitSelection.deselectAll();
        }
        this.unitSelection.addToSelection(unit);
        const currentSelection = this.unitSelection.getSelectedUnits();
        const event = { selection: currentSelection };
        if (!(currentSelection.length === previousSelection.length && currentSelection[0] === previousSelection[0])) {
            this._onUserSelectionChange.dispatch(this, event);
        }
        this._onUserSelectionUpdate.dispatch(this, event);
        return currentSelection.length === 1 && currentSelection[0] === unit;
    }
    toggleSelection(unit: any): void {
        if (!this.isSelectable(unit)) {
            return;
        }
        if (this.unitSelection.isSelected(unit)) {
            this.unitSelection.removeFromSelection([unit]);
        }
        else {
            this.addToSelection(unit);
        }
        const event = { selection: this.unitSelection.getSelectedUnits() };
        this._onUserSelectionChange.dispatch(this, event);
        this._onUserSelectionUpdate.dispatch(this, event);
    }
    deselectAll(): void {
        const event = { selection: [] };
        if (this.unitSelection.getSelectedUnits().length) {
            this.unitSelection.deselectAll();
            this._onUserSelectionChange.dispatch(this, event);
        }
        this._onUserSelectionUpdate.dispatch(this, event);
    }
    selectMultipleUnits(units: any[], meta: {
        queryType?: QueryType;
        veteranLevel?: number;
        healthLevel?: number;
    } = {}, clearExisting: boolean = true): void {
        const previousSelection = this.unitSelection.getSelectedUnits();
        if (clearExisting) {
            this.unitSelection.deselectAll();
        }
        units.forEach((unit) => this.addToSelection(unit));
        const currentSelection = this.unitSelection.getSelectedUnits();
        const event = {
            selection: currentSelection,
            queryType: meta.queryType ?? QueryType.None,
            veteranLevel: meta.veteranLevel,
            healthLevel: meta.healthLevel,
        };
        if (!equals(previousSelection, currentSelection)) {
            this._onUserSelectionChange.dispatch(this, event);
        }
        this._onUserSelectionUpdate.dispatch(this, event);
    }
    getSelectedUnits(): any[] {
        return this.unitSelection.getSelectedUnits();
    }
    startBoxSelect(pointer: {
        x: number;
        y: number;
    }): void {
        this.boxSelectOrigin = pointer;
        this.disposeBoxSelect();
        this.selectBox = this.createSelectBox(new THREE.Box2());
        this.uiScene.get3DObject().add(this.selectBox);
    }
    updateBoxSelect(pointer: {
        x: number;
        y: number;
    }): void {
        if (!this.boxSelectOrigin || !this.selectBox) {
            return;
        }
        const clamped = this.clampPointerToWorldViewport(pointer);
        const box = new THREE.Box2().setFromPoints([
            new THREE.Vector2(this.boxSelectOrigin.x, this.boxSelectOrigin.y),
            new THREE.Vector2(clamped.x, clamped.y),
        ]);
        this.selectBox.geometry.dispose();
        this.selectBox.geometry = this.createBoxGeometry(box);
    }
    finishBoxSelect(pointer: {
        x: number;
        y: number;
    }, clearExisting: boolean): boolean {
        if (!this.boxSelectOrigin) {
            return false;
        }
        const origin = this.boxSelectOrigin;
        this.boxSelectOrigin = undefined;
        this.disposeBoxSelect();
        if (rectContainsPoint({ x: origin.x, y: origin.y, width: 0, height: 0 }, pointer)) {
            return false;
        }
        if (origin.x === pointer.x && origin.y === pointer.y) {
            return false;
        }
        const clamped = this.clampPointerToWorldViewport(pointer);
        const box = new THREE.Box2().setFromPoints([
            new THREE.Vector2(origin.x, origin.y),
            new THREE.Vector2(clamped.x, clamped.y),
        ]);
        const units = this.entityIntersectHelper
            .getEntitiesAtScreenBox(box)
            ?.map((renderable: any) => renderable.gameObject)
            .filter((gameObject: any) => gameObject.isTechno?.() && this.isSelectable(gameObject) && gameObject.owner === this.player);
        if (!units?.length) {
            return false;
        }
        const selection = units.filter((unit: any) => {
            if (!unit.isBuilding?.()) return true;
            // MassSelectable overrides the deployed-vehicle default, even
            // when the rectangle intersects only one building. Individual
            // click selection and explicit type selection are independent.
            const authored = unit.rules?.aresBuilding?.massSelectable;
            if (authored !== undefined) return authored;
            const foundation = unit.getFoundation?.();
            return !!unit.rules?.undeploysInto && foundation?.width === 1 && foundation?.height === 1;
        });
        if (!selection.length) {
            return false;
        }
        this.selectMultipleUnits(selection, { queryType: QueryType.None }, clearExisting);
        return true;
    }
    cancelBoxSelect(): void {
        this.boxSelectOrigin = undefined;
        this.disposeBoxSelect();
    }
    createGroup(groupNumber: number): void {
        const selectedUnits = this.unitSelection.getSelectedUnits();
        if (selectedUnits.length === 1 && selectedUnits[0].owner !== this.player) {
            return;
        }
        this.unitSelection.createGroup(groupNumber);
    }
    getGroupUnits(groupNumber: number): any[] {
        return this.unitSelection.getGroupUnits(groupNumber);
    }
    addGroupToSelection(groupNumber: number): void {
        const previousSelection = this.getSelectedUnits();
        this.unitSelection.addGroupToSelection(groupNumber);
        const currentSelection = this.getSelectedUnits();
        const event = { selection: currentSelection };
        if (!equals(currentSelection, previousSelection)) {
            this._onUserSelectionChange.dispatch(this, event);
        }
        this._onUserSelectionUpdate.dispatch(this, event);
    }
    selectGroup(groupNumber: number): void {
        const previousSelection = this.getSelectedUnits();
        this.unitSelection.selectGroup(groupNumber);
        const currentSelection = this.getSelectedUnits();
        const event = { selection: currentSelection };
        if (!equals(currentSelection, previousSelection)) {
            this._onUserSelectionChange.dispatch(this, event);
        }
        this._onUserSelectionUpdate.dispatch(this, event);
    }
    private getTypeSelectionGroup(unit: any): string | symbol {
        // Extended #169 bug 78 groups land war factories across type IDs and
        // treats cloning vats as barracks. Do not infer other factory groups.
        // Explicit authored selection groups remain authoritative.
        if (this.npatchEdition === "extended-169" && unit.isBuilding?.() &&
            !unit.rules?.aresUnit?.other?.groupAs) {
            switch (unit.factoryTrait?.type) {
                case FactoryType.UnitType: return groundFactoryGroup;
                case FactoryType.InfantryType: return infantryFactoryGroup;
            }
        }
        return resolveAresSelectionGroupId(unit);
    }
    private isNpatchBaseTypeSelectSeed(unit: any): boolean {
        // #169 B45: a player's ordinary MCV or construction yard must not
        // expand its own same-type selection. Authored GroupAs is separate.
        if (this.npatchEdition !== "extended-169" || !this.player ||
            unit.owner !== this.player || unit.rules?.aresUnit?.other?.groupAs) {
            return false;
        }
        if (unit.isBuilding?.()) {
            return unit.rules?.constructionYard === true && unit.factoryTrait?.type === FactoryType.BuildingType;
        }
        const rules = this.game?.rules;
        const deploysInto = unit.rules?.deploysInto;
        if (!unit.isVehicle?.() || !rules?.general?.baseUnit?.includes(unit.name) ||
            !deploysInto || !rules.hasObject(deploysInto, ObjectType.Building)) {
            return false;
        }
        const yard = rules.getObject(deploysInto, ObjectType.Building);
        return yard.constructionYard === true && yard.factory === FactoryType.BuildingType;
    }
    selectByType(): void {
        const owner = this.player ?? this.unitSelection.getSelectedUnits()[0]?.owner;
        if (!owner) {
            return;
        }
        // Antares `GroupAs`: the selection group a type belongs to. Types
        // without an authored group use their own ID, exactly like retail.
        const selected = this.getSelectedUnits();
        const selectedNames = selected.reduce((set, unit) => set.add(this.getTypeSelectionGroup(unit)), new Set<string | symbol>());
        const explicitGroups = new Set(selected.filter(unit => unit.rules?.aresUnit?.other?.groupAs)
            .map(unit => this.getTypeSelectionGroup(unit)));
        const baseSeeds = selected.filter(unit => this.isNpatchBaseTypeSelectSeed(unit) &&
            !explicitGroups.has(this.getTypeSelectionGroup(unit)));
        // F01 reciprocal Type Select is an additive local-owner-only group.
        // Keep the original ID/explicit GroupAs/factory matches exactly as
        // before, including foreign-inspection and observer behavior. Pair
        // keys have their own namespace, so no authored GroupAs can collide.
        const pairKeys = new Set<string>();
        if (this.npatchEdition === "extended-169" && this.player &&
            this.game?.localPlayer === this.player &&
            !this.player.isObserver && !this.player.isNeutral && !this.player.isAi && !this.player.defeated &&
            selected.length && selected.every(unit => unit.owner === owner)) {
            for (const unit of selected) {
                if (!this.isSelectable(unit)) continue;
                const key = resolveNpatchTrueConversionSelectionPair(this.game, unit);
                if (key !== undefined) pairKeys.add(key);
            }
        }
        const matchesPair = (unit: any): boolean => {
            // A newly linked but still undelivered member must not count
            // as an addable on-screen alias and delay the existing immediate
            // map fallback. This gate is only for the additive pair route.
            if (!pairKeys.size || unit.owner !== owner || !this.isSelectable(unit)) return false;
            const key = resolveNpatchTrueConversionSelectionPair(this.game, unit);
            return key !== undefined && pairKeys.has(key);
        };
        const matches = (unit: any) => (selectedNames.has(this.getTypeSelectionGroup(unit)) || matchesPair(unit)) &&
            (this.unitSelection.isSelected(unit) ||
                !baseSeeds.some(seed => seed.type === unit.type && seed.name === unit.name));
        let candidates: any[] = [];
        let matching: any[] = [];
        if (!this.shouldSelectByTypeOnMap) {
            candidates = this.getOwnedObjectsOnScreen(owner);
            matching = candidates.filter(matches);
            if (matching.every((unit) => this.unitSelection.isSelected(unit))) {
                this.shouldSelectByTypeOnMap = true;
            }
        }
        if (this.shouldSelectByTypeOnMap) {
            candidates = owner.getOwnedObjects();
            matching = candidates.filter(matches);
        }
        const queryType = this.shouldSelectByTypeOnMap ? QueryType.OnMap : QueryType.OnScreen;
        if (matching.length) {
            this.selectMultipleUnits(matching, { queryType }, false);
        }
        else if (!selectedNames.size) {
            this.selectMultipleUnits([], { queryType });
        }
        this.shouldSelectByTypeOnMap = true;
    }
    selectCombatants(): void {
        const owner = this.player ?? this.unitSelection.getSelectedUnits()[0]?.owner;
        if (!owner) {
            return;
        }
        const candidates = this.shouldSelectCombatantsOnMap ? owner.getOwnedObjects() : this.getOwnedObjectsOnScreen(owner);
        const matching = candidates.filter((unit: any) => unit.isUnit?.() &&
            this.isSelectable(unit) &&
            unit.rules.isSelectableCombatant &&
            unit.attackTrait &&
            !unit.rules.harvester);
        if (matching.length) {
            this.selectMultipleUnits(matching, {
                queryType: this.shouldSelectCombatantsOnMap ? QueryType.OnMap : QueryType.OnScreen,
            });
        }
        else if (this.shouldSelectCombatantsOnMap) {
            this.selectMultipleUnits([], { queryType: QueryType.OnMap });
        }
        else {
            this.shouldSelectCombatantsOnMap = true;
            this.selectCombatants();
            return;
        }
        this.shouldSelectCombatantsOnMap = true;
    }
    selectByVeterancy(): void {
        const owner = this.player ?? this.unitSelection.getSelectedUnits()[0]?.owner;
        if (!owner) {
            return;
        }
        let veteranLevel: number;
        if (this.selectVeteranState === undefined) {
            veteranLevel = this.veteranCap;
            this.vetNavSelectionSet = this.unitSelection.getSelectedUnits();
            if (!this.vetNavSelectionSet.length) {
                this.vetNavSelectionSet = this.getOwnedObjectsOnScreen(owner).filter((unit) => unit.isUnit?.());
            }
        }
        else {
            const totalLevels = this.veteranCap + 1;
            veteranLevel = (this.selectVeteranState - 1 + totalLevels) % totalLevels;
        }
        const candidates = this.vetNavSelectionSet.filter((unit) => this.isSelectable(unit) && !unit.isDestroyed && !unit.isCrashing && !unit.limboData && unit.owner === owner);
        const matching = candidates.filter((unit) => unit.veteranLevel === veteranLevel);
        this.selectMultipleUnits(matching, {
            queryType: QueryType.Veteran,
            veteranLevel: candidates.length ? veteranLevel : undefined,
        });
        this.selectVeteranState = veteranLevel;
    }
    selectByHealth(): void {
        const owner = this.player ?? this.unitSelection.getSelectedUnits()[0]?.owner;
        if (!owner) {
            return;
        }
        const totalLevels = Object.keys(HealthLevel).filter((value) => !Number.isNaN(Number(value))).length;
        let healthLevel: number;
        if (this.selectHealthState === undefined) {
            healthLevel = totalLevels - 1;
            this.healthNavSelectionSet = this.unitSelection.getSelectedUnits();
            if (!this.healthNavSelectionSet.length) {
                this.healthNavSelectionSet = this.getOwnedObjectsOnScreen(owner).filter((unit) => unit.isUnit?.());
            }
        }
        else {
            healthLevel = (this.selectHealthState - 1 + totalLevels) % totalLevels;
        }
        const candidates = this.healthNavSelectionSet.filter((unit) => this.isSelectable(unit) && !unit.isDestroyed && !unit.isCrashing && !unit.limboData && unit.owner === owner);
        const matching = candidates.filter((unit) => unit.healthTrait.level === healthLevel);
        this.selectMultipleUnits(matching, {
            queryType: QueryType.Health,
            healthLevel: candidates.length ? healthLevel : undefined,
        });
        this.selectHealthState = healthLevel;
    }
    clearSelection(): void {
        this.deselectAll();
    }
    getSelection(): any[] {
        return this.getSelectedUnits();
    }
    getHash(): number {
        return this.unitSelection.getHash();
    }
    dispose(): void {
        this.cancelBoxSelect();
    }
    private getOwnedObjectsOnScreen(owner: any): any[] {
        const viewport = this.worldScene.viewport;
        const box = new THREE.Box2(new THREE.Vector2(viewport.x, viewport.y), new THREE.Vector2(viewport.x + viewport.width - 1, viewport.y + viewport.height - 1));
        return (this.entityIntersectHelper
            .getEntitiesAtScreenBox(box)
            ?.map((renderable: any) => renderable.gameObject)
            .filter((gameObject: any) => gameObject.isTechno?.() && gameObject.owner === owner) ?? []);
    }
    private disposeBoxSelect(): void {
        if (!this.selectBox) {
            return;
        }
        this.uiScene.get3DObject().remove(this.selectBox);
        this.selectBox.geometry.dispose();
        (this.selectBox.material as THREE.Material).dispose();
        this.selectBox = undefined;
    }
    private clampPointerToWorldViewport(pointer: {
        x: number;
        y: number;
    }): {
        x: number;
        y: number;
    } {
        const viewport = this.worldScene.viewport;
        return {
            x: clamp(pointer.x, viewport.x, viewport.x + viewport.width - 1),
            y: clamp(pointer.y, viewport.y, viewport.y + viewport.height - 1),
        };
    }
    private createSelectBox(box: THREE.Box2): THREE.Line {
        const material = new THREE.LineBasicMaterial({
            color: 0xffffff,
            transparent: true,
            depthTest: false,
            depthWrite: false,
        });
        const geometry = this.createBoxGeometry(box);
        return new THREE.Line(geometry, material);
    }
    private createBoxGeometry(box: THREE.Box2): THREE.BufferGeometry {
        const min = { x: box.min.x, y: box.min.y };
        const max = { x: box.max.x, y: box.max.y };
        const topRight = { x: box.max.x, y: box.min.y };
        const bottomLeft = { x: box.min.x, y: box.max.y };
        const positions = new Float32Array([
            min.x, min.y, 0,
            bottomLeft.x, bottomLeft.y, 0,
            max.x, max.y, 0,
            topRight.x, topRight.y, 0,
            min.x, min.y, 0,
        ]);
        const geometry = new THREE.BufferGeometry();
        geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
        return geometry;
    }
}
