import { fnv32aStrings } from "@/util/math";
import { NotifyTick } from "./interface/NotifyTick";
import {
    findAresOperatorPassenger,
    isAresOperatorRequirementMet,
    parseAresOperatorRequirement,
    type AresOperatorRequirement,
} from "@/extensions/ares/AresOperator";

export interface AresOperatorRules {
    operator?: readonly string[];
    operatorAny?: boolean;
}

/**
 * The operator requirement carried by a TechnoType.
 *
 * Returns undefined when the TechnoType authors no operator key, which is the
 * vanilla path: the Techno is then operated regardless of its passengers.
 */
export function aresOperatorRequirementOf(
    rules: AresOperatorRules | null | undefined,
): AresOperatorRequirement | undefined {
    if (!rules) return undefined;
    const hasAny = rules.operatorAny === true;
    const operators = rules.operator ?? [];
    if (!hasAny && operators.length === 0) {
        return undefined;
    }
    if (hasAny) {
        return { operators: [], any: true };
    }
    const parsed = parseAresOperatorRequirement(operators);
    return parsed.any || parsed.operators.length ? parsed : undefined;
}

/**
 * Whether the host currently satisfies its operator requirement.
 *
 * The wrapper keeps the historical call shape (a rules-plus-host object) so
 * the existing callers and tests keep working, while the decision itself now
 * lives in the shared Ares operator module.
 */
export function isAresOperatorSatisfied(
    object: AresOperatorRules & { transportTrait?: any; garrisonTrait?: any },
): boolean {
    const requirement = aresOperatorRequirementOf(object);
    if (!requirement) {
        // No authored requirement: the Techno is operated, exactly as in
        // vanilla and as in Antares' `IsOperated`.
        return true;
    }
    return isAresOperatorRequirementMet(requirement, object);
}

/**
 * Native equivalent of Antares' IsOperated/Deactivated checks.  An operator
 * requirement disables only movement and weapons; it does not disable the
 * building's other services (power, factory, radar, or superweapons).
 */
export class AresOperatorTrait implements NotifyTick {
    private offline = false;

    isOffline(): boolean {
        return this.offline;
    }

    /**
     * The authored requirement of the host's TechnoType.
     *
     * The TechnoType keeps the parsed `Operator=` list and the `_ANY_`
     * sentinel separately, so the requirement is rebuilt from those two
     * fields rather than from a re-parsed string. A TechnoType that authors
     * neither carries no requirement at all, which keeps the vanilla path.
     */
    isOperated(object: any): boolean {
        const rules = object.rules ?? object;
        const requirement = aresOperatorRequirementOf(rules);
        if (!requirement) {
            return true;
        }
        return isAresOperatorRequirementMet(requirement, object);
    }

    /**
     * The passenger that currently operates the host.
     *
     * The runtime needs this to remove exactly the operator when the driver
     * is killed, so the resolution lives next to the predicate.
     */
    findOperatorPassenger(object: any): any | undefined {
        const rules = object?.rules ?? object;
        const requirement = aresOperatorRequirementOf(rules);
        if (!requirement) {
            return undefined;
        }
        return findAresOperatorPassenger(requirement, object);
    }

    [NotifyTick.onTick](object: any): void {
        if (!object || object.isDestroyed || object.isCrashing || object.isSpawned === false) return;
        const shouldBeOffline = !this.isOperated(object);
        if (shouldBeOffline === this.offline) return;

        this.offline = shouldBeOffline;
        // Buildings own their weapon gate in Building.update, which combines
        // actual operator presence with power and buildup. Do not cancel a
        // factory/buildup/undeploy task or wake an unpowered building here.
        if (object.isBuilding?.()) return;
        if (shouldBeOffline) {
            object.unitOrderTrait?.getTasks?.().forEach((task: any) => task.cancel?.());
            object.moveTrait?.setDisabled?.(true);
            object.attackTrait?.setDisabled?.(true);
            return;
        }

        // Do not wake a unit which is still held by another deterministic
        // suppressor.  Those traits own their own restoration state.
        if (!object.empTrait?.isUnderEMP?.() &&
            !object.robotControlTrait?.isOffline?.() &&
            !object.magnetizedTrait?.isActive?.() &&
            !object.parasiteableTrait?.isParalyzed?.()) {
            object.moveTrait?.setDisabled?.(false);
            object.attackTrait?.setDisabled?.(false);
        }
    }

    getHash(): number {
        return fnv32aStrings(["AresOperatorTrait", this.offline ? 1 : 0]);
    }

    debugGetState(): { offline: boolean } {
        return { offline: this.offline };
    }
}
