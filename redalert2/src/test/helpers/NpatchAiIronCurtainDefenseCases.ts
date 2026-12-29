export type DefenseCase={name:string,stock?:boolean,protect?:boolean,alternate?:boolean,retaliateOnly?:boolean,retreat?:boolean,lastingAlternate?:boolean};
export const defenseCases:DefenseCase[]=[
    {name:"protected",protect:true},
    {name:"ordinary"},
    {name:"alternate-protected",protect:true,alternate:true},
    {name:"alternate-ordinary",alternate:true},
    {name:"retaliation-protected",protect:true,retaliateOnly:true},
    {name:"retaliation-ordinary",retaliateOnly:true},
    {name:"stock-protected",stock:true,protect:true},
    {name:"reacquire-protected",protect:true,alternate:true,retreat:true},
    {name:"reacquire-ordinary",alternate:true,retreat:true},
    {name:"reacquire-stock",stock:true,protect:true,alternate:true,retreat:true},
    {name:"alternate-stays-live",protect:true,alternate:true,retreat:true,lastingAlternate:true},
];
