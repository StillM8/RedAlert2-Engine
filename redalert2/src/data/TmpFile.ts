import { TmpImage } from "./TmpImage";
import { VirtualFile } from "./vfs/VirtualFile";
import { DataStream } from "./DataStream";
export class TmpFile {
    public images: (TmpImage | undefined)[] = [];
    public width: number = 0;
    public height: number = 0;
    public blockWidth: number = 0;
    public blockHeight: number = 0;
    constructor(file?: VirtualFile) {
        if (file instanceof VirtualFile) {
            this.fromVirtualFile(file);
        }
    }
    private fromVirtualFile(file: VirtualFile): void {
        const stream = file.stream as DataStream;
        this.width = stream.readInt32();
        this.height = stream.readInt32();
        this.blockWidth = stream.readInt32();
        this.blockHeight = stream.readInt32();
        const numberOfTiles = this.width * this.height;
        if (this.width < 0 || this.height < 0 || numberOfTiles > Math.floor((stream.byteLength - stream.position) / 4)) {
            throw new Error("Invalid TMP template dimensions or truncated offset table");
        }
        const offsets = Array.from({ length: numberOfTiles }, () => stream.readUint32());
        const firstImage = stream.position;
        // A zero offset is an empty slot in a rectangular template. Never parse
        // the file header as pixels, or compact the indices named by the map.
        this.images = offsets.map(offset => {
            if (offset === 0) return undefined;
            if (offset < firstImage || offset > stream.byteLength - 52) {
                throw new Error("Invalid TMP image offset");
            }
            stream.seek(offset);
            return new TmpImage(stream, this.blockWidth, this.blockHeight);
        });
    }
    public getTile(tileX: number, tileY: number): TmpImage | undefined {
        if (tileX < 0 || tileX >= this.width || tileY < 0 || tileY >= this.height) {
            return undefined;
        }
        const index = tileY * this.width + tileX;
        return this.images[index];
    }
}
