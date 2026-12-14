/**
 * Ares/Antares mouse cursor names and the engine's pointer types.
 *
 * Ares lets a TechnoType name the cursor it shows for an action, and the
 * named cursors are defined in the `[MouseCursors]` section. The engine
 * renders a cursor by picking a frame range out of the cursor SHP, so a
 * named cursor resolves to the pointer type that draws the same shape.
 *
 * The mapping is data: it lives here rather than in the GUI so that the
 * rules layer can resolve a name without importing renderer code.
 */
import { PointerType } from "@/engine/type/PointerType";

/**
 * The cursor names the engine knows, mapped to the pointer type that draws
 * them. The names match the vanilla cursor table Ares builds its default
 * cursors from. The keys are lower case because INI key spelling is not
 * significant.
 */
const CURSOR_NAME_TO_POINTER_TYPE: Record<string, PointerType> = {
    // Movement.
    "move": PointerType.Move,
    "nomove": PointerType.NoMove,
    // Deployment.
    "deploy": PointerType.Deploy,
    "nodeploy": PointerType.NoDeploy,
    // Entry.
    "enter": PointerType.Occupy,
    "noenter": PointerType.NoOccupy,
    // Attack.
    "attack": PointerType.AttackRange,
    "attackoutofrange": PointerType.AttackNoRange,
    // Misc.
    "select": PointerType.Select,
    "sell": PointerType.Sell,
    "nosell": PointerType.NoSell,
    "repair": PointerType.RepairMove,
    "norepair": PointerType.NoRepair,
    "guard": PointerType.Guard,
    "disguise": PointerType.EngineerDamage,
    "ivanbomb": PointerType.Dynamite,
    "mindcontrol": PointerType.Iron,
    "crush": PointerType.Unknown19,
    "spytech": PointerType.Unknown18,
    "paradrop": PointerType.Para,
    "lightningstorm": PointerType.Storm,
    "nuke": PointerType.Nuke,
    "power": PointerType.Power,
    "ironcurtain": PointerType.Iron,
    "chronosphere": PointerType.Chrono,
    "attackmove": PointerType.AttackMove,
    "beacon": PointerType.Beacon,
};

function normalizeCursorName(name: string): string {
    return name.trim().toLocaleLowerCase("en-US");
}

/**
 * Resolve a cursor name to the pointer type that draws it.
 *
 * Returns undefined for a name the engine does not know, so an authored
 * cursor the engine cannot draw leaves the vanilla pointer in place instead
 * of blanking the mouse.
 */
export function resolveAresCursorPointerType(name: string | undefined): PointerType | undefined {
    if (!name) {
        return undefined;
    }
    const normalized = normalizeCursorName(name);
    const direct = CURSOR_NAME_TO_POINTER_TYPE[normalized];
    if (direct !== undefined) {
        return direct;
    }
    // Ares also accepts the "CUR_xx" placeholder names, which carry no shape
    // of their own; they are skipped rather than mapped to a wrong cursor.
    return undefined;
}

/**
 * Resolve a cursor name to a pointer type, falling back to the given
 * default when the name is unknown.
 */
export function resolveAresCursorPointerTypeOr(
    name: string | undefined,
    fallback: PointerType,
): PointerType {
    return resolveAresCursorPointerType(name) ?? fallback;
}
