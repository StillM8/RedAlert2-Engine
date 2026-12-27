import { expect, test } from "bun:test";
import { fileURLToPath } from "node:url";
import { PcxFile } from "@/data/PcxFile";
import { VirtualFile } from "@/data/vfs/VirtualFile";
import { DataStream } from "@/data/DataStream";

// Capturing unhandled rejections in an isolated process keeps the unit runner
// from treating the reproduced decoder bug as an unrelated failing test.
test("invalid optional PCX throws synchronously without a second rejected promise",()=>{
    const pcx=fileURLToPath(new URL("../../data/PcxFile.ts",import.meta.url));
    const vf=fileURLToPath(new URL("../../data/vfs/VirtualFile.ts",import.meta.url));
    const script=`
        import {PcxFile} from ${JSON.stringify(pcx)};
        import {VirtualFile} from ${JSON.stringify(vf)};
        const observed={caught:0,rejections:[]};
        process.on("unhandledRejection",r=>observed.rejections.push(String(r)));
        for(const bytes of [new Uint8Array(128), Uint8Array.of(10,5,1,8),Uint8Array.of(1,2,3,4)]) {
            try{new PcxFile(VirtualFile.fromBytes(bytes,"cue_i.pcx"))}catch(e){observed.caught++}
        }
        await new Promise(r=>setTimeout(r,10));
        console.log(JSON.stringify(observed));
    `;
    const run=Bun.spawnSync([process.execPath,"-e",script],{stdout:"pipe",stderr:"pipe"});
    expect(run.exitCode).toBe(0);
    const result=JSON.parse(run.stdout.toString().trim().split("\n").at(-1)!);
    expect(result).toEqual({caught:3,rejections:[]});
});
test("valid indexed PCX in an archive view retains the exact colors and chroma transparency",()=>{
    // Two pixels, one ordinary RGB color and one chroma-key magenta.
    const bytes=new Uint8Array(128+2+769);
    bytes.set([10,5,1,8]);bytes[8]=1;bytes[65]=1;bytes[66]=2;
    bytes.set([1,2,12],128);bytes.set([66,55,44],134);bytes.set([255,0,255],137);
    const enclosing=new Uint8Array(bytes.length+20);enclosing.set(bytes,7);
    const file=VirtualFile.factory(enclosing,"fixture.pcx",7,bytes.length);
    for(const source of [file,new DataStream(bytes.buffer)]){
        const pcx=new PcxFile(source);
        expect([pcx.width,pcx.height]).toEqual([2,1]);
        expect([...pcx.data]).toEqual([66,55,44,255,255,0,255,0]);
    }
});
