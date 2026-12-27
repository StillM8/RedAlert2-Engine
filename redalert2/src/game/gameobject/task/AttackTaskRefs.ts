import { retiredBuildingRecord, resolveRetiredBuilding, matchesPostShot } from "./PostShotCheckpoint";
import { TargetBridgeMode } from "@/game/Target";
import type {TaskStateContext} from "./TaskStateRegistry";

const invalid=(label:string):never=>{throw new Error("Invalid attack checkpoint: "+label);};
export const requireInt=(value:any,label:string):number=>Number.isSafeInteger(value)&&value>=0?value:invalid(label);
export const requireBool=(value:any,label:string):boolean=>typeof value==="boolean"?value:invalid(label);
export function cellRef(tile:any) {return tile ? [tile.rx,tile.ry] : null;}
export function readCell(ref:any,ctx:TaskStateContext,label:string) {
    if(!Array.isArray(ref)||ref.length!==2) return invalid(label);
    const x=requireInt(ref[0],label),y=requireInt(ref[1],label);
    const tile=ctx.resolveTile?.(x,y) ?? ctx.game?.map?.tiles?.getByMapCoords?.(x,y);
    if(!tile || tile.rx!==x || tile.ry!==y) return invalid(label+" unresolved cell");
    return tile;
}
export function readObject(id:any,ctx:TaskStateContext,label:string) {
    if(id===null) return undefined;
    const object=ctx.resolveObjectById?.(requireInt(id,label));
    if(!object || object.id!==id) return invalid(label+" unresolved object");
    return object;
}
export function positionRef(position:any) {
    return position?{cell:cellRef(position.tile),bridge:position.onBridge?.id??null}:null;
}
export function readPosition(ref:any,ctx:TaskStateContext,label:string) {
    if(ref===null) return undefined;
    return {tile:readCell(ref?.cell,ctx,label),onBridge:readObject(ref?.bridge,ctx,label+".bridge")};
}
/** Target.tile is the captured target cell, not necessarily a moving object's
 * current tile. Explicit ground versus bridge and pending retargets must survive. */
export function targetRef(target:any,postShot=false) {
    const retired=postShot?retiredBuildingRecord(target?.obj):undefined;
    return target?{object:target.obj?.id??null,cell:cellRef(target.tile),mode:target.getBridgeMode?.()??TargetBridgeMode.Auto,...(retired?{retired}:{})}:null;
}
export function readTarget(ref:any,ctx:TaskStateContext,label:string,allowRetired=false) {
    if(ref===null) return undefined;
    if(![TargetBridgeMode.Auto,TargetBridgeMode.Ground,TargetBridgeMode.Bridge].includes(ref?.mode)) return invalid(label+".mode");
    const tile=readCell(ref.cell,ctx,label), obj=ref.retired===undefined?readObject(ref.object,ctx,label):allowRetired && matchesPostShot(ref,ctx)?resolveRetiredBuilding(ref.object,ref.retired,ctx):invalid(label+" unexpected retired ref");
    const target=ctx.game?.createTarget?.(obj,tile,ref.mode);
    if(!target || (target.obj?.id??null)!==ref.object) return invalid(label+" unresolved target");
    target.tile=tile;
    return target;
}
export function weaponRef(weapon:any) {
    const actor=weapon?.gameObject, armed=actor?.armedTrait;
    const slot=armed?[armed.primaryWeapon,armed.secondaryWeapon,armed.deathWeapon].indexOf(weapon):-1;
    if(slot<0 || !Number.isSafeInteger(actor.id) || !weapon.rules?.name) return null;
    return {owner:actor.id,slot,name:weapon.rules.name,type:weapon.type};
}
export function readWeapon(ref:any,ctx:TaskStateContext) {
    if(!ref || ref.retired!==undefined || ![0,1,2].includes(ref.slot) || typeof ref.name!=="string" || !ref.name.length) return invalid("equipped weapon slot");
    const actor=readObject(ref.owner,ctx,"weapon.owner"),armed=actor?.armedTrait;
    // Passenger proxies and detached weapon instances require their own binding contract.
    if(!actor || actor!==ctx.gameObject || !armed) return invalid("weapon owner");
    const weapon=[armed.primaryWeapon,armed.secondaryWeapon,armed.deathWeapon][ref.slot];
    if(!weapon || weapon.gameObject!==actor || weapon.rules?.name!==ref.name || weapon.type!==ref.type) return invalid("equipped weapon identity");
    return weapon;
}
export function readAttackOptions(options:any) {
    if(!options || typeof options!=="object" || Array.isArray(options)) return invalid("options");
    const result:Record<string,any>={};
    for(const field of ["force","passive","holdGround","disallowTurning"]){
        if(options[field]!==undefined) result[field]=requireBool(options[field],field);
    }
    if(options.leashTiles!==undefined) {
        if(!Number.isFinite(options.leashTiles)||options.leashTiles<0) return invalid("leash");
        result.leashTiles=options.leashTiles;
    }
    return result;
}
