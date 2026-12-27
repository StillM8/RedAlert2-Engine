import { PointerType } from '@/engine/type/PointerType';
import { EventDispatcher } from '@/util/event';
import { SuperWeaponType } from '@/game/type/SuperWeaponType';
import { resolveAresPostDependentSuperWeapon } from '@/extensions/ares/AresSuperWeapons';
import { resolveAresSuperWeaponEva } from '@/extensions/ares/AresSuperWeaponPresentation';
import {
    resolveAresSuperWeaponCursor,
    resolveAresSuperWeaponNoCursor,
} from '@/extensions/ares/AresSuperWeaponCursor';
const pointerTypeBySuperWeapon = new Map<SuperWeaponType, PointerType>()
    .set(SuperWeaponType.MultiMissile, PointerType.Nuke)
    .set(SuperWeaponType.LightningStorm, PointerType.Storm)
    .set(SuperWeaponType.IronCurtain, PointerType.Iron)
    .set(SuperWeaponType.ChronoSphere, PointerType.Chrono)
    .set(SuperWeaponType.ChronoWarp, PointerType.Chrono)
    .set(SuperWeaponType.AmerParaDrop, PointerType.Para)
    .set(SuperWeaponType.ParaDrop, PointerType.Para)
    .set(SuperWeaponType.PsychicDominator, PointerType.Nuke)
    .set(SuperWeaponType.GeneticConverter, PointerType.Nuke)
    .set(SuperWeaponType.PsychicReveal, PointerType.Storm)
    .set(SuperWeaponType.ForceShield, PointerType.Iron)
    .set(SuperWeaponType.SpyPlane, PointerType.Storm);
