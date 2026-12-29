import {Coords} from "@/game/Coords";

/** v0.4.0.2 reads a positive cell distance into a signed integral lepton count.
 * Native F2I sublepton/negative quirks are not assumed; disabled/malformed
 * authoring cannot manufacture a new positive leash. */
export function readMindControlRangeLimit(value:string):number{
    const token=value.trim();
    if(!/^[+]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i.test(token))return 0;
    const n=Number(token)*Coords.LEPTONS_PER_TILE;
    return Number.isFinite(n) && n>0 && n<=2147483647?Math.trunc(n):0;
}

/** Ordinary continuous ground distance, expressed as an integral lepton
 * distance as required by the upstream DistanceFrom comparison. */
export function exceedsMindControlRange(limit:number,a:{x:number;z:number},b:{x:number;z:number}):boolean{
    return limit>0 && Math.trunc(Math.hypot(a.x-b.x,a.z-b.z))>limit;
}
