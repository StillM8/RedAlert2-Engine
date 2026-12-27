import type {ImpactCreditDisplay} from "@/extensions/phobos/ImpactCreditDisplay";
import {EventType} from "./EventType";

/** Presentation-only, copied at impact. No renderer state feeds back into simulation. */
export class PhobosImpactCreditDisplayEvent {
    readonly type=EventType.PhobosImpactCreditDisplay;
    constructor(readonly house:object,readonly amount:number,readonly display:ImpactCreditDisplay,
        readonly cellX:number,readonly cellY:number,readonly elevation:number,
        readonly point:{x:number;y:number;z:number},readonly frame:number){}
}
