/**
 * Read-only qualification helper for an actual ordinary projectile hit. Keep
 * the WeaponInfo source object and the emitted weapon identity together: an
 * unrelated hit, or a different weapon with the same name, cannot satisfy
 * the expected actor/target/weapon triple.
 */
export interface OwnedWeaponDamageEvidence {
    weapon: string;
    warhead: string | null;
    appliedDamage: number;
    hpBefore: number;
    hpAfter: number;
    hpLost: number;
    maxHp: number;
}

export function readOwnedWeaponDamageEvidence(
    event: any, actor: any, target: any, selectedWeapon: any, expectedWeaponName: string,
): OwnedWeaponDamageEvidence | undefined {
    if (!actor || !target || !selectedWeapon || !expectedWeaponName ||
        selectedWeapon.rules?.name !== expectedWeaponName || event?.target !== target ||
        event?.attacker?.obj !== actor || event?.attacker?.player !== actor.owner ||
        event?.attacker?.weapon !== selectedWeapon) return undefined;
    const amount=event.damageHitPoints;
    const max=target.healthTrait?.getMaxHitPoints?.(), actualAfter=target.healthTrait?.getHitPoints?.();
    if(!Number.isSafeInteger(amount)||amount<=0||!Number.isSafeInteger(max)||max<=0||
        !Number.isSafeInteger(actualAfter)||actualAfter<0||actualAfter>max||
        !Number.isFinite(event.prevHealth)||!Number.isFinite(event.currentHealth)||
        event.prevHealth<=event.currentHealth||event.prevHealth>100||event.currentHealth<0) return undefined;
    // HealthTrait reports percentages, not hit points. Allow only tiny
    // floating rounding noise when recovering the exact integer HP.
    const priorFloat=event.prevHealth*max/100, afterFloat=event.currentHealth*max/100;
    const prior=Math.round(priorFloat), after=Math.round(afterFloat);
    if(Math.abs(priorFloat-prior)>1e-6||Math.abs(afterFloat-after)>1e-6||
        after!==actualAfter||prior<=after||prior>max||Math.min(amount,prior)!==prior-after) return undefined;
    return {weapon:expectedWeaponName,warhead:selectedWeapon.warhead?.rules?.name??null,
        appliedDamage:amount,hpBefore:prior,hpAfter:after,hpLost:prior-after,maxHp:max};
}

interface OwnedTargetOrderBinding {
    playerId: number;
    minimumTick: number;
    actorId: number;
    targetId: number;
    selectionAction: number;
    orderAction: number;
    order: number;
}

/** Check the project's actual recorded SelectUnits + unqueued target-order
 * pair. These are the engine's own current serialized action layouts, not
 * native/retail events. Never accept a different human/AI target command. */
export function findOwnedTargetOrderTick(records: readonly any[], binding: OwnedTargetOrderBinding): number | undefined {
    let selectedAt: number | undefined;
    for (const record of records) {
        if (record.playerId!==binding.playerId || !Number.isSafeInteger(record.tick) || record.tick<binding.minimumTick) continue;
        const data=record.data;
        if (!(data instanceof Uint8Array)) continue;
        const bytes=new DataView(data.buffer,data.byteOffset,data.byteLength);
        if(record.actionType===binding.selectionAction){
            selectedAt=data.byteLength===4&&bytes.getUint32(0,true)===binding.actorId?record.tick:undefined;
        }else if(record.actionType===binding.orderAction&&selectedAt===record.tick&&
            (data.byteLength===11||data.byteLength===12)&&data[0]===binding.order&&
            ((data[1]===4&&data.byteLength===11)||(data[1]===5&&data.byteLength===12))&&
            data[6]===0&&bytes.getUint32(7,true)===binding.targetId){
            return record.tick;
        }
    }
}
