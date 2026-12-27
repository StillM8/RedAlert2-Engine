import { resolvePhobosEdition } from "./MissionVariables";

/** Package metadata spelling of the native -Inheritance launch switch.
 * Naming a family or merely writing $Inherits in a file is not opt-in. */
export function resolvePhobosInheritance(extensions:readonly string[]):boolean {
    return resolvePhobosEdition(extensions)!=="none" && extensions.includes("phobos-inheritance");
}

/** Independent of the inheritance switch. This disables Ares #include for
 * this document traversal, rather than executing both dialects. */
export function resolvePhobosInclude(extensions: readonly string[]): boolean {
    return resolvePhobosEdition(extensions)!=="none" && extensions.includes("phobos-include");
}
