import { IniSection } from "@/data/IniSection";

/** Parsed configuration only; no spotlight runtime or detection is implied. */
export interface AresSpotlightRules {
    enabled: boolean;
    startHeight: number;
    distance: number;
    attachedTo: "body" | "turret";
    disableRed: boolean;
    disableGreen: boolean;
    disableBlue: boolean;
    disableColor: boolean;
}

export function parseAresSpotlightRules(ini: IniSection): AresSpotlightRules {
    const attachedTo = ini.getString("Spotlight.AttachedTo", "body").trim().toLowerCase();
    if (attachedTo !== "body" && attachedTo !== "turret") {
        console.warn(`Invalid Spotlight.AttachedTo on ${ini.name}; using body.`);
    }
    return {
        enabled: ini.getBool("HasSpotlight", false),
        startHeight: Math.max(0, ini.getNumber("Spotlight.StartHeight", 430)),
        distance: ini.getNumber("Spotlight.Distance", 1024),
        attachedTo: attachedTo === "turret" ? "turret" : "body",
        disableRed: ini.getBool("Spotlight.DisableRed", false),
        disableGreen: ini.getBool("Spotlight.DisableGreen", false),
        disableBlue: ini.getBool("Spotlight.DisableBlue", false),
        disableColor: ini.getBool("Spotlight.DisableColor", false),
    };
}
