import { expect, test } from "bun:test";
import { GameRes } from "@/engine/gameRes/GameRes";
import { GameResConfig } from "@/engine/gameRes/GameResConfig";
import { GameResSource } from "@/engine/gameRes/GameResSource";
import { HttpDirectory } from "@/data/vfs/HttpDirectory";
import { FileNotFoundError } from "@/data/vfs/FileNotFoundError";

type FileSource = {getRawFile(name:string):Promise<File>};
function fixture(paths:string[],mode:"ok"|"fail"="ok"){
    const reads:string[]=[];
    const served = new class extends HttpDirectory {
        override async getRawFile(name:string) {
            reads.push(this.urlFor(name));
            if(mode==="fail")throw new Error("fixture HTTP 404");
            return new File([Uint8Array.of(3)],name);
        }
    }("http://fixture.invalid/base",paths);
    const dir=(marker:number):FileSource=>({async getRawFile(name:string){
        if(!marker)throw new FileNotFoundError(name);
        return new File([Uint8Array.of(marker)],name);
    }});
    return {reads,async run(mod:number,root:number,cdn=false) {
        const cfg=new GameResConfig("http://fixture.invalid/cdn/");cfg.source=cdn?GameResSource.Cdn:GameResSource.Local;
        // This is the production method used by GameRes.init. The only
        // substitutions are individual directory reads (no actual network).
        const bg=await (GameRes.prototype as any).loadSplashScreenBackground(dir(root),dir(mod),cfg,served);
        return bg && typeof bg!=="string"?new Uint8Array(await bg.arrayBuffer())[0]:bg;
    }};
}

test("served root splash is used when neither selected mod nor local root has one",async()=>{
    const f=fixture(["GLSL.PNG"]);
    expect(await f.run(0,0)).toBe(3);expect(f.reads).toEqual(["http://fixture.invalid/base/GLSL.PNG"]);
});
test("mod art wins before local and served storage; local wins before served",async()=>{
    const f=fixture(["glsl.png"]);expect(await f.run(1,2)).toBe(1);expect(await f.run(0,2)).toBe(2);
    expect(f.reads).toEqual([]);
});
test("no speculative request for absent, nested-only or ambiguous root art",async()=>{
    for (const paths of [[],["Mods/Unselected/glsl.png"],["GLSL.PNG","glsl.png"]]){
        const f=fixture(paths);expect(await f.run(0,0)).toBeUndefined();expect(f.reads).toEqual([]);
    }
});
test("an unreadable listed splash is not a boot requirement",async()=>{
    const f=fixture(["glsl.png"],"fail");expect(await f.run(0,0)).toBeUndefined();
    expect(f.reads).toEqual(["http://fixture.invalid/base/glsl.png"]);
});
test("existing CDN mode preserves its own URL and never requests served art",async()=>{
    const f=fixture(["glsl.png"]);expect(await f.run(1,2,true)).toBe("http://fixture.invalid/cdn/glsl.png");expect(f.reads).toEqual([]);
});
