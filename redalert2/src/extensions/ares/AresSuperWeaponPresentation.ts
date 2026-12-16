/**
 * Pure presentation-state normalization for common Ares superweapon fields.
 *
 * This adapter intentionally does not render a cameo, own a timer, or mutate
 * shared SuperWeapon/UI state. It gives those consumers one generic decision
 * surface for ShowCameo, TimerVisibility, and Group.
 */

export type AresSuperWeaponTimerVisibility =
    | "none"
    | "owner"
    | "allies"
    | "team"
    | "enemies"
    | "notallies"
    | "notowner"
    | "all";
export type AresSuperWeaponViewerRelation = "owner" | "ally" | "enemy" | "observer";
export type AresSuperWeaponMessageStage =
    | "detected"
    | "ready"
    | "launch"
    | "activate"
    | "abort"
    | "insufficientFunds"
    | "cannotFire";
export type AresSuperWeaponEvaStage =
    | "detected"
    | "ready"
    | "activated"
    | "impatient"
    | "insufficientFunds"
    | "selectTarget";
export type AresSuperWeaponOverlayStage =
    | "ready"
    | "charging"
    | "active"
    | "preparing"
    | "hold";

/** Resolve the relation used by the documented timer-visibility rules. */
export function resolveAresSuperWeaponViewerRelation(
    viewer: any,
    owner: any,
    alliances?: { areAllied?: (player1: any, player2: any) => boolean },
): AresSuperWeaponViewerRelation {
    if (!viewer?.isObserver && viewer === owner) return "owner";
    if (viewer?.isObserver || !viewer) return "observer";
    if (alliances?.areAllied?.(viewer, owner)) return "ally";
    return "enemy";
}

export interface AresSuperWeaponPresentationRules {
    showCameo?: boolean | string;
    swShowCameo?: boolean | string;
    autoFire?: boolean | string;
    swAutoFire?: boolean | string;
    showTimer?: boolean | string;
    timerVisibility?: string;
    swTimerVisibility?: string;
    animationVisibility?: string;
    swAnimationVisibility?: string;
    group?: number | string;
    swGroup?: number | string;
    evaDetected?: string;
    evaReady?: string;
    evaActivated?: string;
    evaImpatient?: string;
    evaInsufficientFunds?: string;
    evaSelectTarget?: string;
    messageDetected?: string;
    messageReady?: string;
    messageLaunch?: string;
    messageActivate?: string;
    messageAbort?: string;
    messageInsufficientFunds?: string;
    messageCannotFire?: string;
    messageFirerColor?: boolean | string;
    messageColor?: string;
    textPreparing?: string;
    textHold?: string;
    textReady?: string;
    textCharging?: string;
    textActive?: string;
    extensionEntries?: ReadonlyMap<string, string | string[]>;
}

export interface AresSuperWeaponPresentationState {
    /** Normalized authored value; AutoFire is applied only by cameoVisible. */
    showCameo: boolean;
    autoFire: boolean;
    showTimer: boolean;
    timerVisibility: AresSuperWeaponTimerVisibility;
    animationVisibility: AresSuperWeaponTimerVisibility;
    group: number;
}

const TIMER_VISIBILITIES = new Set<AresSuperWeaponTimerVisibility>([
    "none", "owner", "allies", "team", "enemies", "notallies", "notowner", "all",
]);

function normalize(value: string): string {
    return value.trim().toLocaleLowerCase("en-US");
}

function scalar(value: string | string[] | undefined): string | undefined {
    if (Array.isArray(value)) return value[0]?.trim() || undefined;
    return value?.trim() || undefined;
}

function rawEntry(
    rules: AresSuperWeaponPresentationRules,
    ...keys: string[]
): string | undefined {
    const expected = new Set(keys.map(normalize));
    for (const [key, value] of rules.extensionEntries ?? []) {
        if (expected.has(normalize(key))) return scalar(value);
    }
    return undefined;
}

function booleanValue(
    value: boolean | string | undefined,
    fallback: boolean,
): boolean {
    if (typeof value === "boolean") return value;
    const normalized = value === undefined ? "" : normalize(value);
    if (["yes", "true", "1", "on"].includes(normalized)) return true;
    if (["no", "false", "0", "off"].includes(normalized)) return false;
    return fallback;
}

