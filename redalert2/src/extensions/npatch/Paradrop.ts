import { ObjectType } from "@/engine/type/ObjectType";
import type { NpatchEdition } from "./Edition";

/** Ordinary paradrops traditionally resolve the infantry registry. Only the
 * exact Extended-169 profile may additionally name a registered vehicle. */
export function paradropPassengerType(rules: {npatchEdition?: NpatchEdition;hasObject(name: string,type: ObjectType): boolean}, name: string): ObjectType | undefined {
    if (rules.hasObject(name,ObjectType.Infantry)) return ObjectType.Infantry;
    if (rules.npatchEdition === "extended-169" && rules.hasObject(name,ObjectType.Vehicle)) return ObjectType.Vehicle;
    return undefined;
}
