import type { NpatchEdition } from "./Edition";

export interface ShakeAxes {xlo:number;xhi:number;ylo:number;yhi:number;}
export interface NpatchWarheadShake {launch?:ShakeAxes;impact?:ShakeAxes;localImpact:boolean;}
interface Section {getNumber(key:string,fallback?:number):number;getBool(key:string,fallback?:boolean):boolean;}
function axes(section:Section,prefix:string):ShakeAxes|undefined {
    const axis=(key:string)=>{const n=section.getNumber(prefix+key,0);return Number.isFinite(n)?Math.trunc(n):0;};
    const values={xlo:axis("Xlo"),xhi:axis("Xhi"),ylo:axis("Ylo"),yhi:axis("Yhi")};
    if(values.xlo>values.xhi)values.xlo=values.xhi=0;
    if(values.ylo>values.yhi)values.ylo=values.yhi=0;
    return Object.values(values).some(v=>v!==0)?values:undefined;
}
export function readNpatchWarheadShake(section:Section,edition:NpatchEdition):NpatchWarheadShake|undefined {
    if(edition!=="extended-169")return undefined;
    const launch=axes(section,"WeaponShake"),impact=axes(section,"Shake");
    return launch||impact?{launch,impact,localImpact:section.getBool("IsLocalShake",false)}:undefined;
}
/** Original #169 manual §2.10. Strictly above a positive threshold. */
export function destructionShakeAmplitude(strength:number,threshold:number):number {
    return Number.isFinite(strength)&&Number.isFinite(threshold)&&threshold>0&&strength>threshold
        ?Math.max(0,3*Math.log2(strength)-2*Math.log2(threshold)):0;
}
