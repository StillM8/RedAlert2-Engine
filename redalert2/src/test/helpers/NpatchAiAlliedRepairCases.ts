export type AiAlliedRepairCase={name:string,stock?:boolean,healthy?:boolean,hostile?:boolean,missing?:boolean,
    passiveOff?:boolean,idle?:boolean,near?:boolean,selfOwned?:boolean,lowThreat?:boolean};
export const aiAlliedRepairCases:AiAlliedRepairCase[]=[
    {name:"allied-approach"},
    {name:"allied-near-idle",near:true,idle:true},
    {name:"healthy-ally",healthy:true},
    {name:"healthy-near-idle",healthy:true,near:true,idle:true},
    {name:"wounded-hostile",hostile:true},
    {name:"wounded-hostile-near-idle",hostile:true,near:true,idle:true},
    {name:"missing-repair",missing:true},
    {name:"explicit-passive-off",passiveOff:true},
    {name:"idle-out-of-range",idle:true},
    {name:"self-owned",selfOwned:true},
    {name:"stock-allied-approach",stock:true},
    {name:"stock-wounded-hostile",stock:true,hostile:true},
    {name:"low-threat-ally-residual",lowThreat:true},
];
