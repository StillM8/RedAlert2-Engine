import { describe, expect, test } from "bun:test";
import { VirtualFile } from "@/data/vfs/VirtualFile";
import { VxlFile } from "@/data/VxlFile";
import { VxlGeometryMonotoneBuilder } from "@/engine/renderable/builder/vxlGeometry/VxlGeometryMonotoneBuilder";

// An original 2×2×3 beaded shape. Each non-empty XY column is a VXL run stream:
// skip, count, [palette index, normal index] per voxel, duplicate count.
const columns = [
    [0, 1, 41, 4, 1, 1, 1, 42, 5, 1],
    [],
    [1, 2, 70, 8, 71, 9, 2],
    [2, 1, 99, 12, 1],
];

function beadedShape(physicalOrder: readonly number[], spaced: boolean): VirtualFile {
    const startTable = spaced ? 4 : 0;
    const endTable = startTable + columns.length * 4 + (spaced ? 4 : 0);
    const data = endTable + columns.length * 4 + (spaced ? 8 : 0);
    const gap = spaced ? 3 : 0;
    const body = 802 + 28; // header with one palette, then one limb header
    const bodySize = data + physicalOrder.reduce((n, i) => n + gap + columns[i].length, 0);
    const tail = body + bodySize;
    const bytes = new Uint8Array(tail + 92);
    const view = new DataView(bytes.buffer);
    const int = (at: number, n: number) => view.setInt32(at, n, true);
    const float = (at: number, n: number) => view.setFloat32(at, n, true);
    bytes.set(new TextEncoder().encode("Voxel Animation"));
    int(16, 1); int(20, 1); int(24, 1); int(28, bodySize);
    bytes.set([16, 31], 32);
    for (let i = 0; i < 256; i++) bytes.fill(i, 34 + i * 3, 34 + (i + 1) * 3);
    bytes.set(new TextEncoder().encode("beads"), 802);
    int(802 + 20, 1);

    // Tailer offsets are body-relative; each XY entry is relative to `data`.
    int(tail, startTable); int(tail + 4, endTable); int(tail + 8, data);
    float(tail + 12, 1 / 12);
    for (const i of [0, 5, 10]) float(tail + 16 + i * 4, 1);
    [2, 2, 3].forEach((n, i) => float(tail + 76 + 4 * i, n));
    bytes.set([2, 2, 3, 4], tail + 88);
    for (let i = 0; i < columns.length; i++) {
        int(body + startTable + i * 4, -1);
        int(body + endTable + i * 4, -1);
    }
    let offset = 0;
    for (const i of physicalOrder) {
        offset += gap;
        int(body + startTable + i * 4, offset);
        bytes.set(columns[i], body + data + offset);
        offset += columns[i].length;
        int(body + endTable + i * 4, offset - 1); // last byte, inclusive
    }
    return VirtualFile.fromBytes(bytes, "beads.vxl");
}

describe("VXL indexed span layout", () => {
    for (const [name, order, spaced] of [
        ["conventional packed spans", [0, 2, 3], false],
        ["reordered spans", [3, 0, 2], false],
        ["separately positioned tables and padded spans", [0, 2, 3], true],
    ] as const) {
        test(name, () => {
            const file = new VxlFile(beadedShape(order, spaced));
            const section = file.sections[0];
            expect(section.name).toBe("beads");
            expect(file.voxelCount).toBe(5);
            expect(section.spans).toHaveLength(4);
            expect(section.spans[1]).toEqual({ x: 1, y: 0, voxels: [] });
            expect(section.getAllVoxels().voxels.map(v => [v.x, v.y, v.z, v.colorIndex, v.normalIndex])).toEqual([
                [0, 0, 0, 41, 4], [0, 0, 2, 42, 5],
                [0, 1, 1, 70, 8], [0, 1, 2, 71, 9],
                [1, 1, 2, 99, 12],
            ]);
        });
    }

    test("packed and rearranged models render the same mesh", () => {
        const builder = new VxlGeometryMonotoneBuilder();
        const packed = builder.build(new VxlFile(beadedShape([0, 2, 3], false)).sections[0]);
        const rearranged = builder.build(new VxlFile(beadedShape([3, 0, 2], true)).sections[0]);
        expect(packed.getIndex()!.count).toBeGreaterThan(0);
        expect(rearranged.getIndex()!.array).toEqual(packed.getIndex()!.array);
        for (const name of ["position", "normal", "color"]) {
            expect(rearranged.getAttribute(name).array).toEqual(packed.getAttribute(name).array);
        }
    });
});
