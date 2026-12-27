export const tractionCases=["normal","stock","nonmag","ordinary","cloak","cloak-target","hidden-source","hidden-target","observer","source-death","target-death"] as const;
export type TractionCase=typeof tractionCases[number];
