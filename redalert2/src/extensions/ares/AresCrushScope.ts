import type {IniSection} from "@/data/IniSection";

// Shared authored exclusion for the direct hit and the layer reset: these
// named fields own separate gameplay or lifecycle paths that are not part of
// a plain walking infantry / tracked vehicle crush. Explicit scalar "no"
// is not special, but an ambiguous boolean is held rather than normalized.
const SPECIAL_BOOLEAN_KEYS = [
    "Deployer", "IsSimpleDeployer", "DeployFire", "Cloakable", "CloakStop",
    "PoweredUnit", "Harvester", "Slaved", "CanDisguise", "Crashable",
    "Explodes", "IsGattling", "Engineer", "Agent",
] as const;
const SPECIAL_PAYLOAD_KEYS = [
    "Convert.Deploy", "Convert.Water", "Convert.Land", "Convert.Script",
    "PoweredBy", "Operator", "DeploysInto", "UndeploysInto",
    "Cloakable.Powered", "Cloakable.Deployed", "Cloakable.Allowed", "Cloakable.Stages",
] as const;

export function hasSpecialOrdinaryCrushTypeRules(section: IniSection | undefined): boolean {
    if (!section) return true;
    if (SPECIAL_BOOLEAN_KEYS.some(key => {
        if (!section.has(key)) return false;
        const raw = section.get(key);
        return typeof raw !== "string" || !/^(no|0|false|off)$/i.test(raw.trim());
    })) return true;
    // These explicit payloads may have their own nullable/list semantics;
    // leave them outside this narrow behavior rather than interpret them.
    if (SPECIAL_PAYLOAD_KEYS.some(key => section.has(key))) return true;
    if ([...section.entries.keys()].some(key => /^AttachEffect\./i.test(key))) return true;
    return ["VeteranAbilities", "EliteAbilities"].some(key => {
        if (!section.has(key)) return false;
        const raw = section.get(key);
        return typeof raw !== "string" ||
            raw.split(",").some(token => /^(cloak|explodes|c4|crusher)$/i.test(token.trim()));
    });
}
