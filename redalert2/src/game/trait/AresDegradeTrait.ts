import { NotifyTick } from "@/game/trait/interface/NotifyTick";
import {
    parseAresDegradeGeneralRules,
    resolveAresDegradeDamage,
    resolveAresDegradePercentage,
    type AresDegradeGeneralRules,
} from "@/extensions/ares/AresDegrade";
import { GameSpeed } from "@/game/GameSpeed";
import { Warhead } from "@/game/Warhead";

/**
 * Antares degradation: buildings of a house that is low on power lose hit
 * points on a fixed interval.
 *
 * The behaviour is entirely opt-in: it only runs when
 * `[General]Degrade.Enabled` is yes, so a vanilla ruleset is unaffected.
 *
 * A pulse starts after one whole interval of simulation time. Its phase is
 * independent of power changes and lobby speed; no extra timer is saved.
 */
export class AresDegradeTrait implements NotifyTick {
    private game: any;
    private general?: AresDegradeGeneralRules;
    private readonly pulseTicks: number;
    private defaultPercentage: number;
    constructor(game: any, general: AresDegradeGeneralRules | undefined, defaultPercentage: number) {
        this.game = game;
        this.general = general;
        this.defaultPercentage = defaultPercentage;
        this.pulseTicks = general?.damageDelayTicks ?? GameSpeed.BASE_TICKS_PER_SECOND;
    }
    [NotifyTick.onTick](): void {
        if (!this.general?.enabled) {
            return;
        }
        if ((this.game.currentTick + 1) % this.pulseTicks !== 0) {
            return;
        }
        // Resolve C4 only if a live building actually needs degradation.
        // Never invent an attacker, detonate a spread or give a scored kill.
        let warhead: Warhead | undefined;
        for (const player of this.game.playerList?.getCombatants?.() ?? []) {
            if (!player?.powerTrait?.isLowPower?.()) {
                continue;
            }
            // Only a real solo mission's map-backed House section may override
            // the Country default. Do not enroll neutral/passive roster entries.
            const countryAllows = player.country?.aresDegrades ?? true;
            const houseSection = this.game.campaignMode && this.game.soloCampaignSelection
                ? player.mapHouse?.section : undefined;
            if (!(houseSection?.getBool("Degrades", countryAllows) ?? countryAllows)) continue;
            // A lethal pulse removes the building from this roster. Inspect
            // a stable list of the house's buildings, then recheck each live
            // object's ownership and spawn status before applying damage.
            for (const building of [...player.buildings as Iterable<any>]) {
                if (!building?.isBuilding?.() || !building.isSpawned || building.isDestroyed ||
                    building.isDisposed || building.owner !== player) {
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
                // Antares uses C4Warhead ReceiveDamage with no attacking
                // Techno or house. Use the existing ordinary direct-target
                // damage and destruction path, not a radius detonation or
                // raw HP write that could leave a zero-HP building in play.
                const c4 = this.game.rules.combatDamage.c4Warhead;
                if (!c4) continue;
                warhead ??= new Warhead(this.game.rules.getWarhead(c4));
                if (!warhead.canDamage(building, building.tile, building.zone)) continue;
                const effective = warhead.computeDamage(damage, building, this.game);
                if (effective > 0) warhead.inflictDamage(effective, building, undefined, this.game);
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
