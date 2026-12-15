import type { IniSection } from "@/data/IniSection";

export interface AresInsigniaSelection {
    fileName: string;
    frame: number;
}

export const ARES_DEFAULT_INSIGNIA_FILE = "pips";
export const ARES_VETERAN_INSIGNIA_FRAME = 14;
export const ARES_ELITE_INSIGNIA_FRAME = 15;

export interface AresInsigniaRules {
    rookie?: string;
    veteran?: string;
    elite?: string;
    rookieFrame: number;
    veteranFrame: number;
    eliteFrame: number;
    showEnemy: boolean;
}

interface IniReader {
    entries?: Map<string, string | string[]>;
    getBool(key: string, defaultValue?: boolean): boolean;
    getNumber(key: string, defaultValue?: number): number;
    getString(key: string, defaultValue?: string): string;
}

function findKey(ini: IniReader, key: string): string | undefined {
    const expected = key.toLocaleLowerCase("en-US");
    return [...(ini.entries?.keys() ?? [])].find((entry) =>
        entry.trim().toLocaleLowerCase("en-US") === expected,
    );
}

function getString(ini: IniReader, key: string): string {
    const actualKey = findKey(ini, key);
    return actualKey === undefined ? "" : ini.getString(actualKey).trim();
}

function getNumber(ini: IniReader, key: string, defaultValue: number): number {
    const actualKey = findKey(ini, key);
    return actualKey === undefined ? defaultValue : ini.getNumber(actualKey, defaultValue);
}

export function parseAresInsigniaRules(
    ini: IniSection | IniReader,
    defaultShowEnemy = true,
): AresInsigniaRules | undefined {
    // Antares reads the insignia family with its `Promotable<T>` template:
    // the base key `Insignia` names the default file for every rank, and the
    // rank key `Insignia.Rookie`/`Veteran`/`Elite` overrides one rank. The
    // frame family behaves the same way with `InsigniaFrame`.
    const baseFile = getString(ini, "Insignia") || undefined;
    const baseFrame = findKey(ini, "InsigniaFrame") === undefined
        ? undefined
        : getNumber(ini, "InsigniaFrame", -1);
    const values = {
        rookie: getString(ini, "Insignia.Rookie") || baseFile,
        veteran: getString(ini, "Insignia.Veteran") || baseFile,
        elite: getString(ini, "Insignia.Elite") || baseFile,
    };
    const hasFrame = ["Rookie", "Veteran", "Elite"].some((rank) =>
        findKey(ini, `InsigniaFrame.${rank}`) !== undefined,
    ) || baseFrame !== undefined;
    if (!values.rookie && !values.veteran && !values.elite && !hasFrame) {
        return undefined;
    }
    const frameFor = (rank: string): number => {
        const authored = getNumber(ini, `InsigniaFrame.${rank}`, -1);
        return authored >= 0 ? authored : (baseFrame ?? -1);
    };

    const showEnemyKey = findKey(ini, "Insignia.ShowEnemy");
    return {
        ...values,
        rookieFrame: frameFor("Rookie"),
        veteranFrame: frameFor("Veteran"),
        eliteFrame: frameFor("Elite"),
        showEnemy: showEnemyKey === undefined
            ? defaultShowEnemy
            : ini.getBool(showEnemyKey, defaultShowEnemy),
    };
}

export function resolveAresInsigniaShowEnemy(
    ini: IniSection | IniReader,
    defaultShowEnemy = true,
): boolean {
    const key = findKey(ini, "Insignia.ShowEnemy");
    return key === undefined ? defaultShowEnemy : ini.getBool(key, defaultShowEnemy);
}

/** Engine veterancy values are 0=rookie, 1=veteran, 2=elite. */
export function selectAresInsignia(
    rules: AresInsigniaRules | undefined,
    veteranLevel: number,
): AresInsigniaSelection | undefined {
    if (!rules) return undefined;

    let fileName: string | undefined;
    let frame: number;
    if (veteranLevel <= 0) {
        fileName = rules.rookie;
        frame = rules.rookieFrame;
    }
    else if (veteranLevel === 1) {
        fileName = rules.veteran;
        frame = rules.veteranFrame;
    }
    else {
        fileName = rules.elite;
        frame = rules.eliteFrame;
    }
    if (fileName) {
        return { fileName, frame: frame < 0 ? 0 : Math.trunc(frame) };
    }
    if (veteranLevel === 1) {
        return { fileName: ARES_DEFAULT_INSIGNIA_FILE, frame: ARES_VETERAN_INSIGNIA_FRAME };
    }
    if (veteranLevel > 1) {
        return { fileName: ARES_DEFAULT_INSIGNIA_FILE, frame: ARES_ELITE_INSIGNIA_FRAME };
    }
    return undefined;
}
