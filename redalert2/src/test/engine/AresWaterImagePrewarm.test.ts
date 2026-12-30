import {expect,test} from "bun:test";
import * as THREE from "three";
import {aresWaterImageCases,expectedAresWaterImage,startAresWaterImageVisual} from "../helpers/AresWaterImageVisual";

for(const kind of aresWaterImageCases)test(`shipping GameLoader prewarms selected registered VXL water alias: ${kind}`,async()=>{
    // The real prewarm method is invoked, with only a synthetic presence map
    // and no-worker cache-hit adapter. The alternate is TechLevel=-1 and
    // absent from the map, so its geometry cannot enter the normal inventory.
    const globals=globalThis as any,oldWindow=globals.window,oldThree=globals.THREE;
    globals.window=globalThis;globals.THREE=THREE;
    try{
        const {GameLoader}=await import("@/gui/screen/game/GameLoader");
        {
            const w=startAresWaterImageVisual(kind),seen:string[]=[];
            try{
                const cache={workerHostApi:{concurrency:1},vxlGeometryPool:{loadFromStorage:async(_file:unknown,name:string)=>{seen.push(name);return true;}}};
                await (GameLoader.prototype as any).prepareVxlGeometries.call(cache,w.game.rules,w.game.art,w.game.map,w.resources);
                const enabled=expectedAresWaterImage(kind)!=="none";
                expect(seen).toEqual(enabled?["van.vxl","swim_image.vxl"]:["van.vxl"]);
                console.log("ARES_WATER_IMAGE_PREWARM",JSON.stringify({kind,seen}));
            }finally{w.dispose();}
        }
    }finally{if(oldWindow===undefined)delete globals.window;else globals.window=oldWindow;
        if(oldThree===undefined)delete globals.THREE;else globals.THREE=oldThree;}
},30_000);
