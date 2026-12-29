import type {NpatchEdition} from "./Edition";

/** Extended #169 §3.46: a dying infantry silhouette isn't a selectable
 * unit. A low-health but living infantry still is; other object classes
 * do not inherit this edition-specific selection rule. */
export function isNpatchDyingInfantry(edition:NpatchEdition|undefined, unit:{
    isInfantry?():boolean; isCrashing?:boolean; isDestroyed?:boolean; isDisposed?:boolean;
}|undefined):boolean {
    return edition==="extended-169" && unit?.isInfantry?.()===true &&
        (unit.isCrashing===true || unit.isDestroyed===true || unit.isDisposed===true);
}
