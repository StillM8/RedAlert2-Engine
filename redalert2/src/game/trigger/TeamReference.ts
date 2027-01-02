import { validTeamProgram,isStockTeamWaypointAttackAction } from "./TeamScriptProgram";
import type { IniSection } from "@/data/IniSection";
import { ObjectType } from "@/engine/type/ObjectType";

export type ResolvedTeamType = {
    id: string;
    section: IniSection;
};

function iniFiles(context: any): any[] {
    return [
        (context.map as any)?.mapFile,
        context.rules?.getIni?.(),
    ].filter((ini) => !!ini?.getSection);
}

function getSection(context: any, name: string): IniSection | undefined {
    for (const ini of iniFiles(context)) {
        const section = ini.getSection(name);
        if (section) {
            return section;
        }
    }
    return undefined;
}

function sectionValue(section: IniSection | undefined, key: string): string {
    const value = section?.getString(key)?.trim();
    return value ?? "";
}

function resolveListedSection(context: any, listName: string, reference: unknown): ResolvedTeamType | undefined {
    const value = String(reference ?? "").trim();
    if (!value) {
        return undefined;
    }
    if (/^\d+$/.test(value)) {
        const list = getSection(context, listName);
        const raw = list?.entries.get(value);
        const id = String(Array.isArray(raw) ? raw[0] ?? "" : raw ?? "").trim();
        const section = id ? getSection(context, id) : undefined;
        return section ? { id, section } : undefined;
    }
    const section = getSection(context, value);
    return section ? { id: value, section } : undefined;
}

export function resolveTeamType(context: any, reference: unknown): ResolvedTeamType | undefined {
    return resolveListedSection(context, "TeamTypes", reference);
}

export function resolveTaskForce(context: any, teamType: ResolvedTeamType): IniSection | undefined {
    const reference = sectionValue(teamType.section, "TaskForce");
    return resolveListedSection(context, "TaskForces", reference)?.section ??
        getSection(context, reference);
}

export function taskForceEntries(context: any, teamType: ResolvedTeamType): Array<{ count: number; type: string }> {
    const taskForce = resolveTaskForce(context, teamType) ?? teamType.section;
    const entries: Array<{ count: number; type: string }> = [];
    const keys = [...(taskForce?.entries.keys() ?? [])]
        .filter((key) => /^\d+$/.test(key))
        .sort((left, right) => Number(left) - Number(right));
    for (const key of keys) {
        const raw = taskForce?.entries.get(key);
        const value = String(Array.isArray(raw) ? raw.join(",") : raw);
        const [countValue, ...typeParts] = value.split(",");
        const count = Number(countValue);
        const type = typeParts.join(",").trim();
        if (Number.isSafeInteger(count) && count > 0 && type) {
            entries.push({ count, type });
        }
    }
    return entries;
}

export function resolveUnitRules(context: any, name: string): any | undefined {
    for (const type of [ObjectType.Infantry, ObjectType.Vehicle, ObjectType.Aircraft]) {
        try {
            if (!context.rules?.hasObject || context.rules.hasObject(name, type)) {
                const rules = context.rules?.getObject?.(name, type);
                if (rules) {
                    return rules;
                }
            }
        }
        catch {
        }
    }
    return undefined;
}

export function parseTeamWaypoint(value: unknown): number | undefined {
    const text = String(value ?? "").trim();
    if (/^\d+$/.test(text)) {
        return Number(text);
    }
    if (!/^[A-Z]+$/i.test(text)) {
        return undefined;
    }
    let column = 0;
    for (const character of text.toUpperCase()) {
        column = column * 26 + character.charCodeAt(0) - 64;
    }
    const waypoint = column - 1;
    return waypoint >= 0 ? waypoint : undefined;
}

