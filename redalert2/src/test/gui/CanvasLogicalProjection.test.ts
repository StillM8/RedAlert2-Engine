import { describe, expect, test } from "bun:test";
import { canvasLogicalToClient } from "@/gui/CanvasMetrics";
describe("debug logical canvas screen projection",()=>{
    test("uses CSS dimensions rather than the greater backing-store dimensions",()=>{
        const canvas={clientWidth:1280,clientHeight:720,width:2560,height:1440,
            getBoundingClientRect:()=>({left:16,top:24,width:1248,height:702} as DOMRect)};
        const result=canvasLogicalToClient(canvas,1227,252);
        expect(result.x).toBeCloseTo(16+1227*.975);
        expect(result.y).toBeCloseTo(24+252*.975);
    });
    test("updates on resize and preserves unscaled points",()=>{
        let rect={left:0,top:0,width:1280,height:720} as DOMRect;
        const canvas={clientWidth:1280,clientHeight:720,width:1280,height:720,getBoundingClientRect:()=>rect};
        expect(canvasLogicalToClient(canvas,1164,252)).toEqual({x:1164,y:252});
        rect={left:8,top:12,width:640,height:360} as DOMRect;
        expect(canvasLogicalToClient(canvas,1164,252)).toEqual({x:590,y:138});
    });
    test("retains pre-attach/fallback semantics",()=>{
        expect(canvasLogicalToClient(undefined,4,5)).toEqual({x:4,y:5});
        const canvas={clientWidth:0,clientHeight:0,width:1280,height:720,getBoundingClientRect:()=>({left:3,top:2,width:0,height:0} as DOMRect)};
        expect(canvasLogicalToClient(canvas,10,20)).toEqual({x:13,y:22});
    });
});
