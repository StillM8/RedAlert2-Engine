import type { NpatchEdition } from "./Edition";

interface ProjectileShape {
    airburst?: boolean;
    splits?: boolean;
    airburstWeapon?: string;
    cluster?: number;
    vertical?: boolean;
    detonationAltitude?: number;
    shrapnelWeapon?: string;
    shrapnelCount?: number;
}
interface WeaponShape {
    name?: string;
    projectile?: string;
    warhead?: string;
    limboLaunch?: boolean;
    spawner?: boolean;
    isSonic?: boolean;
}
interface Lookup {
    getWeapon(name: string): WeaponShape;
    getProjectile(name: string): ProjectileShape;
    getWarhead(name: string): any;
}
export type NpatchImpactAirburstPlan = { weaponName: string; count: number } | { error: string };

/** Bounded safety limits, not claimed native limits. Validate the entire
 * configured chain before any ordinary impact child is created. In particular
 * a cyclic AirburstWeapon reference never creates even its first child. */
const MAX_CLUSTER = 64;
const MAX_DESCENDANTS = 256;
const MAX_DEPTH = 16;
function hasOtherSplit(rules: ProjectileShape): boolean {
    return !!(rules.airburst || rules.splits || rules.shrapnelWeapon && rules.shrapnelCount);
}
function specialChildWarhead(rules: any): boolean {
    return !!(rules.nukeMaker || rules.parasite || rules.sonic || rules.ivanBomb ||
        rules.bombDisarm || rules.mindControl || rules.isLocomotor || rules.airstrike ||
        rules.psychedelic || rules.temporal || rules.makesDisguise || rules.electricAssault);
}

/** #169 feature 20 separates impact children from the Airburst trajectory.
 * Qualify the ordinary Airburst=no route: the existing Airburst=yes/Splits
 * trajectory is not reinterpreted as native #169 without reference evidence. */
export function planNpatchImpactAirburst(
    edition: NpatchEdition | undefined, parentWeapon: WeaponShape,
    projectile: ProjectileShape, rules: Lookup,
): NpatchImpactAirburstPlan | undefined {
    if (edition !== "extended-169" || projectile.airburst || projectile.splits ||
        !projectile.airburstWeapon || !projectile.cluster) return undefined;
    const first = { weaponName: projectile.airburstWeapon.trim(), count: projectile.cluster };
    if (!first.weaponName) return undefined;
    if (parentWeapon.limboLaunch || parentWeapon.spawner || parentWeapon.isSonic || hasOtherSplit(projectile)) {
        return { error: "mixed parent delivery is outside the ordinary #169 impact path" };
    }
    const seen = new Set([parentWeapon.name?.toLowerCase()]);
    let current = projectile, parents = 1, descendants = 0;
    try {
        for (let depth=0; current.airburstWeapon && current.cluster; depth++) {
            if (depth >= MAX_DEPTH || !Number.isSafeInteger(current.cluster) ||
                current.cluster < 1 || current.cluster > MAX_CLUSTER) {
                return { error: "impact child count/depth is outside the bounded #169 path" };
            }
            parents *= current.cluster;
            descendants += parents;
            if (descendants > MAX_DESCENDANTS) {
                return { error: "impact child graph exceeds the bounded descendant budget" };
            }
            const childName = current.airburstWeapon.trim();
            const identity = childName.toLowerCase();
            if (seen.has(identity)) return { error: "cyclic AirburstWeapon reference " + childName };
            seen.add(identity);
            const weapon = rules.getWeapon(childName);
            if (!weapon.projectile || !weapon.warhead || weapon.limboLaunch || weapon.spawner || weapon.isSonic) {
                return { error: "unsupported child weapon " + childName };
            }
            const child = rules.getProjectile(weapon.projectile), warhead = rules.getWarhead(weapon.warhead);
            if (hasOtherSplit(child) || specialChildWarhead(warhead) ||
                child.vertical && (current.cluster !== 1 || (child.detonationAltitude ?? 0) !== 0)) {
                return { error: "unsupported mixed or vertical child delivery " + childName };
            }
            current = child;
        }
    }
    catch (error) {
        return { error: "invalid AirburstWeapon graph: " + (error as Error).message };
    }
    return first;
}

interface Cell { rx: number; ry: number }
/** The manual fixes the scattering area at 3×3 and the number at Cluster.
 * Single child uses the center (the documented two-warhead case). For a
 * complete nine-cell pool and Cluster=9 preserve one shot per cell.
 * Other supported counts use a deterministic seeded cell bag, repeating
 * only once the in-bounds bag is exhausted; exact native RNG is unknown. */
export function npatchImpactAirburstCells<T extends Cell>(
    center: T, count: number, getCell: (rx: number, ry: number) => T | undefined,
    randomIndex: (maxInclusive: number) => number,
): T[] {
    if (count === 1) return [center];
    const pool: T[] = [];
    for (let dy=-1;dy<=1;dy++) {
        for (let dx=-1;dx<=1;dx++) {
            const cell=getCell(center.rx+dx,center.ry+dy);
            if (cell) pool.push(cell);
        }
    }
    if (!pool.length) return [];
    if (count===9 && pool.length===9) return pool;
    const result: T[] = [];
    let bag: T[] = [];
    while (result.length < count) {
        if (!bag.length) bag=pool.slice();
        const [cell]=bag.splice(randomIndex(bag.length-1),1);
        result.push(cell);
    }
    return result;
}
