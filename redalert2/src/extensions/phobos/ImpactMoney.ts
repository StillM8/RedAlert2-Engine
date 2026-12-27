// Phobos 0.4.0.2, WarheadType.TransactMoney. The fire check is not a
// reservation; more than one affordable shot can be in flight at once.
export function readImpactMoney(value:string):number {
    const token=value.trim();
    if(!/^[+-]?\d+$/.test(token)) return 0;
    const n=Number(token);
    return n >= -2147483648 && n <= 2147483647 ? n : 0;
}
export function mayFireForCredits(amount:number|undefined, house:{credits:number}|undefined):boolean {
    if (amount === undefined || amount >= 0) return true;
    return house !== undefined && house.credits >= -amount;
}
export function settleImpactMoney(amount:number|undefined, house:{credits:number}|undefined):void {
    if(!amount || !house) return;
    // The engine's wallet cannot carry debt. Funding can have changed since
    // firing (other shots also settle only on impact).
    house.credits=Math.max(0,house.credits+amount);
}
