export type AiTractionRangeCase={name:string,stock?:boolean,ordinary?:boolean,nonmag?:boolean,passiveOff?:boolean,
    outOnly?:boolean,refresh?:boolean,guard?:boolean};
export const aiTractionRangeCases:AiTractionRangeCase[]=[
    {name:"enter-release-exit"},
    {name:"stock-enter-release-exit",stock:true},
    {name:"outside-idle",outOnly:true},
    {name:"inside-disabled-passive",passiveOff:true},
    {name:"ordinary-impact",ordinary:true},
    {name:"nonmag-logical-hold",nonmag:true},
    {name:"continuous-refresh",refresh:true},
    {name:"stock-continuous-refresh",refresh:true,stock:true},
    {name:"guard-area-approach",guard:true},
];
