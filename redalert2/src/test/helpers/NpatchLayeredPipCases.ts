import {PipColor} from "@/game/type/PipColor";
export type PipLayerCase={
    name:string,base?:[string,string],mod?:[string?,string?],late?:[string?,string?],map?:[string?,string?],
    effective:[string|null,string|null],color:PipColor,frame:number,stock?:boolean,
    phobosHealthProbe?:{flag?:boolean,selected:boolean}
};
export const pipLayerCases:PipLayerCase[]=[
    {name:"base-retained",base:["Blue","PersonBlue"],effective:["Blue","PersonBlue"],color:PipColor.Blue,frame:5},
    {name:"mod-retained",base:["Red","PersonRed"],mod:["Blue","PersonBlue"],effective:["Blue","PersonBlue"],color:PipColor.Blue,frame:5},
    {name:"late-override",base:["Blue","PersonBlue"],late:["Red","PersonRed"],effective:["Red","PersonRed"],color:PipColor.Red,frame:4},
    {name:"map-override",base:["Blue","PersonBlue"],mod:["Red","PersonRed"],map:["Yellow","PersonPurple"],effective:["Yellow","PersonPurple"],color:PipColor.Yellow,frame:2},
    {name:"independent-keys",base:["Red","PersonRed"],mod:["Blue",undefined],map:[undefined,"PersonWhite"],effective:["Blue","PersonWhite"],color:PipColor.Blue,frame:5},
    {name:"authored-green",base:["Green","PersonGreen"],effective:["Green","PersonGreen"],color:PipColor.Green,frame:3},
    {name:"omitted",effective:[null,null],color:PipColor.Green,frame:3},
    {name:"stock-retained",base:["Blue","PersonBlue"],effective:["Blue","PersonBlue"],color:PipColor.Blue,frame:5,stock:true},
    {name:"stock-map",base:["Blue","PersonBlue"],map:["Yellow","PersonPurple"],effective:["Yellow","PersonPurple"],color:PipColor.Yellow,frame:2,stock:true},
];
