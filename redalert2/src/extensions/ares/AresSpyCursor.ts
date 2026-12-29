import { PointerType } from "@/engine/type/PointerType";

/**
 * Antares `Cursor.Spy`: the mouse cursor shown when a spy is about to enter
 * a building.
 *
 * Antares names the cursor with an entry of the `[MouseCursors]` registry
 * (`CursorType::FindOrAllocate`), so the authored value is a cursor name.
 * The engine has no `[MouseCursors]` registry and a fixed pointer enum, so
 * the name is mapped onto the closest pointer the engine can show.
 *
 * The mapping is deliberately explicit: an unknown cursor name leaves the
 * ordinary occupy pointer in place instead of guessing.
 */

/** The cursor names Antares ships by default that have a pointer equivalent. */
const ARES_SPY_CURSOR_POINTERS: ReadonlyMap<string, PointerType> = new Map([
    ["enter", PointerType.Occupy],
    ["noenter", PointerType.NoOccupy],
    ["capture", PointerType.Occupy],
    ["sabotage", PointerType.Occupy],
    ["spytech", PointerType.Occupy],
    ["spypower", PointerType.Occupy],
    ["default", PointerType.Default],
    ["select", PointerType.Select],
    ["move", PointerType.Move],
    ["nomove", PointerType.NoMove],
    ["attack", PointerType.AttackRange],
    ["attackoutofrange", PointerType.AttackNoRange],
    ["repair", PointerType.RepairMove],
    ["engineerrepair", PointerType.RepairMove],
    ["norepair", PointerType.NoRepair],
    ["sell", PointerType.Sell],
    ["sellunit", PointerType.Sell],
    ["nosell", PointerType.NoSell],
    ["deploy", PointerType.Deploy],
    ["nodeploy", PointerType.NoDeploy],
    ["power", PointerType.Power],
    ["mindcontrol", PointerType.Unknown24],
    ["ironcurtain", PointerType.Iron],
    ["chronosphere", PointerType.Chrono],
    ["disguise", PointerType.Unknown25],
    ["ivanbomb", PointerType.Unknown26],
    ["nuke", PointerType.Nuke],
    ["lightningstorm", PointerType.Storm],
    ["demolish", PointerType.Dynamite],
    ["detonate", PointerType.DefuseBomb],
    ["disarm", PointerType.Unknown27],
    ["attackmove", PointerType.AttackMove],
]);

/**
 * Resolve an Antares spy cursor name to the engine's pointer type.
 *
 * Undefined means "no override": the caller keeps the ordinary pointer.
 */
export function resolveAresSpyCursor(cursorName: string): PointerType | undefined {
    const normalized = cursorName.trim().toLocaleLowerCase("en-US");
    if (!normalized) {
        return undefined;
    }
    return ARES_SPY_CURSOR_POINTERS.get(normalized);
}

/**
 * The cursor names the engine can map. Exposed for diagnostics and tests.
 */
export function getAresSpyCursorNames(): readonly string[] {
    return [...ARES_SPY_CURSOR_POINTERS.keys()];
}
