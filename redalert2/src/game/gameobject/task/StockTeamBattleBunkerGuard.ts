/** Only the exact autonomous campaign entry task carries this live guard.
 * Ordinary player, AI and checkpoint-restored garrison tasks are unbound. */
const guards=new WeakMap<object,(actor:unknown)=>boolean>();
export function bindStockTeamBattleBunkerGuard(task:object,guard:(actor:unknown)=>boolean):boolean {
    if(guards.has(task))return false;
    guards.set(task,guard);
    return true;
}
export function stockTeamBattleBunkerTaskAllowed(task:object,actor:unknown):boolean {
    return guards.get(task)?.(actor)??true;
}
