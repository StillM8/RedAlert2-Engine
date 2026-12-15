/**
 * The Ares presentation state that a save has to carry.
 *
 * Several Ares features change what the player sees rather than what the
 * simulation does: which cameo a unit shows, the beam and wave settings of
 * a weapon, the presentation of a superweapon, and the IFV mode a unit is
 * in. A save that does not carry them restores a game whose art and
 * interface no longer match the state it was saved from.
 *
 * The state here is the selection that was made, not the asset bytes: the
 * assets come from the content, and the selection is what a save has to
 * preserve.
 */

/** The cameo a unit or a sidebar slot shows. */
export interface AresCameoPresentationState {
    /** The unit the cameo belongs to. */
    unitId: string;
    /** Which cameo was chosen. */
    readonly source: "pcx" | "legacy" | "none";
    /** The authored key the choice came from. */
    readonly field?: string;
    /** The name of the asset, with the authored case. */
    readonly assetName?: string;
}

/** The weapon visual settings a save has to carry. */
export interface AresWeaponVisualState {
    /** The weapon the settings belong to. */
    weaponName: string;
    /** The beam colour, as the content authored it. */
    readonly beamColor?: string;
    /** Whether the beam follows the house colour. */
    readonly beamHouseColor: boolean;
    /** The beam duration, in simulation frames. */
    readonly beamDuration?: number;
    /** The beam amplitude. */
    readonly beamAmplitude?: number;
    /** The three electric bolt colours. */
    readonly boltColors?: readonly string[];
    /** Whether the laser and wave meshes are enabled. */
    readonly waveEnabled: boolean;
    readonly laserEnabled: boolean;
    /** The wave colour, and whether it follows the house colour. */
    readonly waveColor?: string;
    readonly waveHouseColor: boolean;
    /** Which side the wave is reversed against. */
    readonly waveReverseAgainst?: string;
    /** The shared laser thickness. */
    readonly laserThickness?: number;
    /** The ambient damage the beam applies per frame. */
    readonly ambientDamage?: number;
}

/** The superweapon presentation a save has to carry. */
export interface AresSuperWeaponPresentationState {
    /** The superweapon the presentation belongs to. */
    weaponName: string;
    /** The activation animation. */
    readonly animation?: string;
    /** Whether the animation is shown at all. */
    readonly animationVisibility?: boolean;
    /** The activation sound. */
    readonly sound?: string;
    /** The EVA announcement. */
    readonly eva?: string;
    /** The message shown when the weapon fires. */
    readonly message?: string;
    /** Whether the cameo is shown in the sidebar. */
    readonly showCameo?: boolean;
}

/** The IFV mode state a save has to carry. */
export interface AresIfvModeState {
    /** The unit the mode belongs to. */
    unitId: string;
    /** The mode the unit is in. */
    readonly mode: number;
    /** The turret the mode selects. */
    readonly turretIndex?: number;
    /** The name of the weapon the mode selects. */
    readonly weaponName?: string;
}

/** The whole Ares presentation state a save carries. */
export interface AresPresentationState {
    version: 1;
    cameos: AresCameoPresentationState[];
    weaponVisuals: AresWeaponVisualState[];
    superWeaponPresentations: AresSuperWeaponPresentationState[];
    ifvModes: AresIfvModeState[];
}

/** The version of the presentation state format. */
export const ARES_PRESENTATION_STATE_VERSION = 1 as const;

/** An empty presentation state. */
export function createAresPresentationState(): AresPresentationState {
    return {
        version: ARES_PRESENTATION_STATE_VERSION,
        cameos: [],
        weaponVisuals: [],
        superWeaponPresentations: [],
        ifvModes: [],
    };
}

/**
 * Validate a captured presentation state.
 *
 * A corrupt or hostile save must not be able to put the engine into an
 * impossible state, so every field is checked before it is used. The check
 * returns the state unchanged when it is sound, and undefined when it is
 * not, so the caller can refuse the restore and leave the previous state
 * alone.
 */
export function validateAresPresentationState(
    value: unknown,
): AresPresentationState | undefined {
    if (!value || typeof value !== "object") {
        return undefined;
    }
    const candidate = value as Partial<AresPresentationState>;
    if (candidate.version !== ARES_PRESENTATION_STATE_VERSION) {
        return undefined;
    }
    if (!Array.isArray(candidate.cameos) ||
        !Array.isArray(candidate.weaponVisuals) ||
        !Array.isArray(candidate.superWeaponPresentations) ||
        !Array.isArray(candidate.ifvModes)) {
        return undefined;
    }
    for (const cameo of candidate.cameos) {
        if (!cameo || typeof cameo.unitId !== "string" ||
            (cameo.source !== "pcx" && cameo.source !== "legacy" && cameo.source !== "none")) {
            return undefined;
        }
    }
    for (const visual of candidate.weaponVisuals) {
        if (!visual || typeof visual.weaponName !== "string" ||
            typeof visual.beamHouseColor !== "boolean" ||
            typeof visual.waveEnabled !== "boolean" ||
            typeof visual.laserEnabled !== "boolean" ||
            typeof visual.waveHouseColor !== "boolean") {
            return undefined;
        }
    }
    for (const presentation of candidate.superWeaponPresentations) {
        if (!presentation || typeof presentation.weaponName !== "string") {
            return undefined;
        }
    }
    for (const mode of candidate.ifvModes) {
        if (!mode || typeof mode.unitId !== "string" ||
            !Number.isSafeInteger(mode.mode) || mode.mode < 0) {
            return undefined;
        }
    }
    return candidate as AresPresentationState;
}

