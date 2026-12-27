export type House="Blue"|"Amber"|"Azure";
export type DominatorScoreCase={
    name:string,caster:House,victim:House,stock?:boolean,mixed?:boolean,nonlethal?:boolean,
    mask?:"enemy-only"|"no-enemy",
};
export const dominatorScoreCases:DominatorScoreCase[]=[
    {name:"local-hostile",caster:"Blue",victim:"Amber"},
    {name:"remote-allied-caster-hostile",caster:"Azure",victim:"Amber"},
    {name:"remote-hostile-caster",caster:"Amber",victim:"Blue"},
    {name:"remote-own",caster:"Azure",victim:"Azure"},
    {name:"remote-allied-target",caster:"Azure",victim:"Blue"},
    {name:"remote-mixed",caster:"Azure",victim:"Amber",mixed:true},
    {name:"remote-mixed-enemy-only",caster:"Azure",victim:"Amber",mixed:true,mask:"enemy-only"},
    {name:"remote-enemy-excluded",caster:"Azure",victim:"Amber",mask:"no-enemy"},
    {name:"remote-nonlethal",caster:"Azure",victim:"Amber",nonlethal:true},
    {name:"stock-remote-hostile",caster:"Azure",victim:"Amber",stock:true},
    {name:"stock-remote-mixed",caster:"Azure",victim:"Amber",mixed:true,stock:true},
];
