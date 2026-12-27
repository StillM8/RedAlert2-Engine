import { NotifyTick } from "@/game/trait/interface/NotifyTick";
import {
    parseAresDegradeGeneralRules,
    resolveAresDegradeDamage,
    resolveAresDegradePercentage,
    type AresDegradeGeneralRules,
} from "@/extensions/ares/AresDegrade";
import { GameSpeed } from "@/game/GameSpeed";

/**
 * Antares degradation: buildings of a house that is low on power lose hit
 * points on a fixed interval.
 *
 * The behaviour is entirely opt-in: it only runs when
 * `[General]Degrade.Enabled` is yes, so a vanilla ruleset is unaffected.
 *
 * Antares runs the check on the house's damage-delay timer. This engine has
 * no separate damage-delay rule, so the check runs once per second, which is
 * the same cadence the retail damage delay uses.
 */
export class AresDegradeTrait implements NotifyTick {
    private game: any;
    private general?: AresDegradeGeneralRules;
    private ticksUntilNextCheck: number;
    private defaultPercentage: number;
    constructor(game: any, general: AresDegradeGeneralRules | undefined, defaultPercentage: number) {
        this.game = game;
        this.general = general;
        this.defaultPercentage = defaultPercentage;
        this.ticksUntilNextCheck = GameSpeed.BASE_TICKS_PER_SECOND;
    }
    [NotifyTick.onTick](): void {
        if (!this.general?.enabled) {
            return;
        }
        if (--this.ticksUntilNextCheck > 0) {
            return;
        }
        this.ticksUntilNextCheck = GameSpeed.BASE_TICKS_PER_SECOND;
        for (const player of this.game.playerList?.getCombatants?.() ?? []) {
            if (!player?.powerTrait?.isLowPower?.()) {
                continue;
            }
            for (const building of player.buildings as Iterable<any>) {
                if (!building?.isBuilding?.() || building.isDestroyed) {
                    continue;
                }
                const damage = resolveAresDegradeDamage(building.rules as any, this.general);
                if (damage <= 0) {
                    continue;
                }
                const threshold = resolveAresDegradePercentage(
                    building.rules as any,
                    this.general,
                    this.defaultPercentage,
                );
                // Antares stops degrading a building once its health percentage
                // has fallen to the threshold.
                const hp = building.healthTrait;
                // HealthTrait.health is expressed in 0..100; Ares compares
                // the actual strength fraction in 0..1. Do not clamp a pulse
                // at the threshold: the next check observes the resulting HP.
                if (!hp || hp.getHitPoints() / hp.getMaxHitPoints() <= threshold) {
                    continue;
                }
                building.healthTrait?.inflictDamage?.(damage, building, this.game);
            }
        }
    }
}

/**
 * Read the `[General]` degradation switches from a rules `[General]` section.
 */
export function readAresDegradeGeneralRules(section: any): AresDegradeGeneralRules | undefined {
    if (!section) {
        return undefined;
    }
    return parseAresDegradeGeneralRules(section);
}
