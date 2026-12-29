import { TriggerExecutor } from "@/game/trigger/TriggerExecutor";
import { TriggerEvaEvent } from "@/game/event/TriggerEvaEvent";

/**
 * The retail Yuri's Revenge trigger actions that only affect what the player
 * sees.
 *
 * The trigger actions themselves run in the simulation, while sounds, camera
 * moves, movies, and speech are presentation concerns. The established
 * pattern in this engine is for a trigger action to dispatch an event and for
 * the GUI handler to consume it, so the same mechanism is used here.
 *
 * The action ids and their parameter layouts come from the retail trigger
 * action table (`Actions (maps)/RA2YR`), whose parameter layout is the map
 * format the engine's trigger reader already parses (`mode, p1..p6`).
 */

/**
 * Play Movie (10).
 *
 * Plays a full-screen movie and pauses the game while it runs. The movie is
 * named by the second parameter and must come from the `[Movies]` list in
 * `Art(md).ini`.
 */
export class PlayMovieExecutor extends TriggerExecutor {
    execute(context: any): void {
        const movie = this.action?.params?.[1];
        if (!movie) {
            return;
        }
        context.events.dispatch(new TriggerEvaEvent("EVA_IncomingTransmission"));
        context.playMovie?.(String(movie), true);
    }
}

/**
 * Play Ingame Movie (100).
 *
 * Plays a movie in the sidebar window. The player keeps control of the
 * interface and of their units, so the game is not paused.
 */
export class PlayIngameMovieExecutor extends TriggerExecutor {
    constructor(action: any, trigger: any, private readonly pauseGame: boolean) {
        super(action, trigger);
    }

    execute(context: any): void {
        const movie = this.action?.params?.[1];
        if (!movie) {
            return;
        }
        if (!this.pauseGame) {
            context.events.dispatch(new TriggerEvaEvent("EVA_IncomingTransmission"));
        }
        context.playMovie?.(String(movie), this.pauseGame);
    }
}

/**
 * Announce Win (67) / Announce Lose (68).
 *
 * Announces the outcome to the player. The retail action speaks the mission
 * accomplished or failed line; it does not end the scenario, which is what
 * the "Win" and "Lose" actions do.
 */
export class AnnounceOutcomeExecutor extends TriggerExecutor {
    constructor(action: any, trigger: any, private readonly won: boolean) {
        super(action, trigger);
    }

    execute(context: any): void {
        const owner = context?.localPlayer ?? context?.resolveMapOwner?.(this.trigger?.houseName);
        context.events.dispatch(new TriggerEvaEvent(
            this.won ? "EVA_MissionAccomplished" : "EVA_MissionFailed",
            owner,
        ));
    }
}
