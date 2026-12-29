import { describe, expect, test } from "bun:test";
import { AudioBagFile } from "@/data/AudioBagFile";
import { VirtualFile } from "@/data/vfs/VirtualFile";

describe("AudioBagFile resource identity", () => {
    test("resolves IDX WAV names case-insensitively", async () => {
        const bag = VirtualFile.fromBytes(new Uint8Array([1, 2, 3, 4]), "audio.bag");
        const idx = {
            entries: new Map([
                ["FoehnVoice.WAV", {
                    offset: 0,
                    length: 4,
                    sampleRate: 22050,
                    flags: 0x02,
                    chunkSize: 0,
                }],
            ]),
        } as any;
        const audio = await new AudioBagFile().fromVirtualFile(bag, idx);

        expect(audio.containsFile("foehnvoice.wav")).toBe(true);
        expect(audio.openFile("FOEHNVOICE.WAV").getSize()).toBeGreaterThan(4);
    });
});

function fixtureIndex(entries: Array<[string, {offset:number;length:number;sampleRate:number;flags:number;chunkSize:number}]>) {
    return { entries:new Map(entries) } as any;
}
function ascii(bytes: Uint8Array, offset: number, length: number): string {
    return String.fromCharCode(...bytes.subarray(offset, offset+length));
}
describe("Audio BAG on-demand member materialization",()=>{
    test("mount indexes all entries without building any WAV; open owns exactly one independent PCM container",async()=>{
        const source=new Uint8Array([99,1,2,3,4,8,9,98]);
        const bag=VirtualFile.fromBytes(source.subarray(1,7),"audio.bag");
        bag.stream.seek(3);
        const idx=fixtureIndex([
            ["first.wav",{offset:0,length:4,sampleRate:22050,flags:2,chunkSize:0}],
            ["second.wav",{offset:4,length:2,sampleRate:44100,flags:3,chunkSize:0}],
        ]);
        const audio=new AudioBagFile();let built=0;
        const prior=(audio as any).buildWavData.bind(audio);
        (audio as any).buildWavData=(...args:any[])=>{built++;return prior(...args);};
        await audio.fromVirtualFile(bag,idx);
        expect(built).toBe(0);
        expect(audio.getFileList()).toEqual(["first.wav","second.wav"]);
        expect(audio.containsFile("SECOND.WAV")).toBe(true);
        const first=audio.openFile("FIRST.WAV"), alsoFirst=audio.openFile("first.wav");
        expect(built).toBe(2);
        expect(first.getSize()).toBe(48);
        const data=first.getBytes();const view=new DataView(data.buffer);
        expect(ascii(data,0,4)).toBe("RIFF");expect(view.getUint32(4,true)).toBe(40);
        expect(ascii(data,8,4)).toBe("WAVE");expect(ascii(data,12,4)).toBe("fmt ");
        expect(view.getUint16(20,true)).toBe(1);expect(view.getUint16(22,true)).toBe(1);
        expect(view.getUint32(24,true)).toBe(22050);expect(view.getUint32(28,true)).toBe(44100);
        expect(ascii(data,36,4)).toBe("data");expect(view.getUint32(40,true)).toBe(4);
        expect(data.subarray(44)).toEqual(new Uint8Array([1,2,3,4]));
        first.stream.readUint8();expect(alsoFirst.stream.position).toBe(0);
        data[44]=42;expect(alsoFirst.getBytes().subarray(44)).toEqual(new Uint8Array([1,2,3,4]));
        expect(source).toEqual(new Uint8Array([99,1,2,3,4,8,9,98]));
        const second=audio.openFile("second.wav").getBytes();const secondView=new DataView(second.buffer);
        expect(secondView.getUint16(22,true)).toBe(2);expect(secondView.getUint32(28,true)).toBe(176400);
        expect(second.subarray(44)).toEqual(new Uint8Array([8,9]));
        expect(bag.stream.position).toBe(3);
    });
    test("returns byte-exact ADPCM header, minimum two-block padding and source payload",async()=>{
        const bag=VirtualFile.fromBytes(new Uint8Array([11,12,13]),"audio01.bag");
        const audio=await new AudioBagFile().fromVirtualFile(bag,fixtureIndex([["fx.wav",{offset:0,length:3,sampleRate:22050,flags:8,chunkSize:4}]]));
        const bytes=audio.openFile("fx.wav").getBytes(), view=new DataView(bytes.buffer);
        expect(bytes.byteLength).toBe(68);expect(view.getUint32(4,true)).toBe(60);
        expect(view.getUint32(16,true)).toBe(20);expect(view.getUint16(20,true)).toBe(17);
        expect(view.getUint16(32,true)).toBe(4);expect(view.getUint16(38,true)).toBe(1017);
        expect(ascii(bytes,40,4)).toBe("fact");expect(view.getUint32(48,true)).toBe(2034);
        expect(ascii(bytes,52,4)).toBe("data");expect(view.getUint32(56,true)).toBe(8);
        expect(bytes.subarray(60)).toEqual(new Uint8Array([11,12,13,0,0,0,0,0]));
    });
    test("keeps independent source lineage on repeated mounts and rejects out-of-range entries atomically",async()=>{
        const first=VirtualFile.fromBytes(new Uint8Array([1,2]),"first.bag");
        const second=VirtualFile.fromBytes(new Uint8Array([8,9]),"second.bag");
        const idx=(name:string,offset=0,length=2,flags=2,chunkSize=0)=>fixtureIndex([[name,{offset,length,sampleRate:22050,flags,chunkSize}]]);
        const audio=await new AudioBagFile().fromVirtualFile(first,idx("a.wav"));
        await audio.fromVirtualFile(second,idx("b.wav"));
        expect(audio.openFile("a.wav").getBytes().subarray(44)).toEqual(new Uint8Array([1,2]));
        expect(audio.openFile("b.wav").getBytes().subarray(44)).toEqual(new Uint8Array([8,9]));
        await expect(audio.fromVirtualFile(second,idx("bad.wav",1,2))).rejects.toThrow("outside the archive");
        await expect(audio.fromVirtualFile(second,idx("bad.wav",0,2,8,0))).rejects.toThrow("invalid block alignment");
        expect(audio.containsFile("bad.wav")).toBe(false);
        await audio.fromVirtualFile(second,idx("A.WAV"));
        expect(audio.openFile("a.wav").getBytes().subarray(44)).toEqual(new Uint8Array([8,9]));
    });
});