function numberValue(value: number | string | undefined, fallback: number): number {
    const parsed = typeof value === "number"
        ? value
        : value === undefined
            ? NaN
            : Number(value.trim());
    return Number.isFinite(parsed) ? Math.trunc(parsed) : fallback;
}

function visibility(value: string | undefined): AresSuperWeaponTimerVisibility {
    const normalized = value === undefined ? "" : normalize(value);
    return TIMER_VISIBILITIES.has(normalized as AresSuperWeaponTimerVisibility)
        ? normalized as AresSuperWeaponTimerVisibility
        : "all";
}

function optionalLabel(value: string | undefined): string | null | undefined {
    if (value === undefined) return undefined;
    const normalized = normalize(value);
    return normalized === "" || normalized === "none" ? null : value.trim();
}

/**
 * Resolve a documented Ares EVA label without making custom SW types numeric.
 *
 * Ares names six EVA events for a superweapon: `EVA.Detected`, `EVA.Ready`,
 * `EVA.Activated`, `EVA.Impatient`, `EVA.InsufficientFunds` and
 * `EVA.SelectTarget`. The last three are the ones a player notices most:
 * the impatient line when the weapon is not ready yet, the refusal when the
 * credits are not there, and the prompt that asks for a target cell.
 */
export function resolveAresSuperWeaponEva(
    rules: AresSuperWeaponPresentationRules,
    stage: AresSuperWeaponEvaStage,
): string | null | undefined {
    const typed = stage === "detected"
        ? rules.evaDetected
        : stage === "ready"
            ? rules.evaReady
            : stage === "activated"
                ? rules.evaActivated
                : stage === "impatient"
                    ? rules.evaImpatient
                    : stage === "insufficientFunds"
                        ? rules.evaInsufficientFunds
                        : rules.evaSelectTarget;
    return optionalLabel(typed ?? rawEntry(rules, `EVA.${EVA_KEYS[stage]}`));
}

/** The authored key for each EVA stage. */
const EVA_KEYS: Record<AresSuperWeaponEvaStage, string> = {
    detected: "Detected",
    ready: "Ready",
    activated: "Activated",
    impatient: "Impatient",
    insufficientFunds: "InsufficientFunds",
    selectTarget: "SelectTarget",
};

/** Resolve a documented Ares CSF message label for one lifecycle stage. */
export function resolveAresSuperWeaponMessage(
    rules: AresSuperWeaponPresentationRules,
    stage: AresSuperWeaponMessageStage,
): string | null | undefined {
    const typed = stage === "detected"
        ? rules.messageDetected
        : stage === "ready"
            ? rules.messageReady
            : stage === "launch"
                ? rules.messageLaunch
                : stage === "activate"
                    ? rules.messageActivate
                    : stage === "abort"
                        ? rules.messageAbort
                        : stage === "insufficientFunds"
                            ? rules.messageInsufficientFunds
                            : rules.messageCannotFire;
    const key = stage === "insufficientFunds"
        ? "Message.InsufficientFunds"
        : stage === "cannotFire"
            ? "Message.CannotFire"
            : `Message.${stage[0].toUpperCase()}${stage.slice(1)}`;
    const resolved = optionalLabel(typed ?? rawEntry(rules, key));
    return resolved === undefined && stage === "cannotFire" ? "MSG:CannotFire" : resolved;
}

/** Whether Ares asks the UI to use the firing house's color for a message. */
export function isAresSuperWeaponMessageFirerColored(
    rules: AresSuperWeaponPresentationRules,
): boolean {
    return booleanValue(
        rules.messageFirerColor ?? rawEntry(rules, "Message.FirerColor"),
        false,
    );
}

/** Resolve the final message color, honoring FirerColor over Message.Color. */
export function resolveAresSuperWeaponMessageColor(
    rules: AresSuperWeaponPresentationRules,
    owner: any,
    fallback: any,
): any {
    if (isAresSuperWeaponMessageFirerColored(rules)) return owner ?? fallback;
    const color = optionalLabel(rules.messageColor ?? rawEntry(rules, "Message.Color"));
    return color ?? fallback;
}

