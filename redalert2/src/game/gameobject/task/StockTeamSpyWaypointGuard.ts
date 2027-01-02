/** Exact autonomous task provenance. Ordinary manually issued infiltration
 * tasks have no entry in this leaf map and keep their original behavior. */
const guards=new WeakMap<object,(actor:unknown)=>boolean>();
export function bindStockTeamSpyWaypointGuard(task:object,guard:(actor:unknown)=>boolean):boolean {
    if(guards.has(task))return false;
    guards.set(task,guard);
    return true;
}
export function stockTeamSpyWaypointTaskAllowed(task:object,actor:unknown):boolean {
    return guards.get(task)?.(actor)??true;
}
