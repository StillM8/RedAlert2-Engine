/**
 * Ares `Operator=` semantics.
 *
 * Antares decides whether a Techno is operated in `TechnoExt::ExtData::IsOperated`:
 *
 *  - When the TechnoType names specific operators, the Techno is operated when
 *    one of its PASSENGERS is one of those operator InfantryTypes or VehicleTypes. The check
 *    is by InfantryType identity, not by display name.
 *  - When the TechnoType names the `_ANY_` sentinel, the Techno is operated
 *    when it has ANY passenger at all. Antares does not restrict the sentinel
 *    to infantry: `IsAPromiscuousWhoreAndLetsAnyoneRideIt` only asks whether
 *    the passenger list is non-empty.
 *  - When the TechnoType authors none, an empty list or no operator key at all, the Techno is always
 *    operated. That is the vanilla path and it must stay untouched.
 *
 * The host of an operator requirement is a transport (a vehicle or aircraft
 * that carries passengers) or an InfantryAbsorb building (which garrisons
 * infantry). Both hosts are read here so the runtime trait, the AI and the
 * tests all agree on the same predicate.
 */

/** The sentinel Antares uses for "any passenger will do". */
export const ARES_OPERATOR_ANY_SENTINEL = "_ANY_";

/** Normalises an authored identifier for case-insensitive comparison. */
export function normalizeAresOperatorId(value: unknown): string {
    return String(value ?? "").trim().toLocaleLowerCase("en-US");
}

/**
 * True when the raw authored value is the `_ANY_` sentinel.
 *
 * Antares compares the raw string with `strcmp(..., "_ANY_") == 0`, so the
 * sentinel is case-SENSITIVE there. The engine's own INI reader is
 * case-insensitive for keys but preserves the value's case, so the check is
 * done case-insensitively here to stay usable from a case-insensitive INI
 * source. A value that is only whitespace or empty is never the sentinel.
 */
export function isAresOperatorAnySentinel(value: unknown): boolean {
    return normalizeAresOperatorId(value) === normalizeAresOperatorId(ARES_OPERATOR_ANY_SENTINEL);
}

/** The parsed operator requirement of one TechnoType. */
export interface AresOperatorRequirement {
    /** Specific InfantryType or VehicleType names that may operate the Techno. */
    readonly operators: readonly string[];
    /** True when the TechnoType named the `_ANY_` sentinel. */
    readonly any: boolean;
}

/**
 * Parse an authored `Operator=` list into a requirement.
 *
 * The sentinel wins over any specific names: Antares clears the operator list
 * when it sees `_ANY_`, so a list that contains both behaves like `_ANY_`.
 * The documented none sentinel or an empty list means no requirement, which
 * is the vanilla path.
 */
export function parseAresOperatorRequirement(values: readonly unknown[] | undefined): AresOperatorRequirement {
    const entries = (values ?? [])
        .flatMap(value => String(value ?? "").split(","))
        .map(value => value.trim())
        .filter(value => value.length > 0 && normalizeAresOperatorId(value) !== "none");
    if (entries.some(entry => isAresOperatorAnySentinel(entry))) {
        return { operators: [], any: true };
    }
    const operators: string[] = [];
    const seen = new Set<string>();
    for (const entry of entries) {
        const key = normalizeAresOperatorId(entry);
        if (!key || seen.has(key)) continue;
        seen.add(key);
        operators.push(entry);
    }
    return { operators, any: false };
}

/** The passenger host of an operator requirement. */
export interface AresOperatorHost {
    /** The passengers carried by a transport. */
    transportTrait?: { units?: readonly any[] } | null;
    /** The occupants garrisoned by an InfantryAbsorb building. */
    garrisonTrait?: { units?: readonly any[] } | null;
}

/**
 * The passengers that count towards an operator requirement.
 *
 * Antares asks the Techno for its PASSENGERS. A building's garrison is the
 * engine's equivalent of a passenger list for an InfantryAbsorb host, so both
 * are accepted. The transport list wins when a host somehow has both, because
 * the transport is the list the host actually carries people in.
 */
export function aresOperatorPassengers(host: AresOperatorHost | null | undefined): readonly any[] {
    if (!host) return [];
    const transported = host.transportTrait?.units;
    if (Array.isArray(transported)) return transported;
    const garrisoned = host.garrisonTrait?.units;
    if (Array.isArray(garrisoned)) return garrisoned;
    return [];
}

/**
 * The authored TechnoType name of a passenger.
 *
 * Antares compares the passenger's `GetTechnoType()` pointer against the
 * operator TechnoType pointers. The engine resolves the same identity by the
 * authored InfantryType name, so the name is the canonical key here.
 */
export function aresOperatorPassengerTypeName(passenger: any): string {
    return normalizeAresOperatorId(passenger?.rules?.name ?? passenger?.name);
}

/**
 * Whether the host currently satisfies its operator requirement.
 *
 * Returns true when the TechnoType authors no operator requirement at all:
 * an unoperated requirement does not exist, so the Techno is operated.
 */
export function isAresOperatorRequirementMet(
    requirement: AresOperatorRequirement | null | undefined,
    host: AresOperatorHost | null | undefined,
): boolean {
    // No authored requirement: the Techno is operated, exactly as in vanilla.
    if (!requirement) return true;
    if (requirement.any === true) {
        // `_ANY_` accepts ANY passenger, not only infantry.
        return aresOperatorPassengers(host).length > 0;
    }
    if (requirement.operators.length === 0) {
        return true;
    }
    const expected = new Set(requirement.operators.map(normalizeAresOperatorId));
    return aresOperatorPassengers(host).some(passenger => {
        const typeName = aresOperatorPassengerTypeName(passenger);
        return typeName.length > 0 && expected.has(typeName);
    });
}

/**
 * The operator passenger that satisfies the requirement, when there is one.
 *
 * The runtime needs the passenger itself so it can remove exactly the
 * operator when the driver is killed. The `_ANY_` case resolves to the FIRST
 * passenger, which matches Antares' `RemoveFirstPassenger()` behaviour.
 */
export function findAresOperatorPassenger(
    requirement: AresOperatorRequirement | null | undefined,
    host: AresOperatorHost | null | undefined,
): any | undefined {
    if (!requirement) return undefined;
    const passengers = aresOperatorPassengers(host);
    if (!passengers.length) return undefined;
    if (requirement.any === true) {
        return passengers[0];
    }
    if (requirement.operators.length === 0) {
        return undefined;
    }
    const expected = new Set(requirement.operators.map(normalizeAresOperatorId));
    return passengers.find(passenger => {
        const typeName = aresOperatorPassengerTypeName(passenger);
        return typeName.length > 0 && expected.has(typeName);
    });
}