/**
 * Resolve a documented cameo overlay label for a live superweapon state.
 *
 * Ares names five overlay texts: `Text.Preparing`, `Text.Hold`,
 * `Text.Ready`, `Text.Charging` and `Text.Active`. The engine's sidebar has
 * five matching states, so each one gets its own key rather than sharing
 * the "charging" text with the "preparing" one.
 */
export function resolveAresSuperWeaponOverlayText(
    rules: AresSuperWeaponPresentationRules,
    stage: AresSuperWeaponOverlayStage,
): string | null | undefined {
    const typed = stage === "ready"
        ? rules.textReady
        : stage === "charging"
            ? rules.textCharging
            : stage === "active"
                ? rules.textActive
                : stage === "preparing"
                    ? rules.textPreparing
                    : rules.textHold;
    const key = OVERLAY_KEYS[stage];
    return optionalLabel(typed ?? rawEntry(rules, `Text.${key}`));
}

/** The authored key for each overlay stage. */
const OVERLAY_KEYS: Record<AresSuperWeaponOverlayStage, string> = {
    ready: "Ready",
    charging: "Charging",
    active: "Active",
    preparing: "Preparing",
    hold: "Hold",
};

/** Normalize common Ares presentation fields using documented defaults. */
export function normalizeAresSuperWeaponPresentation(
    rules: AresSuperWeaponPresentationRules,
): AresSuperWeaponPresentationState {
    const showCameo = booleanValue(
        rules.showCameo ?? rules.swShowCameo ?? rawEntry(rules, "SW.ShowCameo", "ShowCameo"),
        true,
    );
    const autoFire = booleanValue(
        rules.autoFire ?? rules.swAutoFire ?? rawEntry(rules, "SW.AutoFire", "AutoFire"),
        false,
    );
    const showTimer = booleanValue(
        rules.showTimer ?? rawEntry(rules, "ShowTimer"),
        false,
    );
    const timerVisibilityValue = rules.timerVisibility ??
        rules.swTimerVisibility ??
        rawEntry(rules, "SW.TimerVisibility", "TimerVisibility");
    const animationVisibilityValue = rules.animationVisibility ??
        rules.swAnimationVisibility ??
        rawEntry(rules, "SW.AnimationVisibility", "AnimationVisibility");
    const group = numberValue(
        rules.group ?? rules.swGroup ?? rawEntry(rules, "SW.Group", "Group"),
        0,
    );
    return {
        showCameo,
        autoFire,
        showTimer,
        timerVisibility: visibility(timerVisibilityValue),
        animationVisibility: visibility(animationVisibilityValue),
        group,
    };
}

/**
 * Ares ignores SW.ShowCameo when AutoFire is disabled. In that mode the
 * ordinary cameo remains visible; when AutoFire is enabled, the authored
 * ShowCameo value controls visibility and defaults to yes.
 */
export function isAresSuperWeaponCameoVisible(
    rules: AresSuperWeaponPresentationRules,
): boolean {
    const state = normalizeAresSuperWeaponPresentation(rules);
    return !state.autoFire || state.showCameo;
}

/**
 * The Ares visibility mask.
 *
 * Ares masks the visibility with the bits `Owner`, `Allies` and `Enemies`,
 * and the combinations `Team` (owner and allies), `NotAllies` (owner and
 * enemies) and `NotOwner` (allies and enemies). The mask is a bit set: a
 * viewer sees the thing when the mask holds every bit of the viewer's
 * relation to the firer.
 */
const ARES_VISIBILITY_BITS = {
    none: 0x0,
    owner: 0x1,
    allies: 0x2,
    enemies: 0x4,
    team: 0x3,
    notallies: 0x5,
    notowner: 0x6,
    all: 0x7,
} as const;

/** The relation bit of a viewer to the firer. */
function aresViewerRelationBit(viewer: AresSuperWeaponViewerRelation): number {
    switch (viewer) {
        case "owner": return ARES_VISIBILITY_BITS.owner;
        case "ally":
        case "observer": return ARES_VISIBILITY_BITS.allies;
        case "enemy": return ARES_VISIBILITY_BITS.enemies;
        default: return ARES_VISIBILITY_BITS.none;
    }
}

/**
 * Whether the viewer may see the thing, under an Ares visibility mask.
 *
 * Ares asks whether the mask holds every bit of the viewer's relation to
 * the firer, so a mask of `NotAllies` is visible to the owner and to the
 * enemies but not to the allies.
 */
