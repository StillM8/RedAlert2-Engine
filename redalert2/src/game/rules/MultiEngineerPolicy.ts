import type { IniSection } from "@/data/IniSection";

/** `legacy` retains this engine's pre-existing optional rule for vanilla games. */
export type MultiEngineerPolicy = "legacy" | "ares-authored" | "ares-skirmish-choice";
export type EngineerSession = "skirmish" | "campaign" | "network";

/** A native DLL name or an inherited General key is not a content declaration. */
export function readMultiEngineerPolicy(yr: boolean, extensionRuntime: string | undefined,
    uiSettings?: Pick<IniSection, "has" | "getBool">): MultiEngineerPolicy {
    if (!yr || (extensionRuntime !== "ares" && !uiSettings?.has("AllowMultiEngineer"))) return "legacy";
    return uiSettings?.getBool("AllowMultiEngineer", false) ? "ares-skirmish-choice" : "ares-authored";
}

export function canChooseMultiEngineer(policy: MultiEngineerPolicy, session: EngineerSession): boolean {
    return policy === "legacy" || (session === "skirmish" && policy === "ares-skirmish-choice");
}

/** Ares 3.0 docs/restored/multiengineercheckbox.html plus upstream Ares
 * 4f1d929920aca31924c6cd4d3dfa849daa65252a, src/Ext/Infantry/Body.cpp:39–71. */
export function resolveMultiEngineerMode(policy: MultiEngineerPolicy, session: EngineerSession, requested: boolean): boolean {
    if (canChooseMultiEngineer(policy, session)) return requested;
    return session !== "campaign";
}

type GeneralReader = Pick<IniSection, "getFixed" | "getNumber" | "getBool">;
export function readEngineerCaptureRules(general: GeneralReader, policy: MultiEngineerPolicy) {
    // Fixed-point truncation changes authored 60% to below .6: an exactly 60/100 HP
    // building then takes damage instead of being captured at the documented threshold.
    // Do not change the legacy game's established rounding or fallback values.
    const read = (key: string, legacyDefault: number, aresDefault: number) => {
        if (policy === "legacy") return general.getFixed(key, legacyDefault);
        const value = general.getNumber(key, aresDefault);
        return Number.isFinite(value) ? value : aresDefault;
    };
    return {
        engineerCaptureLevel: read("EngineerCaptureLevel", 0.25, 1),
        engineerDamage: read("EngineerDamage", 0.437, 0),
        engineerAlwaysCaptureTech: general.getBool("EngineerAlwaysCaptureTech", true),
    };
}
