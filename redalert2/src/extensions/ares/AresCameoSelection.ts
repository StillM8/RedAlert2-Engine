/**
 * Which cameo a sidebar item shows.
 *
 * Ares does not decide this by looking at the factory a unit comes from. It
 * asks whether the *house* would build the unit veteran: the country's
 * veteran lists name the types that start veteran, and an infiltrated
 * factory makes everything it builds veteran as well.
 *
 * The two halves matter separately. A country that lists a unit in
 * `VeteranInfantry` shows the veteran cameo for that unit and no other; an
 * infiltrated barracks shows the veteran cameo for every infantry the
 * barracks can build, but not for the naval ones, because the naval yard is
 * a separate building.
 *
 * The building case has one extra subtlety: a building that undeploys into a
 * unit wears that unit's cameo, so it follows the *unit's* rule rather than
 * the building's own.
 */

export type AresCameoCategory = "infantry" | "unit" | "aircraft" | "building";

export interface AresCameoSelectionRules {
    /** The type's category. */
    category: AresCameoCategory;
    /** The type's name, used for the country's veteran lists. */
    name?: string;
    /** Whether the type can gain a rank at all. */
    trainable?: boolean;
    /** Whether the type is a naval unit. */
    naval?: boolean;
    /** The building this type undeploys into, if any. */
    undeploysInto?: AresCameoSelectionRules;
}

export interface AresCameoSelectionHouse {
    /** The country's `VeteranInfantry` list. */
    veteranInfantry?: readonly string[];
    /** The country's `VeteranUnits` list. */
    veteranUnits?: readonly string[];
    /** The country's `VeteranAircraft` list. */
    veteranAircraft?: readonly string[];
    /** The country's `VeteranBuildings` list. */
    veteranBuildings?: readonly string[];
    /** Whether the barracks was infiltrated. */
    barracksInfiltrated?: boolean;
    /** Whether the war factory was infiltrated. */
    warFactoryInfiltrated?: boolean;
    /** Whether the naval yard was infiltrated. */
    navalYardInfiltrated?: boolean;
    /** Whether the aircraft factory was infiltrated. */
    aircraftFactoryInfiltrated?: boolean;
    /** Whether the construction yard was infiltrated. */
    buildingInfiltrated?: boolean;
}

function listContains(list: readonly string[] | undefined, name: string | undefined): boolean {
    if (!list || !name) {
        return false;
    }
    const wanted = name.trim().toLocaleLowerCase("en-US");
    return list.some(entry => String(entry ?? "").trim().toLocaleLowerCase("en-US") === wanted);
}

/**
 * Whether the house builds this type veteran.
 *
 * This is Antares' `TechnoTypeExt::ExtData::CameoIsElite`.
 */
export function isAresCameoElite(
    rules: AresCameoSelectionRules | undefined,
    house: AresCameoSelectionHouse | undefined,
): boolean {
    if (!rules || !house) {
        return false;
    }
    switch (rules.category) {
        case "infantry":
            // An infiltrated barracks makes every land infantry it can build
            // veteran. Naval infantry comes from the naval yard, not the
            // barracks, so it keeps the country's list rule.
            if (house.barracksInfiltrated && !rules.naval && rules.trainable) {
                return true;
            }
            return listContains(house.veteranInfantry, rules.name);
        case "unit": {
            // Naval and land vehicles come from different factories, so the
            // house keeps one infiltration flag for each.
            if (rules.trainable) {
                const infiltrated = rules.naval
                    ? house.navalYardInfiltrated
                    : house.warFactoryInfiltrated;
                if (infiltrated) {
                    return true;
                }
            }
            return listContains(house.veteranUnits, rules.name);
        }
        case "aircraft":
            if (rules.trainable && house.aircraftFactoryInfiltrated) {
                return true;
            }
            return listContains(house.veteranAircraft, rules.name);
        case "building": {
            // A building that undeploys into a unit wears that unit's cameo,
            // so it follows the unit's rule.
            if (rules.undeploysInto) {
                return isAresCameoElite(rules.undeploysInto, house);
            }
            if (rules.trainable && house.buildingInfiltrated) {
                return true;
            }
            return listContains(house.veteranBuildings, rules.name);
        }
    }
}

/**
 * The legacy SHP cameo a sidebar item shows.
 *
 * Ares shows the alternate cameo for a veteran unit and the base cameo
 * otherwise. A type with no alternate cameo keeps the base one.
 */
export function resolveAresLegacyCameo(
    rules: { cameo?: string; altCameo?: string },
    elite: boolean,
): string | undefined {
    if (elite && rules.altCameo) {
        return rules.altCameo;
    }
    return rules.cameo;
}

/**
 * The PCX cameo a sidebar item shows.
 *
 * Ares prefers the alternate PCX for a veteran unit, but only when the type
 * actually has one; otherwise the base PCX is used. A type with no PCX at
 * all falls back to the legacy SHP.
 */
export function resolveAresCameoPcxName(
    rules: { cameoPcx?: string; altCameoPcx?: string },
    elite: boolean,
): string | undefined {
    if (elite && rules.altCameoPcx) {
        return rules.altCameoPcx;
    }
    return rules.cameoPcx;
}
