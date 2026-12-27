import type { NpatchEdition } from "./Edition";
import type { IniSection } from "@/data/IniSection";

function soundNames(values?: readonly string[]): readonly string[] | undefined {
    const names = values?.map(value => value.trim()).filter(value => value && !/^(?:none|<none>)$/i.test(value));
    return names?.length ? Object.freeze(names) : undefined;
}

/** NPatch's legacy per-superweapon bolt report, not the global intro or
 * the Ares definition's eligibility. Keep the original parser meaningful. */
export function readNpatchLightningStormSounds(section: Pick<IniSection, "getArray">): readonly string[] | undefined {
    return soundNames(section.getArray("LStormSounds"));
}

/** Only an effective #169 legacy list opts into this restored path. Where
 * both spellings are authored, the explicit canonical Ares list wins. */
export function resolveNpatchLightningStormSounds(
    edition: NpatchEdition | undefined,
    legacy?: readonly string[],
    canonical?: readonly string[],
): readonly string[] | undefined {
    if (edition !== "extended-169" || !legacy?.length) return undefined;
    return soundNames(canonical ?? legacy);
}
