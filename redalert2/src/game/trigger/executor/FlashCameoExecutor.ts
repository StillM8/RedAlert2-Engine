import { TriggerExecutor } from "@/game/trigger/TriggerExecutor";
import { TriggerFlashCameoEvent } from "@/game/event/TriggerRetailActionEvents";

/**
 * Flash Cameo (retail id 115).
 *
 * Flashes the sidebar cameo of every object of a type.
 */
export class FlashCameoExecutor extends TriggerExecutor {
    execute(context: any): void {
        const request = {
            objectType: this.action.params[1],
            frames: this.action.params[6],
        };
        context.cameoFlash = request;
        context.events.dispatch(new TriggerFlashCameoEvent(String(request.objectType), request.frames));
    }
}
