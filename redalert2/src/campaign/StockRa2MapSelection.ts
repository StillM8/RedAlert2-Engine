import type { IniFile, IniSection } from "@/data/IniFile";
import type { MapFile } from "@/data/MapFile";
import { MapDigest } from "@/engine/MapDigest";
import { ResourceLayer } from "@/data/vfs/ResourceLayer";
import type { VirtualFileSystem } from "@/data/vfs/VirtualFileSystem";
import { getCampaignSession } from "@/game/gameopts/GameOpts";
import { isOfflineSoloCampaignReplayOpts } from "@/game/gameopts/CampaignReplayOpts";

export const STOCK_RA2_MAP_SELECTION_MARKER = "stock-ra2-mounted-map-selection-v1";
export const STOCK_RA2_MAP_SELECTION_FILE = "mapsel.ini";

function folded(value: string): string { return value.toLocaleLowerCase("en-US"); }
function own(section: IniSection | undefined, key: string): string | undefined {
    const entries = [...section?.entries ?? []].filter(([name]) => folded(name) === folded(key));
    return entries.length === 1 && typeof entries[0][1] === "string" ? entries[0][1].trim() : undefined;
}
function scenarioName(value: unknown): value is string {
    return typeof value === "string" && /^[a-z0-9_-]+\.map$/i.test(value);
}
function labelName(value: unknown): value is string {
    return typeof value === "string" && /^[a-z0-9_-]+$/i.test(value);
}
/** Only the actual base-game archive provider, not a loose or map overlay. */
function baseArchive(vfs: VirtualFileSystem, name: string, archives: readonly string[]): boolean {
    const winner = vfs.explain(name).winner;
    return !!winner && winner.source === "game" && winner.layer === ResourceLayer.BaseGame &&
        archives.includes(folded(winner.archive));
}
export function hasStockRa2MapSelectionArchive(vfs: VirtualFileSystem | undefined): boolean {
    return !!vfs && typeof vfs.explain === "function" &&
        baseArchive(vfs, STOCK_RA2_MAP_SELECTION_FILE, ["local.mix"]);
}
/** The real campaign archive loader labels even installed RA2 maps01/02
 * as ModPatch/mod. On the separately proven unmodded RA2 profile, accept
 * only that exact canonical root descriptor, never generic mod/map layers. */
function stockCampaignMapArchive(vfs: VirtualFileSystem, name: string): boolean {
    const winner = vfs.explain(name).winner;
    if (!winner || winner.source !== "mod" || winner.layer !== ResourceLayer.ModPatch ||
        winner.profile !== "ra2" || winner.provenance.length !== 1) return false;
    const archive = folded(winner.archive);
    return ["maps01.mix","maps02.mix"].includes(archive) && folded(winner.provenance[0]) === archive;
}

function numericEntries(section: IniSection | undefined, first: number, last: number): [number, string][] | undefined {
    if (!section) return undefined;
    const rows: [number, string][] = [];
    for (const [key, value] of section.entries) {
        if (!/^\d+$/.test(key)) continue;
        const index = Number(key);
        if (String(index) !== key || index < first || index > last || typeof value !== "string" || !labelName(value.trim())) return undefined;
        rows.push([index, value.trim()]);
    }
    return rows.sort((a,b) => a[0] - b[0]);
}

/** Matched native MapChoice/MapStage: contiguous side roster, actual current
 * scenario and one numbered target stage. Multiple selection UI is deliberately
 * unsupported here; no inferred next roster ordinal or map filename. */
export function resolveStockRa2MapSelectionStage(ini: IniFile, side: string, scenario: string): string | undefined {
    if ((side !== "GDI" && side !== "Nod") || !scenarioName(scenario)) return undefined;
    const roster = numericEntries(ini.getSection(side), 1, 100);
    if (!roster?.length || roster.some(([index], i) => index !== i+1)) return undefined;
    const stages = roster.map(([,label]) => ({label, section: ini.getSection(label),
        scenario: own(ini.getSection(label), "Scenario")}));
    if (stages.some(stage => !scenarioName(stage.scenario)) ||
        new Set(stages.map(stage => folded(stage.label))).size !== stages.length ||
        new Set(stages.map(stage => folded(stage.scenario!))).size !== stages.length) return undefined;
    const current = stages.find(stage => folded(stage.scenario!) === folded(scenario));
    if (!current || !own(current.section, "MapVQ")) return undefined;
    const selections = numericEntries(current.section, 0, 255);
    if (selections?.length !== 1) return undefined;
    const next = stages.find(stage => folded(stage.label) === folded(selections[0][1]));
    return next && next !== current ? next.scenario : undefined;
}

/** The normal caller supplies its already-admitted raw map digest and actual
 * authored human created by GameFactory. Never infer side from map filename. */
export function resolveMountedStockRa2CampaignNext(ini: IniFile, vfs: VirtualFileSystem, map: MapFile,
    opts: unknown, human: any): string | undefined {
    if (!isOfflineSoloCampaignReplayOpts(opts) || !hasStockRa2MapSelectionArchive(vfs)) return undefined;
    const options = opts as { mapName?: unknown; mapDigest?: unknown };
    const session = getCampaignSession(opts);
    const scenario = options.mapName;
    if (!scenarioName(scenario) || typeof options.mapDigest !== "string" || !options.mapDigest ||
        !scenarioName(session?.scenario) || folded(session.scenario) !== folded(scenario) ||
        !stockCampaignMapArchive(vfs, scenario) ||
        MapDigest.compute(vfs.openFile(scenario)) !== options.mapDigest) return undefined;
    const basic = map.getSection("Basic");
    if (own(basic,"SkipMapSelect")?.toLowerCase() !== "no" ||
        own(basic,"EndOfGame")?.toLowerCase() !== "no" ||
        own(basic,"OneTimeOnly")?.toLowerCase() !== "no" || map.endOfGame || map.oneTimeOnly) return undefined;
    const player = own(basic,"Player"), country = player && own(map.getSection(player),"Country");
    if (!player || !country || !human || human.isAi || human.isObserver || human.isNeutral ||
        human.mapHouse !== map.getHouse(player) || human.mapHouse?.name !== player ||
        typeof human.country?.id !== "string" || folded(human.country.id) !== folded(country)) return undefined;
    const sideId = human.country.sideId;
    if (sideId !== "GDI" && sideId !== "Nod") return undefined;
    const next = resolveStockRa2MapSelectionStage(ini, sideId, scenario);
    return next && stockCampaignMapArchive(vfs, next) && vfs.openFile(next).getSize() > 0 ? next : undefined;
}
