export const NotifyDamage = {
    onDamage: Symbol()
};
export interface NotifyDamage {
    [key: symbol]: (...args: any[]) => void;
}
/** Optional per-hit policy; damage and all other notification consumers stay intact. */
export interface DamageNotificationPolicy {
    readonly skipDecloak?: boolean;
}
