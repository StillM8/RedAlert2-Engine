import type {IniSection} from "@/data/IniSection";

export interface ImpactCreditDisplay {
    readonly atFirer:boolean;
    readonly houses:number;
    readonly dx:number;
    readonly dy:number;
}
const groups=new Map<string,number>([
    ["none",0],["owner",1],["self",1],["ally",2],["allies",2],["team",3],
    ["enemy",4],["enemies",4],["others",6],["all",7],
]);
/** Invalid/missing mask retains the Phobos default instead of accepting a partial list. */
export function readCreditDisplay(rules:IniSection):ImpactCreditDisplay|undefined {
    if(!rules.getBool("TransactMoney.Display"))return undefined;
    const root="TransactMoney.Display.";
    let houses=0;
    for(const token of rules.getString(root+"Houses","all").toLowerCase().split(",")){
        const mask=groups.get(token.trim());
        if(mask===undefined){houses=7;break;}houses|=mask;
    }
    const pair=/^\s*([+-]?\d+)\s*,\s*([+-]?\d+)\s*$/.exec(rules.getString(root+"Offset"));
    const valid=pair && pair.slice(1).every(n=>+n>=-2147483648 && +n<=2147483647);
    return {atFirer:rules.getBool(root+"AtFirer"),houses,dx:valid?+pair[1]:0,dy:valid?+pair[2]:0};
}

export function allowsCreditViewer(mask:number,owner:object,viewer:object,allied:(a:object,b:object)=>boolean):boolean {
    return !!(mask & (owner===viewer?1:allied(owner,viewer)?2:4));
}

export function creditCurrency(key:string|undefined,strings:{has(k:string):boolean;get(k:string):string}):string {
    const label=key?.trim();
    return label && strings.has(label)?strings.get(label):"$";
}
