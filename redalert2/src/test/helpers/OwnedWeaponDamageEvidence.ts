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
