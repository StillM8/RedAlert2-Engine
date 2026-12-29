import { AttackState } from "../trait/AttackTrait";
import { ObjectType } from "@/engine/type/ObjectType";
import { Vector2 } from "@/game/math/Vector2";
import { Weapon } from "@/game/Weapon";
import { WeaponType } from "@/game/WeaponType";
import { FlhCoords } from "@/game/art/FlhCoords";
import type { TaskStateContext } from "./TaskStateRegistry";

/** A destroyed building can remain referenced until an ordinary attack's
 * next tick. It is not a live object, a ground order, or part of the roster. */
export function retiredBuildingRecord(obj:any) {
    if(!obj?.isBuilding?.() || obj.isSpawned || !obj.isDestroyed || !obj.isDisposed ||
        obj.replacedBy || obj.healthTrait?.getHitPoints?.()!==0 || !obj.tile || !obj.centerTile || !Number.isSafeInteger(obj.owner?.playerListIndex))return undefined;
    return {version:1,name:obj.name,house:obj.owner.playerListIndex,cell:[obj.tile.rx,obj.tile.ry],
        center:[obj.centerTile.rx,obj.centerTile.ry],offset:obj.position.getTileOffset().toArray(),elevation:obj.tileElevation,health:obj.healthTrait.captureState()};
}
/** Only the terminal ordinary order may introduce an explicitly absent object.
 * Both independently captured owners of the reference must name the same
 * victim. Do not consult potentially displaced live task or animation state. */
export function matchesPostShot(ref:any,ctx:TaskStateContext):boolean {
    const state=ctx.checkpointAttack, orders=ctx.checkpointOrders;
    if(!ctx.gameObject?.isInfantry?.() || !ref?.retired || state?.attackState!==AttackState.JustFired || state.opportunity!==null ||
       state.currentTargetId!==ref.object || !Array.isArray(orders?.tasks)) return false;
    const key=(t:any)=>t && JSON.stringify([t.object,t.cell,t.mode,t.retired?.version,t.retired?.name,
        t.retired?.house,t.retired?.cell,t.retired?.center,t.retired?.offset,t.retired?.elevation,t.retired?.health?.hitPoints,t.retired?.health?.projectedHitPoints]);
    const identity=key(ref), t=orders.tasks[0];
    return key(state.preciseTarget)===identity && t?.type==="attack" && t.weapon?.owner===ctx.gameObject.id && [0,1].includes(t.weapon.slot) && key(t.target)===identity &&
        Array.isArray(t.children) && !t.children.length && t.pending===null && t.lines?.attack===true &&
        t.lines.target===ref.object && Array.isArray(t.lines.path) && !t.lines.path.length;
}
export function resolveRetiredBuilding(id:any,r:any,ctx:TaskStateContext) {
    const bad=():never=>{throw Error("Invalid post-shot retired building");};
    if(!Number.isSafeInteger(id)||id<0||!Number.isSafeInteger(ctx.checkpointNextObjectId)||id>=ctx.checkpointNextObjectId||!ctx.retiredShotTargets ||
        ctx.resolveObjectById?.(id)||r?.version!==1||typeof r.name!=="string"||!r.name||
        r.health?.version!==1||r.health.hitPoints!==0||!Number.isSafeInteger(r.health.projectedHitPoints)||
        !Number.isSafeInteger(r.house)||r.house<0||!Number.isFinite(r.elevation)||
        ![r.cell,r.center,r.offset].every(a=>Array.isArray(a)&&a.length===2&&a.every(Number.isFinite)))return bad();
    const sig=JSON.stringify([r.version,r.name,r.house,r.cell,r.center,r.offset,r.elevation,r.health.hitPoints,r.health.projectedHitPoints]), existing=ctx.retiredShotTargets.get(id);
    if(existing) return existing.sig===sig?existing.obj:bad();
    const house=ctx.resolvePlayerByIndex?.(r.house), mapCell=(c:number[])=>c.every(Number.isSafeInteger)?ctx.resolveTile?.(c[0],c[1]):undefined;
    const cell=mapCell(r.cell),center=mapCell(r.center),game=ctx.game;
    if(!cell||!center||!house||house.playerListIndex!==r.house||!game.rules.hasObject(r.name,ObjectType.Building))return bad();
    const obj=game.objectFactory.createRetiredBuilding(r.name,game.rules,game.art,id);
    obj.owner=house;obj.position.tile=cell;obj.position.setTileOffset(new Vector2(...r.offset));obj.position.tileElevation=r.elevation;
    obj.healthTrait.restoreState(r.health);obj.centerTile=center;obj.isDestroyed=true;obj.isDisposed=true;
    ctx.retiredShotTargets.set(id,{obj,sig});return obj;
}

/** Retain an old ordinary primary/secondary instance that was actually bound
 * to this slot at order time before a promotion rebuilt the equipped set. */
export function retiredWeaponRecord(weapon:any,original:any) {
    const actor=weapon?.gameObject,slot=original?.slot;
    if(!original||weapon?.constructor!==Weapon||![WeaponType.Primary,WeaponType.Secondary].includes(slot)||
        !(actor?.veteranTrait?.captureState?.().level>0)||actor.id!==original.owner||slot!==weapon.type||original.name!==weapon.name||actor.rules.weaponCount)return undefined;
    const names=slot===0?[actor.rules.primary,actor.rules.elitePrimary]:[actor.rules.secondary,actor.rules.eliteSecondary];
    if(!names.includes(weapon.name))return undefined;
    return {...original,retired:{version:1,flh:[weapon.flh.forward,weapon.flh.lateral,weapon.flh.vertical],state:weapon.captureState()}};
}
export function readRetiredWeapon(ref:any,ctx:TaskStateContext) {
    const actor=ctx.gameObject,r=ref?.retired;
    if(!actor||!(actor.veteranTrait?.captureState?.().level>0)||ref.owner!==actor.id||![0,1].includes(ref.slot)||ref.type!==ref.slot||r?.version!==1||actor.rules.weaponCount||
        !(ref.slot===0?[actor.rules.primary,actor.rules.elitePrimary]:[actor.rules.secondary,actor.rules.eliteSecondary]).includes(ref.name)||
        !Array.isArray(r.flh)||r.flh.length!==3||!r.flh.every(Number.isFinite))throw Error("Invalid retired post-shot weapon");
    const weapon=Weapon.factory(ref.name,ref.type,actor,ctx.game.rules,new FlhCoords(r.flh));
    weapon.restoreState(r.state);return weapon;
}
