import { TriggerExecutor } from "@/game/trigger/TriggerExecutor";
import { resolveHousePlayer, resolveTriggerHousePlayer } from "@/game/trigger/HouseReference";
import { getTriggerWorldState } from "@/game/trigger/executor/RetailTriggerWorldState";

/**
 * The retail Yuri's Revenge trigger actions that act on a house.
 *
 * The house an action names is resolved with the shared house reference, so
 * a map may name a house by name, by country, or by index.
 */

/**
 * Preferred Target (35).
 *
 * Sets the house's preferred quarry type for superweapon targeting. The type
 * is one of the retail quarry types (0 power, 1 infantry, 2 vehicles, 3
 * structures, 4 aircraft); the engine stores it verbatim so the built-in bot
 * can read it back.
 */
export class PreferredTargetExecutor extends TriggerExecutor {
    execute(context: any): void {
        const player = resolveTriggerHousePlayer(context, this.trigger);
        if (!player) {
            return;
        }
        const quarry = this.action?.params?.[1];
        if (quarry === undefined || quarry === null || quarry === "") {
            return;
        }
        getTriggerWorldState(context).houseState(player).preferredTarget = String(quarry);
    }
}

/**
 * Ratio Of AI Trigger Teams (76) / Ratio Of Team Aircraft (77) /
 * Ratio Of Team Infantry (78) / Ratio Of Team Units (79).
 *
 * Sets the percentage chance that each of the house's AI triggers is
 * created. The ratios default to 100 percent, so a house that the action
 * never named keeps its default.
 */
export class AiTeamRatioExecutor extends TriggerExecutor {
    constructor(
        action: any,
        trigger: any,
        private readonly kind: "aiTriggerTeams" | "aircraft" | "infantry" | "units",
    ) {
        super(action, trigger);
    }

    execute(context: any): void {
        const player = resolveTriggerHousePlayer(context, this.trigger);
        if (!player) {
            return;
        }
        const percent = Number(this.action?.params?.[1]);
        if (!Number.isFinite(percent)) {
            return;
        }
        const house = getTriggerWorldState(context).houseState(player);
        switch (this.kind) {
            case "aiTriggerTeams":
                house.ratioAiTriggerTeams = percent;
                break;
            case "aircraft":
                house.ratioTeamAircraft = percent;
                break;
            case "infantry":
                house.ratioTeamInfantry = percent;
                break;
            case "units":
                house.ratioTeamUnits = percent;
                break;
        }
    }
}

/**
 * Vein Growth (85) / Tiberium Growth (86) / Ice Growth (87).
 *
 * Turns the map's tiberium or ice growth on or off. The parameter is 0 for
 * no and 1 for yes; the map's own `[Basic]` setting decides the initial
 * value, so an unset flag keeps whatever the rules say.
 */
export class MapGrowthExecutor extends TriggerExecutor {
    constructor(
        action: any,
        trigger: any,
        private readonly kind: "vein" | "tiberium" | "ice",
    ) {
        super(action, trigger);
    }

    execute(context: any): void {
        const player = resolveTriggerHousePlayer(context, this.trigger);
        if (!player) {
            return;
        }
        const enabled = Number(this.action?.params?.[1]) !== 0;
        const house = getTriggerWorldState(context).houseState(player);
        switch (this.kind) {
            case "vein":
                house.veinGrowth = enabled;
                break;
            case "tiberium":
                house.tiberiumGrowth = enabled;
                break;
            case "ice":
                house.iceGrowth = enabled;
                break;
        }
    }
}

/**
 * Change Light Behavior (52).
 *
 * Changes the way a building's spotlight behaves:
 *
 * - 0 no spotlight
 * - 1 obey the rules.ini setting
 * - 2 circle
 * - 3 follow
 *
 * The setting belongs to the house that owns the trigger.
 */
export class ChangeLightBehaviorExecutor extends TriggerExecutor {
    execute(context: any): void {
        const player = resolveTriggerHousePlayer(context, this.trigger);
        if (!player) {
            return;
        }
        const mode = Number(this.action?.params?.[1]);
        if (!Number.isSafeInteger(mode) || mode < 0 || mode > 3) {
            return;
        }
        getTriggerWorldState(context).houseState(player).lightBehavior = mode;
    }
}

/**
 * Clear Preferred Target Cell (136).
 *
 * Makes the house target its superweapons normally again, so the AI no
 * longer prefers the cell that action 135 established.
 */
export class ClearPreferredTargetCellExecutor extends TriggerExecutor {
    execute(context: any): void {
        const player = resolveTriggerHousePlayer(context, this.trigger);
        if (!player) {
            return;
        }
        context.clearAresPreferredTargetingCell?.(player, "offensive");
    }
}

/**
 * Clear Defensive Target Cell (141).
 *
 * Makes the house aim its Force Shields normally again, so the AI no longer
 * prefers the cell that action 140 established.
 */
export class ClearDefensiveTargetCellExecutor extends TriggerExecutor {
    execute(context: any): void {
        const player = resolveTriggerHousePlayer(context, this.trigger);
        if (!player) {
            return;
        }
        context.clearAresPreferredTargetingCell?.(player, "defensive");
    }
}

/**
 * Clear Base Center Cell (138).
 *
 * Makes the house recalculate the centre of its base, undoing the cell that
 * action 137 established.
 */
export class ClearBaseCenterCellExecutor extends TriggerExecutor {
    execute(context: any): void {
        const player = resolveTriggerHousePlayer(context, this.trigger);
        if (!player) {
            return;
        }
        player.baseCenterTile = undefined;
        player.triggerBaseCenter = undefined;
    }
}

/**
 * Blackout Radar (139).
 *
 * Disables the house's radar for a number of frames. The house keeps its
 * radar afterwards; the blackout only lasts for the authored number of
 * frames.
 */
export class BlackoutRadarExecutor extends TriggerExecutor {
    execute(context: any): void {
        const player = resolveTriggerHousePlayer(context, this.trigger);
        if (!player) {
            return;
        }
        const frames = Number(this.action?.params?.[1]);
        if (!Number.isFinite(frames) || frames <= 0) {
            return;
        }
        getTriggerWorldState(context).blackoutRadar(context, player, Math.floor(frames));
    }
}
