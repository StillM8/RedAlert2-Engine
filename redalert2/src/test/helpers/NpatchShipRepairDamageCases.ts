export type ShipRepairDamageCase={name:string,stock?:boolean,mode:"direct"|"area"|"excluded"|"none",noRepair?:boolean,samePulse?:boolean};
export const shipRepairDamageCases:ShipRepairDamageCase[]=[
    {name:"direct",mode:"direct"},
    {name:"area",mode:"area"},
    {name:"excluded-armor",mode:"excluded"},
    {name:"no-extra-hit",mode:"none"},
    {name:"stock-direct",mode:"direct",stock:true},
    {name:"stock-area",mode:"area",stock:true},
    {name:"stock-excluded-armor",mode:"excluded",stock:true},
    {name:"ordinary-nonrepair-dock",mode:"area",noRepair:true},
    {name:"same-pulse-direct",mode:"direct",samePulse:true},
    {name:"same-pulse-area",mode:"area",samePulse:true},
    {name:"stock-same-pulse-area",mode:"area",samePulse:true,stock:true},
];
