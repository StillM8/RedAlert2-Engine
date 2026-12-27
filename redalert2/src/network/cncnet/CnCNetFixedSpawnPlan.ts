/** Offline fixed-start projection for the installed XNA 2.12.10 and yr-patches
 * 326e828. Not a native launcher or random-start/observer simulator. */
import { inspectCnCNetLaunch, type LaunchCheck } from './CnCNetLaunchCheck';
import { readSimpleEffectiveIni } from './CnCNetEffectiveSetup';

export interface ResolvedCnCNetHouse {
    multi: number;
    humanName?: string;
    aiIndex?: number;
    color: number;
    side: number;
}
export interface FixedSpawnHouse extends ResolvedCnCNetHouse {
    waypoint: number;
    lobbySlot: number;
    x: number;
    y: number;
}
function nonnegative(s: string | undefined, field: string, upper = 0x7fffffff) {
    if (s === undefined || !/^\d+$/.test(s) || !Number.isSafeInteger(+s) || +s > upper)
        throw new Error('Explicit ' + field + ' is required.');
    return Number(s);
}

/** Pinned normal-launch house roster; independent of waypoint resolution. */
export function projectResolvedCnCNetHouses(launch: LaunchCheck): ResolvedCnCNetHouse[] {
    if (launch.players.some(p => p.spectator || p.side < 0 || p.color < 0))
        throw new Error('Observers or unresolved human sides/colors are not supported.');
    const houses = launch.houseSettings;
    for (const [k,v] of houses) {
        if (k.startsWith('[isspectator].') && !/^(no|false|0)$/i.test(v))
            throw new Error('Observer house configuration is not supported.');
    }
    // XNA indexes human MultiN by ascending resolved game COLOR, not by
    // Settings/OtherN perspective. AI house slots follow in AI roster order.
    const seats: Omit<ResolvedCnCNetHouse,'multi'>[] =
        [...launch.players].sort((a,b) => a.color-b.color)
            .map(p => ({humanName:p.name,color:p.color,side:p.side}));
    for (let i=0; i<launch.aiCount; i++) {
        const multi = seats.length + 1;
        seats.push({aiIndex:i,color:nonnegative(houses.get('[housecolors].multi'+multi),'AI color'),
            side:nonnegative(houses.get('[housecountries].multi'+multi),'AI country')});
    }
    if (new Set(seats.map(p => p.color)).size !== seats.length)
        throw new Error('Duplicate game color: native house order is ambiguous.');
    for (const k of houses.keys()) {
        const override = /^\[(housecolors|housecountries|househandicaps)\]\.multi([1-8])$/.exec(k);
        if (/^\[(housecolors|housecountries|househandicaps)\]/.test(k) &&
            (!override || Number(override[2]) <= launch.players.length || Number(override[2]) > seats.length))
            throw new Error('Unexpected house override; human identities must come from the launcher roster.');
    }
    return seats.map((seat,i)=>({...seat,multi:i+1}));
}

/** Caller supplies the FINAL generated spawnmap.ini, not a source map. The
 * installed client can rewrite both SpawnLocations and Waypoints for stacked
 * starts. Do not try to infer either of those transforms from a source map.
 * Equal cells with distinct waypoint IDs are recorded, but initial native
 * unit placement for such stacked starts is not qualified here. */
export function projectFixedCnCNetSpawns(spawnIni: string, generatedMap: string) {
    const launch = inspectCnCNetLaunch(spawnIni);
    if (launch.scenario.toLowerCase() !== 'spawnmap.ini')
        throw new Error('This projection requires a generated spawnmap.ini launch.');
    const houses=launch.houseSettings;
    const seats=projectResolvedCnCNetHouses(launch);
    const positions = new Map<number,number>();
    const waypoints = readSimpleEffectiveIni(generatedMap).get('waypoints');
    if (!waypoints) throw new Error('Generated map has no [Waypoints].');
    for (const [key,value] of waypoints) {
        if (!/^\d+$/.test(key) || String(Number(key)) !== key) {
            throw new Error('Noncanonical waypoint key.');
        }
        const id = Number(key);
        if (!Number.isSafeInteger(id)) throw new Error('Invalid waypoint key.');
        if (id < 8) {
            positions.set(id,nonnegative(value,'waypoint cell'));
        }
    }
    const ids = [...positions.keys()].sort((a,b) => a-b);
    const used = new Set<number>(), usedCells = new Set<number>();
    let stackedCells = false;
    for (const key of houses.keys()) {
        if (key.startsWith('[spawnlocations].')) {
            const slot = /^\[spawnlocations\]\.multi([1-8])$/.exec(key);
            if (!slot || Number(slot[1]) > seats.length) throw new Error('Unexpected SpawnLocations house.');
        }
    }
    const result: FixedSpawnHouse[] = seats.map((seat,i) => {
        const multi = i+1;
        const waypoint = nonnegative(houses.get('[spawnlocations].multi'+multi),'fixed start for Multi'+multi,7);
        const cell = positions.get(waypoint);
        if (cell === undefined || !cell) throw new Error('Assigned waypoint is absent or invalid.');
        if (used.has(waypoint)) throw new Error('Multiple houses claim one waypoint; final launcher remap required.');
        used.add(waypoint);
        if (usedCells.has(cell)) stackedCells = true;
        usedCells.add(cell);
        return {...seat,waypoint,lobbySlot:ids.indexOf(waypoint),x:cell%1000,y:Math.floor(cell/1000)};
    });
    return {houses:result,stackedCells};
}
