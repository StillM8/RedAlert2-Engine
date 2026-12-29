export type OrganicProtectionEffect = "kill" | "invulnerable" | "ignore";

/** Optional enum. TechnoType absence inherits the appropriate global default. */
export function readOrganicProtectionEffect(raw?:string): OrganicProtectionEffect|undefined {
    const value=raw?.trim().toLowerCase()??"";
    return value==="kill"||value==="invulnerable"||value==="ignore"?value:undefined;
}
