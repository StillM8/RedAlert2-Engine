export const laserStyleCases=["green","blue","house","omitted","invalid","stock","outer-only","layered","plain","radbeam","bolt"] as const;
export type LaserStyleCase=typeof laserStyleCases[number];
