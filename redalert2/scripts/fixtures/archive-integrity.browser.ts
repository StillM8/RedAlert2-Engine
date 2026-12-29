import "../../src/setupThreeGlobal";
import { HttpDirectory } from "@/data/vfs/HttpDirectory";
import { RealFileSystem } from "@/data/vfs/RealFileSystem";
import { GameRes } from "@/engine/gameRes/GameRes";

// This fixture only supplies authored inert bytes. Exercise the production
// HTTP + OPFS precedence and the actual startup integrity-check boundary.
(window as any).runArchiveIntegrity = async (mode: "served" | "local" | "replacement") => {
    const rfs = new RealFileSystem();
    rfs.addHttpDirectory(new HttpDirectory(location.origin + "/data", ["ra2.mix", "multi.mix"]));
    const root = await navigator.storage.getDirectory();
    if (mode === "local") {
        const write = await (await root.getFileHandle("ra2.mix", { create: true })).createWritable();
        await write.write(Uint8Array.from({ length: 1048577 }, (_, i) => (i * 37 + (i >>> 9)) & 255));
        await write.close();
        rfs.addRootDirectoryHandle(root);
    }
    const originalSlice = Blob.prototype.slice, originalRead = Blob.prototype.arrayBuffer;
    const originalResponseBlob = Response.prototype.blob, originalResponseRead = Response.prototype.arrayBuffer;
    const windows: number[][] = [], seen = new WeakMap<Blob, number[]>();
    let wholeFileReads = 0, responseBlobs = 0, responseBuffers = 0;
    try {
        Blob.prototype.slice = function(start, end, type) {
            const part = originalSlice.call(this, start, end, type);
            if (this instanceof File) {
                const record = [start!, end!, part.size];
                windows.push(record); seen.set(part, record);
            }
            return part;
        };
        Blob.prototype.arrayBuffer = async function() {
            if (this instanceof File) wholeFileReads++;
            const bytes = await originalRead.call(this);
            seen.get(this)?.push(bytes.byteLength);
            return bytes;
        };
        Response.prototype.blob = async function() { responseBlobs++; return originalResponseBlob.call(this); };
        Response.prototype.arrayBuffer = async function() { responseBuffers++; return originalResponseRead.call(this); };
        const g = Object.create(GameRes.prototype);
        g.servedGameFiles = mode === "replacement" ? ["ra2.mix", "multi.mix"] : [];
        let failure = null;
        try {
            await g.checkMixesIntegrity(undefined, rfs);
        } catch (e) {
            failure = { name: e.name, message: e.message, file: e.fileName };
        }
        return { mode, failure, windows, wholeFileReads, responseBlobs, responseBuffers };
    } finally {
        Blob.prototype.slice = originalSlice; Blob.prototype.arrayBuffer = originalRead;
        Response.prototype.blob = originalResponseBlob; Response.prototype.arrayBuffer = originalResponseRead;
    }
};
