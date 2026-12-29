import { VeteranLevel } from '@/game/gameobject/unit/VeteranLevel';
import { resolveAresIfvDecision } from '@/extensions/ares/AresTechnoRuntimeAdapters';
import { getAresWeaponTurretIndex } from '@/extensions/ares/AresTechnoExtensions';
import { NotifyTick } from './interface/NotifyTick';

export function hasAresIfvRuntimeFields(rules: any): boolean {
    const ifv = rules?.ares?.ifv;
    return !!ifv && (ifv.weaponTurretIndexes.size > 0 || ifv.weaponUiNames.size > 0);
}

export class GunnerTrait {
    private lastHadGunner: boolean = false;
    private lastPassenger: any;
    private lastIfvMode?: number;
    /**
     * The unit this trait belongs to.
     *
     * The trait reads the unit's rules to resolve the IFV mode, so it needs
     * a reference to it.
     */
    constructor(private readonly gameObject?: any) { }
    getPassenger(): any | undefined {
        return this.lastPassenger;
    }
    /**
     * The IFV mode this unit is in.
     *
     * The mode decides which weapon and turret the unit fires, so a save has
     * to carry it: a restored unit that fires the wrong weapon is not the
     * unit that was saved.
     */
    getIfvMode(): { mode: number; turretIndex?: number; weaponName?: string } | undefined {
        if (this.lastIfvMode === undefined) {
            return undefined;
        }
        const unit = this.gameObject as any;
        const aresIfv = hasAresIfvRuntimeFields(unit?.rules) ? unit.rules.ares.ifv : undefined;
        const weaponNumber = this.lastIfvMode + 1;
        const weaponName = aresIfv?.weaponUiNames?.get?.(weaponNumber);
        const turretIndex = aresIfv ? getAresWeaponTurretIndex(aresIfv, weaponNumber) : undefined;
        return {
            mode: this.lastIfvMode,
            ...(typeof turretIndex === "number" && turretIndex >= 0 ? { turretIndex } : {}),
            ...(typeof weaponName === "string" ? { weaponName } : {}),
        };
    }
    /** Restore the IFV mode a save captured. */
    restoreIfvMode(state: { mode: number; turretIndex?: number; weaponName?: string }): void {
        if (!Number.isSafeInteger(state?.mode) || state.mode < 0) {
            throw new Error("Cannot restore the IFV mode: the mode is not a whole number");
        }
        this.lastIfvMode = state.mode;
        const unit = this.gameObject as any;
        if (state.turretIndex !== undefined &&
            state.turretIndex >= 0 &&
            state.turretIndex < (unit?.rules?.turretCount ?? 0)) {
            unit.turretNo = state.turretIndex;
        }
    }
    [NotifyTick.onTick](unit: Unit): void {
        const passengers = unit.transportTrait.units;
        const passenger = passengers[0];
        const hasGunner = passengers.length > 0;
        const aresIfv = hasAresIfvRuntimeFields(unit.rules) ? unit.rules.ares.ifv : undefined;
        const aresDecision = aresIfv
            ? resolveAresIfvDecision(aresIfv, passengers)
            : undefined;
        const ifvMode = aresDecision?.mode ?? passenger?.rules.ifvMode ?? 0;
        const changed = hasGunner !== this.lastHadGunner ||
            passenger !== this.lastPassenger ||
            ifvMode !== this.lastIfvMode;
        if (!changed) return;

        this.lastHadGunner = hasGunner;
        this.lastPassenger = passenger;
        this.lastIfvMode = ifvMode;

        if (aresDecision) {
            // An empty Gunner host must rearm its ordinary slot, including
            // the explicit WeaponTurretIndex1 (if supplied). The original
            // Normal mapping is still the fallback when that tag is absent.
            // Keep the existing occupied-mode mapping behavior unchanged.
            const turretIndex = !hasGunner && aresDecision.turretIndex < 0
                ? unit.rules.turretIndexesByIfvMode.get(ifvMode) ?? 0
                : aresDecision.turretIndex;
            if (turretIndex >= 0 && turretIndex < unit.rules.turretCount) {
                unit.turretNo = turretIndex;
            }
            unit.armedTrait?.selectSpecialWeapon(ifvMode, unit.veteranLevel === VeteranLevel.Elite);
            return;
        }

        const turretIndex = unit.rules.turretIndexesByIfvMode.get(ifvMode) ?? 0;
        if (turretIndex < unit.rules.turretCount) {
            unit.turretNo = turretIndex;
            unit.armedTrait?.selectSpecialWeapon(ifvMode, unit.veteranLevel === VeteranLevel.Elite);
        }
    }
    getUiNameForIfvMode(mode: number, name?: string): string | undefined {
        switch (mode) {
            case 0:
                return "tip:rocket";
            case 1:
                return "tip:repair";
            case 2:
            case 4:
            case 5:
                return "tip:machinegun";
            default:
                return name ? `name:${name.toLowerCase()}` : undefined;
        }
    }
}