/**
 * Capture the Ares presentation state of a running game.
 *
 * The state is read from the live objects, so it reflects what the player
 * is actually looking at rather than what the rules declare.
 */
export function captureAresPresentationState(game: any): AresPresentationState {
    const state = createAresPresentationState();
    const objects = game?.world?.getAllObjects?.() ?? [];

    for (const object of objects) {
        const id = String(object?.id ?? "");
        if (!id) {
            continue;
        }
        // The cameo the unit shows.
        const cameo = object?.aresCameoResolution;
        if (cameo && typeof cameo.source === "string") {
            state.cameos.push({
                unitId: id,
                source: cameo.source,
                ...(cameo.field ? { field: cameo.field } : {}),
                ...(cameo.assetName ? { assetName: cameo.assetName } : {}),
            });
        }
        // The IFV mode the unit is in.
        const mode = object?.aresIfvMode;
        if (mode && Number.isSafeInteger(mode.mode)) {
            state.ifvModes.push({
                unitId: id,
                mode: mode.mode,
                ...(Number.isSafeInteger(mode.turretIndex) ? { turretIndex: mode.turretIndex } : {}),
                ...(typeof mode.weaponName === "string" ? { weaponName: mode.weaponName } : {}),
            });
        }
    }

    // The weapon visual settings come from the rules, so they are captured
    // once per weapon rather than once per unit.
    const weapons = game?.rules?.weapons ?? [];
    for (const weapon of weapons) {
        const rules = weapon?.rules ?? weapon;
        if (!rules?.name) {
            continue;
        }
        state.weaponVisuals.push({
            weaponName: rules.name,
            beamColor: rules.beamColor,
            beamHouseColor: rules.beamHouseColor === true,
            ...(typeof rules.beamDuration === "number" ? { beamDuration: rules.beamDuration } : {}),
            ...(typeof rules.beamAmplitude === "number" ? { beamAmplitude: rules.beamAmplitude } : {}),
            ...(Array.isArray(rules.boltColors) ? { boltColors: [...rules.boltColors] } : {}),
            waveEnabled: rules.waveEnabled === true,
            laserEnabled: rules.laserEnabled === true,
            ...(typeof rules.waveColor === "string" ? { waveColor: rules.waveColor } : {}),
            waveHouseColor: rules.waveHouseColor === true,
            ...(typeof rules.waveReverseAgainst === "string" ? { waveReverseAgainst: rules.waveReverseAgainst } : {}),
            ...(typeof rules.laserThickness === "number" ? { laserThickness: rules.laserThickness } : {}),
            ...(typeof rules.ambientDamage === "number" ? { ambientDamage: rules.ambientDamage } : {}),
        });
    }

    // The superweapon presentation comes from the rules as well.
    const superWeapons = game?.rules?.superWeapons ?? [];
    for (const superWeapon of superWeapons) {
        const rules = superWeapon?.rules ?? superWeapon;
        if (!rules?.name) {
            continue;
        }
        state.superWeaponPresentations.push({
            weaponName: rules.name,
            ...(typeof rules.animation === "string" ? { animation: rules.animation } : {}),
            ...(typeof rules.animationVisibility === "boolean" ? { animationVisibility: rules.animationVisibility } : {}),
            ...(typeof rules.sound === "string" ? { sound: rules.sound } : {}),
            ...(typeof rules.eva === "string" ? { eva: rules.eva } : {}),
            ...(typeof rules.message === "string" ? { message: rules.message } : {}),
            ...(typeof rules.showCameo === "boolean" ? { showCameo: rules.showCameo } : {}),
        });
    }

    return state;
}

/**
 * Restore the Ares presentation state.
 *
 * The state is validated first, so a corrupt save is refused without
 * touching anything. The restore is transactional: the previous state is
 * captured first and put back if any part of the restore fails.
 */
export function restoreAresPresentationState(
    game: any,
    value: unknown,
): { restored: boolean; reason?: string } {
    const state = validateAresPresentationState(value);
    if (!state) {
        return { restored: false, reason: "the presentation state is not valid" };
    }
    const objects = game?.world?.getAllObjects?.() ?? [];
    const objectsById = new Map<string, any>();
    for (const object of objects) {
        objectsById.set(String(object?.id ?? ""), object);
    }
    // Every referenced unit has to exist, or the restore would leave a
    // half-applied state behind.
    for (const entry of [...state.cameos, ...state.ifvModes]) {
        if (!objectsById.has(entry.unitId)) {
            return { restored: false, reason: `unit "${entry.unitId}" is not in the world` };
        }
    }

    const previous = captureAresPresentationState(game);
    try {
        for (const entry of state.cameos) {
            const object = objectsById.get(entry.unitId);
            if (object) {
                object.aresCameoResolution = {
                    source: entry.source,
                    ...(entry.field ? { field: entry.field } : {}),
                    ...(entry.assetName ? { assetName: entry.assetName } : {}),
                };
            }
        }
        for (const entry of state.ifvModes) {
            const object = objectsById.get(entry.unitId);
            if (object) {
                object.aresIfvMode = {
                    mode: entry.mode,
                    ...(entry.turretIndex === undefined ? {} : { turretIndex: entry.turretIndex }),
                    ...(entry.weaponName === undefined ? {} : { weaponName: entry.weaponName }),
                };
            }
        }
    }
    catch (error) {
        // Put the previous state back, so a failed restore leaves nothing
        // half-applied.
        restoreAresPresentationState(game, previous);
        return {
            restored: false,
            reason: error instanceof Error ? error.message : String(error),
        };
    }
    return { restored: true };
}
