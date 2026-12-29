import {Coords} from "@/game/Coords";
export type BeamStyle="laser"|"radbeam"|"bolt";
export type BeamSlot="primary"|"secondary"|"elite-secondary";
export type BeamCase={name:string,style:BeamStyle,slot:BeamSlot,stock?:boolean,pixels?:boolean};
export const beamCases:BeamCase[]=[
    ...(["laser","radbeam","bolt"] as const).flatMap(style=>[
        {name:style+"-primary",style,slot:"primary" as const},
        {name:style+"-secondary",style,slot:"secondary" as const},
        {name:style+"-elite-secondary",style,slot:"elite-secondary" as const},
        {name:style+"-stock-secondary",style,slot:"secondary" as const,stock:true},
    ]),
    {name:"laser-primary-pixels",style:"laser",slot:"primary",pixels:true},
    {name:"laser-secondary-pixels",style:"laser",slot:"secondary",pixels:true},
    {name:"laser-stock-secondary-pixels",style:"laser",slot:"secondary",pixels:true,stock:true},
];
export const beamFlh:Record<BeamSlot,[number,number,number]>={
    primary:[60,45,26],
    secondary:[-20,35,126],
    "elite-secondary":[90,-50,230],
};
export const beamPixelOffsets={primary:[8,-5],secondary:[-5,-9]};

export function visualOrigin(origin:number[],c:BeamCase){
    if(!c.pixels)return origin.slice();
    // Independent selection of the authored art slot, using the existing
    // world-screen conversion. We do not assert native scaling equivalence.
    const [x,y]=beamPixelOffsets[c.slot==="primary"?"primary":"secondary"],d=Coords.screenDistanceToWorld(x,0);
    return [origin[0]+4*d.x,origin[1]+4*Coords.tileHeightToWorld(-y/(Coords.ISO_TILE_SIZE/2)),origin[2]+4*d.y];
}