export function isAresVisibilityMaskVisible(
    visibility: string | undefined,
    viewer: AresSuperWeaponViewerRelation,
): boolean {
    const mask = aresVisibilityMask(visibility);
    if (mask === ARES_VISIBILITY_BITS.none) {
        return false;
    }
    const relation = aresViewerRelationBit(viewer);
    return (mask & relation) === relation;
}

/**
 * The mask an authored visibility names.
 *
 * Ares reads the value as a comma-separated list of tokens and ORs their
 * bits, so `owner,allies` is the same as `team`. An empty value is `none`
 * and an unrecognised token leaves the mask as it was.
 */
export function aresVisibilityMask(visibility: string | undefined): number {
    const raw = (visibility ?? "").trim();
    if (raw.length === 0) {
        return ARES_VISIBILITY_BITS.none;
    }
    let mask = ARES_VISIBILITY_BITS.none;
    for (const token of raw.split(",")) {
        const name = token.trim().toLocaleLowerCase("en-US");
        if (name.length === 0) {
            continue;
        }
        switch (name) {
            case "owner": mask |= ARES_VISIBILITY_BITS.owner; break;
            case "allies": mask |= ARES_VISIBILITY_BITS.allies; break;
            case "enemies": mask |= ARES_VISIBILITY_BITS.enemies; break;
            case "team": mask |= ARES_VISIBILITY_BITS.team; break;
            case "notallies": mask |= ARES_VISIBILITY_BITS.notallies; break;
            // Ares names the allies-and-enemies combination "others".
            case "others":
            case "notowner": mask |= ARES_VISIBILITY_BITS.notowner; break;
            case "all": mask |= ARES_VISIBILITY_BITS.all; break;
            default: break;
        }
    }
    return mask;
}

/**
 * Decide timer visibility from a normalized Ares house relation. Observers
 * are treated as allies, matching the documented Ares visibility rule.
 */
export function isAresSuperWeaponTimerVisible(
    rules: AresSuperWeaponPresentationRules,
    viewer: AresSuperWeaponViewerRelation,
): boolean {
    const state = normalizeAresSuperWeaponPresentation(rules);
    if (!state.showTimer) return false;
    return isAresVisibilityMaskVisible(state.timerVisibility, viewer);
}

/**
 * Decide whether the local viewer may see an Ares superweapon animation.
 * Ares uses the same owner/allies/team/enemies/all relation vocabulary for
 * animations and timers; observers are treated as allied viewers.
 */
export function isAresSuperWeaponAnimationVisible(
    rules: AresSuperWeaponPresentationRules,
    viewer: AresSuperWeaponViewerRelation,
): boolean {
    const state = normalizeAresSuperWeaponPresentation(rules);
    return isAresVisibilityMaskVisible(state.animationVisibility, viewer);
}

/** Return the stable authored group used to distinguish same-type weapons. */
export function getAresSuperWeaponPresentationGroup(
    rules: AresSuperWeaponPresentationRules,
): number {
    return normalizeAresSuperWeaponPresentation(rules).group;
}

/**
 * The EVA line a superweapon plays at a given stage, or undefined when the
 * stage has no authored line.
 *
 * The stages map onto the message stages the simulation publishes, so a
 * single lookup covers the launch announcements and the failure lines.
 */
export function resolveAresSuperWeaponStageEva(
    rules: AresSuperWeaponPresentationRules,
    stage: "detected" | "ready" | "activated" | "insufficientFunds" | "selectTarget",
): string | undefined {
    const resolved = resolveAresSuperWeaponEva(rules, stage);
    return resolved === null ? undefined : resolved;
}

/**
 * The EVA line for a player who pokes a superweapon that is not ready.
 *
 * Ares names this one `EVA.Impatient`. There is no vanilla equivalent, so
 * an author who does not name one gets no line at all rather than the
 * generic "not ready" message.
 */
export function resolveAresSuperWeaponImpatientEva(
    rules: AresSuperWeaponPresentationRules,
): string | undefined {
    const resolved = resolveAresSuperWeaponEva(rules, "impatient");
    return resolved === null ? undefined : resolved;
}
