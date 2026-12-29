import type {IniFile} from "@/data/IniFile";

/** Pinned Phobos Parser<bool> accepts the first character Y/T/1 or N/F/0.
 * Other values leave Nullable<bool> unset; this is not a generic engine-wide
 * Boolean parsing change. */
function authoredRedeploy(ini:IniFile):boolean|undefined {
    const first=ini.getSection("Basic")?.getString("MCVRedeploys").trim().charAt(0).toUpperCase();
    if(first==="Y"||first==="T"||first==="1")return true;
    if(first==="N"||first==="F"||first==="0")return false;
    return undefined;
}

/** Stable ScenarioExt's campaign-only override, evaluated before the map
 * layer is merged into the rules so malformed map input cannot erase fallback. */
export function resolvePhobosCampaignRedeploy(map:IniFile,rules:IniFile):boolean {
    return authoredRedeploy(map)??authoredRedeploy(rules)??false;
}