export class SpecialActionMode {
    private readonly _onExecute = new EventDispatcher<SpecialActionMode, {
        tile: any;
        tile2?: any;
    }>();
    private isPostClick = false;
    private chronoPreviewVisible = false;
    private postClickGuard?: () => boolean;
    private invalidated = false;
    private preTile?: any;
    private pointerSwType?: SuperWeaponType;
    /** The rules the aiming cursor is resolved from. */
    private pointerRules?: any;
    get onExecute() {
        return this._onExecute.asEvent();
    }
    get superWeaponType() {
        return this.superWeaponRules.index;
    }
    static factory(
        allSuperWeaponRules: any,
        superWeaponRules: any,
        superWeaponFxHandler: any,
        pointer: any,
        eva: any,
        canFireAtCell?: (tile: any) => boolean,
        capturePostClickGuard?: () => () => boolean,
    ): SpecialActionMode {
        return new SpecialActionMode(allSuperWeaponRules, superWeaponRules, superWeaponFxHandler, pointer, eva, canFireAtCell, capturePostClickGuard);
    }
    constructor(
        private readonly allSuperWeaponRules: any,
        private readonly superWeaponRules: any,
        private readonly superWeaponFxHandler: any,
        private readonly pointer: any,
        private readonly eva: any,
        /**
         * Whether the hovered cell can be fired at. The host supplies this so
         * the cursor can show the "cannot fire here" shape; without it the
         * enabled pointer is kept.
         */
        private readonly canFireAtCell?: (tile: any) => boolean,
        private readonly capturePostClickGuard?: () => () => boolean,
    ) {
        this.pointerSwType = this.superWeaponRules.type;
        this.pointerRules = this.superWeaponRules;
    }
    enter(): void {
        // Ares lets a superweapon name the prompt that asks for a target
        // cell. Without an authored name the vanilla prompt is used.
        const authored = resolveAresSuperWeaponEva(
            this.superWeaponRules?.ares ?? this.superWeaponRules,
            "selectTarget",
        );
        this.eva.play(authored ?? 'EVA_SelectTarget');
    }
    hover(hover: any): void {
        const tile = hover?.tile;
        // Ares lets a superweapon name the cursor it shows while the player
        // aims it, and the cursor it shows when the weapon cannot be fired
        // at the hovered cell.
        const authored = resolveAresSuperWeaponCursor(this.pointerRules);
        const fallback = this.pointerSwType !== undefined
            ? pointerTypeBySuperWeapon.get(this.pointerSwType)
            : undefined;
        const pointerType = authored ?? fallback;
        const disabled = resolveAresSuperWeaponNoCursor(this.pointerRules, pointerType);
        this.pointer.setPointerType(tile && pointerType !== undefined
            ? (this.canFireAt(tile) ? pointerType : (disabled ?? pointerType))
            : PointerType.Default);
    }
    /**
     * Whether the weapon can be fired at the hovered cell.
     *
     * Ares refuses to fire into shroud unless the weapon says otherwise. The
     * decision only picks the cursor; the simulation makes the real one, so
     * a missing check simply keeps the enabled pointer.
     */
    private canFireAt(tile: any): boolean {
        const rules = this.pointerRules?.ares ?? this.pointerRules;
        const fireIntoShroud = rules?.swFireIntoShroud;
        if (fireIntoShroud === true || fireIntoShroud === "yes") {
            return true;
        }
        const canFire = this.canFireAtCell;
        if (!canFire) {
            return true;
        }
        return canFire(tile) !== false;
    }
    isPendingDestinationInvalid(): boolean {
        return this.invalidated || (this.isPostClick && this.postClickGuard?.() === false);
    }
    execute(hover: any): false | void {
        // The frame listener may not have run since a power/charge change.
        // Do not dispatch a stale source, even after readiness was restored.
        if (this.isPendingDestinationInvalid()) {
            this.invalidated = true;
            this.end();
            this.pointer.setPointerType(PointerType.Default);
            return;
        }
        const tile = hover?.tile;
        if (!tile) {
            return false;
        }
        if (this.superWeaponRules.type === SuperWeaponType.ChronoSphere &&
            !this.isPostClick) {
            this.postClickGuard = this.capturePostClickGuard?.();
            if (this.postClickGuard?.() === false) {
                this.invalidated = true;
                this.pointer.setPointerType(PointerType.Default);
                return;
            }
            this.superWeaponFxHandler.createChronoSphereAnim(tile);
            this.chronoPreviewVisible = true;
        }
        const aresDependentRules = !this.isPostClick
            ? resolveAresPostDependentSuperWeapon(this.allSuperWeaponRules.values(), this.superWeaponRules)
            : undefined;
        if ((this.superWeaponRules.preClick || aresDependentRules) && !this.isPostClick) {
            this.isPostClick = true;
            this.preTile = tile;
            const dependentRules = aresDependentRules ??
                [...this.allSuperWeaponRules.values()].find((rules: any) => rules.postClick && rules.preDependent === this.superWeaponRules.type);
            if (!dependentRules) {
                throw new Error(`No super weapon section found with PostClick=yes and PreDependent="${SuperWeaponType[this.superWeaponRules.type]}"`);
            }
            // Custom ChronoWarp definitions retain a string type ID instead
            // of being coerced into the vanilla enum. Keep the source cursor
            // in that case; the second click still dispatches the source
            // action with tile/tile2 and does not depend on a numeric type.
            this.pointerSwType = dependentRules.type ?? this.superWeaponRules.type;
            // The dependent is the weapon that actually lands, so the aiming
            // cursor is the dependent's cursor from now on.
            this.pointerRules = dependentRules;
            return false;
        }
        this._onExecute.dispatch(this, this.isPostClick ? { tile: this.preTile, tile2: tile } : { tile });
    }
    cancel(): void {
        this.end();
    }
    private end(): void {
        if (this.chronoPreviewVisible) {
            this.chronoPreviewVisible = false;
            this.superWeaponFxHandler.disposeChronoSphereAnim();
        }
    }
    dispose(): void {
        this.end();
    }
}
