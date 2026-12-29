export type EliteNavalLaunchCase={name:string,rank:0|1|2,earned?:1|2,stock?:boolean,noSpawner?:boolean,omittedElite?:boolean,transition?:boolean,reloadLaunch?:boolean};
export const eliteNavalLaunchCases:EliteNavalLaunchCase[]=[
    {name:"authored-rookie",rank:0},
    {name:"authored-veteran",rank:1},
    {name:"authored-elite",rank:2},
    {name:"earned-veteran",rank:0,earned:1},
    {name:"earned-elite",rank:0,earned:2,reloadLaunch:true},
    {name:"stock-authored-elite",rank:2,stock:true},
    {name:"stock-earned-elite",rank:0,earned:2,stock:true},
    {name:"elite-no-spawner",rank:2,noSpawner:true},
    {name:"elite-secondary-omitted",rank:2,omittedElite:true},
    {name:"promotion-between-real-launches",rank:1,earned:1,transition:true},
];
