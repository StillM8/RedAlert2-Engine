import { DataStream } from "./DataStream";
import { VirtualFile } from "./vfs/VirtualFile";
import { gamePathKey } from "../engine/GamePath";
import type { IdxFile } from "./IdxFile";
import type { IdxEntry } from "./IdxEntry";
interface AudioBagMember {
    source: DataStream;
    entry: IdxEntry;
}
export class AudioBagFile {
    // Keep the existing archive bytes and index, not a second copy of every
    // sound as a WAV container. The normal audio resource cache owns any WAV
    // actually opened for playback.
    private fileData = new Map<string, AudioBagMember>();
    public async fromVirtualFile(bagFile: VirtualFile, idx: IdxFile): Promise<this> {
        const staged = new Map<string, AudioBagMember>();
        for (const [filename, entry] of idx.entries) {
            // Preserve mount-time validation rather than failing only when a
            // malformed entry happens to be played. No payload bytes are read.
            if (!Number.isSafeInteger(entry.offset) || !Number.isSafeInteger(entry.length) ||
                entry.offset < 0 || entry.length < 0 || entry.offset + entry.length > bagFile.stream.byteLength) {
                throw new RangeError("Audio BAG index references data outside the archive");
            }
            this.wavByteLength(entry);
            staged.set(gamePathKey(filename), { source: bagFile.stream, entry: { ...entry } });
        }
        staged.forEach((member, key) => this.fileData.set(key, member));
        return this;
    }
    public getFileList(): string[] {
        return [...this.fileData.keys()];
    }
    public containsFile(filename: string): boolean {
        try {
            return this.fileData.has(gamePathKey(filename));
        }
        catch {
            return false;
        }
    }
    public openFile(filename: string): VirtualFile {
        if (!this.containsFile(filename)) {
            throw new Error(`File "${filename}" not found in AudioBagFile`);
        }
        const { source, entry } = this.fileData.get(gamePathKey(filename))!;
        const dataStream = this.buildWavData(source, entry);
        dataStream.dynamicSize = false;
        return new VirtualFile(dataStream, filename);
    }
    private wavByteLength(entry: IdxEntry): number {
        let length = entry.length;
        if ((entry.flags & 0x02) > 0) length += 44;
        else if ((entry.flags & 0x08) > 0) {
            if (!Number.isSafeInteger(entry.chunkSize) || entry.chunkSize <= 0) {
                throw new RangeError("Audio BAG ADPCM entry has invalid block alignment");
            }
            length = 60 + Math.max(2, Math.ceil(entry.length / entry.chunkSize)) * entry.chunkSize;
        }
        if (!Number.isSafeInteger(length) || length > 0xffffffff) {
            throw new RangeError("Audio BAG WAV container length exceeds supported range");
        }
        return length;
    }
    private buildWavData(sourceStream: DataStream, idxEntry: IdxEntry): DataStream {
        // Allocate only the requested container, at its exact final length.
        const outStream = new DataStream(this.wavByteLength(idxEntry));
        outStream.littleEndian();
        const channels = (idxEntry.flags & 0x01) > 0 ? 2 : 1;
        let paddingBytes = 0;
        if ((idxEntry.flags & 0x02) > 0) {
            outStream.writeString("RIFF");
            outStream.writeUint32(idxEntry.length + 36);
            outStream.writeString("WAVE");
            outStream.writeString("fmt ");
            outStream.writeUint32(16);
            outStream.writeUint16(1);
            outStream.writeUint16(channels);
            outStream.writeUint32(idxEntry.sampleRate);
            outStream.writeUint32(idxEntry.sampleRate * channels * 2);
            outStream.writeUint16(channels * 2);
            outStream.writeUint16(16);
            outStream.writeString("data");
            outStream.writeUint32(idxEntry.length);
        }
        else if ((idxEntry.flags & 0x08) > 0) {
            const byteRate = 11100 * channels * Math.floor(idxEntry.sampleRate / 22050);
            const blockAlign = idxEntry.chunkSize;
            const samplesPerBlock = 1017;
            const numBlocks = Math.max(2, Math.ceil(idxEntry.length / blockAlign));
            const totalDataBytesInAdpcm = numBlocks * blockAlign;
            paddingBytes = totalDataBytesInAdpcm - idxEntry.length;
            outStream.writeString("RIFF");
            outStream.writeUint32(52 + totalDataBytesInAdpcm);
            outStream.writeString("WAVE");
            outStream.writeString("fmt ");
            outStream.writeUint32(20);
            outStream.writeUint16(17);
            outStream.writeUint16(channels);
            outStream.writeUint32(idxEntry.sampleRate);
            outStream.writeUint32(byteRate);
            outStream.writeUint16(blockAlign);
            outStream.writeUint16(4);
            outStream.writeUint16(2);
            outStream.writeUint16(samplesPerBlock);
            outStream.writeString("fact");
            outStream.writeUint32(4);
            outStream.writeUint32(samplesPerBlock * numBlocks);
            outStream.writeString("data");
            outStream.writeUint32(totalDataBytesInAdpcm);
        }
        else {
            console.warn(`AudioBagFile: Unknown flags ${idxEntry.flags} for WAV header generation for entry referencing offset ${idxEntry.offset}.`);
        }
        // Copy directly from the bounded member view into its new WAV
        // storage. No temporary full payload copy or shared cursor mutation.
        const view = sourceStream.archiveView(idxEntry.offset, idxEntry.length);
        outStream.writeUint8Array(new Uint8Array(view.buffer, view.byteOffset, view.byteLength));
        for (let i = 0; i < paddingBytes; i++) {
            outStream.writeUint8(0);
        }
        outStream.seek(0);
        return outStream;
    }
}
