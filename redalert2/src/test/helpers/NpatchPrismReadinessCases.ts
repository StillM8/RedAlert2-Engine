export const prismReadinessCases=["paid-lifecycle","stock-lifecycle","place-attack","sale-first","attack-first","assigned-sale","ready","foreign","out-of-range","none"] as const;
export type PrismReadinessCase=typeof prismReadinessCases[number];
