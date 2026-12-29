/**
 * Access to the Antares `[General]` AI behaviour flags from the built-in bot.
 *
 * The bot reads the flags through this helper so that a rules file which
 * authors none of them behaves exactly like vanilla: every accessor falls back
 * to the value the bot already used.
 *
 * Every accessor takes the running game (or the general rules object) and
 * resolves the rules defensively: the bot must never crash because a rules
 * payload is missing.
 */
import type { AresAIGeneralRules } from "@/extensions/ares/AresAIGeneralRules";

/**
 * The general rules of the running game.
 *
 * Accepts either the game object or an already-resolved general rules
 * object. A game that does not expose the general rules yields undefined,
 * which every accessor treats as "no Ares AI flags".
 */
function generalRulesOf(source: any): any {
    if (!source) {
        return undefined;
    }
    if (typeof source.getGeneralRules === "function") {
        return source.getGeneralRules();
    }
    // An already-resolved general rules object.
    return source;
}

/**
 * The AI flags, or undefined when the content authors none of them.
 */
export function getAresAIRules(source: any): AresAIGeneralRules | undefined {
    return generalRulesOf(source)?.aresAI;
}

/**
 * Whether the AI holds its ground instead of retreating.
 *
 * Defaults to false, which is the bot's current behaviour: a squad that lost
 * its fight breaks off.
 */
export function shouldAiHoldGround(source: any): boolean {
    return getAresAIRules(source)?.holdGround === true;
}

/**
 * The number of ticks the AI waits before it opens its first attack.
 *
 * Zero means "attack as soon as the bot is ready", which is the bot's
 * current behaviour.
 */
export function getAiAttackDelay(source: any): number {
    const delay = getAresAIRules(source)?.attackDelay;
    return typeof delay === "number" && Number.isFinite(delay) && delay > 0 ? delay : 0;
}

/**
 * Whether the AI may build walls.
 *
 * Defaults to false, matching the bot's current behaviour of never building
 * walls.
 */
export function canAiMakeWall(source: any): boolean {
    return getAresAIRules(source)?.canMakeWall === true;
}

/**
 * Whether the AI may place walls outside its own base.
 *
 * Defaults to false, so walls stay inside the base even when the AI is
 * allowed to build them at all.
 */
export function canAiWallCheat(source: any): boolean {
    return getAresAIRules(source)?.canWallCheat === true;
}

/**
 * Whether the AI uses the normal (non-inner) base layout.
 *
 * Defaults to false, which is the bot's current behaviour of preferring the
 * inner base.
 */
export function shouldAiUseNormalBase(source: any): boolean {
    return getAresAIRules(source)?.baseNormal === true;
}

/**
 * The factor by which the AI ignores tiberium.
 *
 * One means "no change", which is the bot's current behaviour.
 */
export function getAiNoTibFactor(source: any): number {
    const factor = getAresAIRules(source)?.noTibFactor;
    return typeof factor === "number" && Number.isFinite(factor) && factor > 0 ? factor : 1;
}

/**
 * Whether the AI performs its first-time setup at match start.
 *
 * Defaults to true, which is the bot's current behaviour: the AI deploys its
 * MCV and puts its starting units on guard.
 */
export function shouldAiFirstTimeInit(source: any): boolean {
    const rules = getAresAIRules(source);
    if (!rules) {
        return true;
    }
    return rules.firstTimeInit;
}

/**
 * Whether the AI builds up before it attacks.
 *
 * Defaults to false, which is the bot's current behaviour of attacking with
 * whatever it has.
 */
export function shouldAiTreatyForWar(source: any): boolean {
    return getAresAIRules(source)?.treatyForWar === true;
}

/**
 * Whether the AI always uses a Force Shield when one is available.
 *
 * Defaults to false, which is the bot's current behaviour of rolling the
 * per-difficulty chance.
 */
export function shouldAiAlwaysUseShield(source: any): boolean {
    return getAresAIRules(source)?.alwaysUsesShield === true;
}

/**
 * Whether the AI repairs its own buildings.
 *
 * Defaults to false, which is the bot's current behaviour.
 */
export function canAiRepair(source: any): boolean {
    return getAresAIRules(source)?.canRepair === true;
}

/**
 * Whether the AI builds extra power for its base.
 *
 * Defaults to false, which is the bot's current behaviour of building only
 * what its drain requires.
 */
export function shouldAiBuildExtraPower(source: any): boolean {
    const rules = getAresAIRules(source);
    return rules?.buildPower === true || rules?.canBuildExtraPower === true;
}