/** Script programs use the same map-first lookup as TaskForces. */
export function teamScriptSteps(context: any, team: ResolvedTeamType): Array<{action: number; argument: number}> {
    const reference = sectionValue(team.section, "Script");
    if (!reference) return [];
    const script = resolveListedSection(context, "ScriptTypes", reference)?.section;
    if (!script) return [];
    const lines = [...script.entries]
        .filter(([key]) => /^\d+$/.test(key))
        .sort(([a], [b]) => Number(a) - Number(b));
    const steps = [];
    // Do not silently skip a malformed instruction and execute its successors.
    for (const [, raw] of lines) {
        const values = (Array.isArray(raw) ? raw : String(raw).split(",")).map(value => String(value).trim());
        if (values.length !== 2 || values.some(value =>
            !/^-?\d+$/.test(value) || !Number.isSafeInteger(Number(value)))) return [];
        steps.push({action: Number(values[0]), argument: Number(values[1])});
    }
    if(steps.some(step=>isStockTeamWaypointAttackAction(step.action)||step.action===15||step.action===63)&&lines.some(([,raw],index)=>
        String(Array.isArray(raw)?raw.join(","):raw).trim()!==steps[index].action+","+steps[index].argument))return [];
    // Jump operands address authored one-based line numbers; the narrow
    // timed-guard path also requires its exact three authored lines.
    // Never compact a sparse, aliased or noncanonical special program.
    if(steps.some(step=>isStockTeamWaypointAttackAction(step.action)||step.action===15||step.action===63||step.action===5||step.action===6)&&lines.some(([key],index)=>key!==String(index)))return [];
    return steps;
}

/** CreateTeam recruits the named task force from existing units of its owner.
 * It must not steal a unit, spawn a replacement, or commit a partial formation. */
export function scriptedTaskForceMembers(context: any, team: ResolvedTeamType, owner: any): any[] | undefined {
    const steps=teamScriptSteps(context,team);
    if (!sectionValue(team.section, "TaskForce") || !validTeamProgram(steps, context)) return undefined;
    // Waypoint attack and terminal entry scripts qualify already-existing ordinary members only.
    // Preserve the previous legacy recruitment fallback if it is missing;
    // do not admit this program to a paid-demand controller.
    const missing=isStockTeamWaypointAttackAction(steps[0].action)||steps[0].action===15||steps[0].action===63?undefined:[];
    // Explicit mission/group recruitment still uses the existing runtime.
    const group = sectionValue(team.section, "Group");
    if ((group && group !== "-1") || sectionValue(team.section, "Mission")) return undefined;
    const specs = taskForceEntries(context, team);
    if (!specs.length) return missing;
    const free = (context.world?.getAllObjects?.() ?? [])
        .filter((unit: any) => unit?.owner === owner && unit.isSpawned &&
            !unit.isDestroyed && !unit.isDisposed && !unit.limboData &&
            !context.teamRuntime?.getTeamForObject?.(unit.id)&&!context.teamRuntime?.hasDetachedBattleBunkerActor?.(unit.id))
        .sort((a: any, b: any) => a.id - b.id);
    const selected: any[] = [];
    for (const spec of specs) {
        const matches = free.filter((unit: any) => String(unit.name).toUpperCase() === spec.type.toUpperCase() &&
            !selected.includes(unit));
        if (matches.length < spec.count) return missing;
        selected.push(...matches.slice(0, spec.count));
    }
    return selected;
}

/** An arriving team with an unload before any explicit boarding order carries
 * compatible members in real cargo. Walking units and excess cargo stay on foot. */
export function boardReinforcementCargo(context: any, team: ResolvedTeamType, members: readonly any[]): void {
    const firstCargoStep = teamScriptSteps(context, team).find(step => step.action === 8 || step.action === 14);
    if (firstCargoStep?.action !== 8 || !context.limboObject) return;
    const carriers = members.filter(unit => (unit.transportTrait?.getMaxCapacity?.() ?? 0) > 0);
    for (const unit of members) {
        if (carriers.includes(unit) || !unit.isSpawned || unit.limboData) continue;
        const carrier = carriers.find(candidate => candidate.transportTrait.unitFitsInside(unit));
        if (!carrier) continue;
        context.limboObject(unit, {selected: false, inTransport: true});
        carrier.transportTrait.units.push(unit);
    }
}
