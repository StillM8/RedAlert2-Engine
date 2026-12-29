import { MixEntry } from "../../src/data/MixEntry";
function shp(index: number) {
    const b = new Uint8Array(34), h = new DataView(b.buffer);
    for (const o of [2,12]) h.setUint16(o,2,true);
    for (const o of [4,6,14]) h.setUint16(o,1,true);
    h.setUint32(28,32,true); b.set([index,3],32); return b;
}
function palette(...colors: number[][]) {
    const b = new Uint8Array(768); colors.forEach((c,i) => b.set(c,(i+1)*3)); return b;
}
function pcx() {
    const b = new Uint8Array(128+2+769);
    b.set([10,5,1,8]); b[8]=1; b[65]=1; b[66]=2; b[128]=b[129]=1; b[130]=12;
    b.set([66,55,44],134); return b;
}
type Files = Record<string, Uint8Array>;
const base: Files = {
    "mnscrnl.shp": shp(1), "shell.pal": palette([50,3,1],[1,2,3],[40,20,3]),
    "pudlgbgn.shp": shp(1), "dialogn.pal": palette([1,44,8],[5,6,36],[11,22,33]),
};
const a: Files = {
    "mnscrnlmd.shp": shp(2), "shell.pal": palette([3,3,3],[4,5,60],[1,2,3]),
    "dialogn.pal": palette([60,4,35],[11,11,11],[8,8,8]), "cue_i.pcx": pcx(),
};
const b: Files = {
    "shell.pal": palette([20,42,4],[13,14,15],[8,15,32]), "pudlgbgn.shp": shp(2),
};
export const packages = {stock:base, A:a, B:b};

// Unencrypted Westwood-style MIX index, sorted by member hash.
export function packMix(files: Files): Uint8Array {
    const rows=Object.entries(files).map(([name, bytes])=>({hash:MixEntry.hashFilename(name)>>>0,bytes})).sort((a,b)=>a.hash-b.hash);
    const start=10+rows.length*12, size=rows.reduce((n,r)=>n+r.bytes.length,0);
    const out=new Uint8Array(start+size), view=new DataView(out.buffer);
    view.setUint16(4,rows.length,true); view.setUint32(6,size,true);
    let offset=0;
    for(const [i,row] of rows.entries()){
        const pos=10+12*i;view.setUint32(pos,row.hash,true);view.setUint32(pos+4,offset,true);view.setUint32(pos+8,row.bytes.length,true);
        out.set(row.bytes,start+offset);offset+=row.bytes.length;
    }
    return out;
}
