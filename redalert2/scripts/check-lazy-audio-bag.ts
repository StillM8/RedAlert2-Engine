// Asset-free Chromium gate. Technical binary containers only; no playback.
import { chromium } from "playwright";
const url=new URL(process.env.RA2_PLAYTEST_URL ?? process.env.PLAYTEST_URL ?? "http://127.0.0.1:4499/").origin;
if (!["localhost","127.0.0.1","[::1]"].includes(new URL(url).hostname)) throw Error("Require loopback");
const browser=await chromium.launch({executablePath:process.env.RA2_CHROMIUM ?? process.env.PLAYTEST_CHROME,args:["--no-sandbox","--mute-audio"]});
try {
    const context=await browser.newContext({serviceWorkers:"block"});
    const page=await context.newPage();const errors:string[]=[];
    let external=0;
    await context.routeWebSocket("**/*",socket=>{ if(new URL(socket.url()).host !== new URL(url).host){external++;socket.close();} else socket.connectToServer(); });
    page.on("pageerror",error=>errors.push(error.message));
    await page.route("**/*",route=>{
        const request=new URL(route.request().url());
        if(request.origin!==url){external++;return route.abort();}
        if(request.pathname==="/audio-bag-check")return route.fulfill({contentType:"text/html",body:"<!doctype html><title>Lazy BAG technical check</title>"});
        return route.continue();
    });
    await page.goto(url+"/audio-bag-check");
    const result=await page.evaluate(async()=>{
        const {AudioBagFile}=await import("/src/data/AudioBagFile.ts");
        const {VirtualFile}=await import("/src/data/vfs/VirtualFile.ts");
        const {VirtualFileSystem}=await import("/src/data/vfs/VirtualFileSystem.ts");
        const {ResourceLayer}=await import("/src/data/vfs/ResourceLayer.ts");
        const source=new Uint8Array(4096);source.set([1,2,3,4]);
        const index={entries:new Map(Array.from({length:1024},(_,i)=>[`sample${i}.wav`,{offset:0,length:4096,sampleRate:22050,flags:2,chunkSize:0}]))};
        const alternate=new Uint8Array([9,8,7,6]);
        const overrideIndex={entries:new Map([["sample0.wav",{offset:0,length:4,sampleRate:22050,flags:2,chunkSize:0}]])};
        const base=new AudioBagFile(),mod=new AudioBagFile();
        let materialized=0;
        for(const archive of [base,mod]){
            const previous=(archive as any).buildWavData.bind(archive);
            (archive as any).buildWavData=(...args:any[])=>{materialized++;return previous(...args);};
        }
        await base.fromVirtualFile(VirtualFile.fromBytes(source,"base.bag"),index as any);
        await mod.fromVirtualFile(VirtualFile.fromBytes(alternate,"mod.bag"),overrideIndex as any);
        const buildOnMount=materialized;
        const vfs=new VirtualFileSystem(undefined as any,{info(){},warn(){},error(){}} as any);
        vfs.addArchive(base,"base.bag",{layer:ResourceLayer.BaseGame,source:"game"});
        vfs.addArchive(mod,"mod.bag",{layer:ResourceLayer.ModPatch,source:"mod"});
        const one=vfs.openFile("SAMPLE0.WAV").getBytes();const two=vfs.openFile("sample7.wav").getBytes();
        const assert=(flag:boolean,message:string)=>{if(!flag)throw Error(message);};
        assert(buildOnMount===0,"mount eagerly materialized a container");
        assert(materialized===2,"unexpected number of actual container reads");
        assert(one.length===48&&one[44]===9&&one[47]===6,"overlay precedence or WAV data incorrect");
        assert(two.length===4140&&two[44]===1&&two[47]===4,"base WAV fallback incorrect");
        assert(new DataView(two.buffer).getUint32(40,true)===4096,"PCM payload length wrong");
        return { buildOnMount, lazyBuilds:materialized, entries:base.getFileList().length, overlayBytes:one.length, baseBytes:two.length };
    });
    if(errors.length)throw new Error(`Chromium page errors: ${errors.join("; ")}`);
    if(external) throw Error(`Unexpected external requests: ${external}`);
    console.log("Lazy audio BAG browser gate",JSON.stringify(result));
}finally {await browser.close();}
