import { expect, test } from 'bun:test';
import * as THREE from 'three';
import { BatchedMesh, BatchMode } from '@/engine/gfx/batch/BatchedMesh';
import { MeshBatchManager } from '@/engine/gfx/batch/MeshBatchManager';
import { RenderableContainer } from '@/engine/gfx/RenderableContainer';

// Real THREE input meshes, cloned output geometry/material, and both production
// batch types. Inspections distinguish pooled empty lists from live renderables.
function fixture() {
    const root = new THREE.Object3D();
    const manager = new MeshBatchManager(new RenderableContainer(root));
    manager.create3DObject();
    const state = manager as unknown as {
        batches: Map<string, unknown[]>;
        scratchGroups: Map<string, BatchedMesh[]>;
        scratchMeshes: BatchedMesh[];
    };
    const output = () => manager.get3DObject()!.children.map(group => group.children[0] as THREE.Mesh);
    const frame = () => {
        root.updateMatrixWorld(true);
        manager.updateMeshes();
    };
    return { root, manager, state, output, frame };
}
function trackDisposal(mesh: THREE.Mesh) {
    const counts = { geometry: 0, material: 0 };
    mesh.geometry.addEventListener('dispose', () => counts.geometry++);
    (mesh.material as THREE.Material).addEventListener('dispose', () => counts.material++);
    return counts;
}
function at(geometry: THREE.BufferGeometry, material: THREE.Material, mode: BatchMode, x: number, renderOrder = 7) {
    const mesh = new BatchedMesh(geometry, material, mode);
    mesh.position.x = x;
    mesh.renderOrder = renderOrder;
    return mesh;
}
function inputOrder(mesh: THREE.Mesh, mode: BatchMode, count: number): number[] {
    if (mode === BatchMode.Instancing) {
        const geometry = mesh.geometry as THREE.InstancedBufferGeometry;
        expect(geometry.instanceCount).toBe(count);
        return Array.from({ length: count }, (_, i) => geometry.getAttribute('instanceMatrix3').getX(i));
    }
    expect(mesh.geometry.drawRange.count).toBe(count * 6); // 2-face indexed authored PlaneGeometry
    const position = mesh.geometry.getAttribute('position');
    return Array.from({ length: count }, (_, i) => position.getX(i * 4) + 1);
}

for (const mode of [BatchMode.Instancing, BatchMode.Merging]) {
    test(`${BatchMode[mode]} reuses active pool/group and output, maintains source order and separate render order`, () => {
        const { root, manager, state, output, frame } = fixture();
        const geometry = new THREE.PlaneGeometry(2, 2);
        const material = new THREE.MeshBasicMaterial({ color: 0x00ff00 });
        const a = at(geometry, material, mode, 1);
        const b = at(geometry, material, mode, 3);
        const c = at(geometry, material, mode, -2, 11);
        try {
            root.add(a, b, c);
            frame();
            const [first, second] = output();
            const [firstKey, secondKey] = [...state.batches.keys()];
            const group = state.scratchGroups.get(firstKey);
            const secondGroup = state.scratchGroups.get(secondKey);
            const firstBatch = state.batches.get(firstKey);
            const counts = trackDisposal(first);
            expect(first.renderOrder).toBe(7);
            expect(second.renderOrder).toBe(11);
            expect(inputOrder(first, mode, 2)).toEqual([1, 3]);
            expect(inputOrder(second, mode, 1)).toEqual([-2]);
            expect(group).toBeDefined();
            expect(secondGroup).toBeDefined();
            expect(state.scratchGroups.size).toBe(2);
            // Move an existing participant without changing the grouping key.
            b.position.x = 4;
            frame();
            expect(output()).toEqual([first, second]);
            expect(state.scratchGroups.get(firstKey)).toBe(group!);
            expect(state.scratchGroups.get(secondKey)).toBe(secondGroup!);
            expect(state.batches.get(firstKey)).toBe(firstBatch!);
            expect(inputOrder(first, mode, 2)).toEqual([1, 4]);
            // Removing only one member must not retire a shared group's pool.
            root.remove(a);
            frame();
            expect(output()).toEqual([first, second]);
            expect(state.scratchGroups.get(firstKey)).toBe(group!);
            expect(state.batches.get(firstKey)).toBe(firstBatch!);
            expect(inputOrder(first, mode, 1)).toEqual([4]);
            expect(counts).toEqual({ geometry: 0, material: 0 });
            expect(state.scratchGroups.size).toBe(2);
        } finally {
            manager.dispose();
            geometry.dispose();
            material.dispose();
        }
    });

    test(`${BatchMode[mode]} retires historical keys with the last live batch`, () => {
        const { root, manager, state, output, frame } = fixture();
        const historicalSizes: number[] = [];
        const disposalCounts: Array<{ geometry: number; material: number }> = [];
        try {
            for (let i = 0; i < 24; i++) {
                const geometry = new THREE.PlaneGeometry(2, 2);
                const material = new THREE.MeshBasicMaterial({ color: 0x112233 + i });
                const source = at(geometry, material, mode, i);
                const sourceCounts = trackDisposal(source);
                root.add(source);
                frame();
                expect(state.batches.size).toBe(1);
                expect(output()).toHaveLength(1);
                const actual = output()[0];
                expect(inputOrder(actual, mode, 1)).toEqual([i]);
                const counts = trackDisposal(actual);
                disposalCounts.push(counts);
                root.remove(source);
                frame();
                expect(state.batches.size).toBe(0);
                expect(output()).toHaveLength(0);
                expect(manager.getChildren()).toHaveLength(0);
                expect(counts).toEqual({ geometry: 1, material: 1 });
                expect(sourceCounts).toEqual({ geometry: 0, material: 0 });
                expect(state.scratchMeshes).toHaveLength(0);
                historicalSizes.push(state.scratchGroups.size);
                geometry.dispose();
                material.dispose();
            }
            // Observe the full repeated lifecycle before the desired assertion.
            // Baseline: actual output and disposal are correct, but 1..24
            // historical key/list entries remain to be iterated every frame.
            expect(disposalCounts).toEqual(Array.from({ length: 24 }, () => ({ geometry: 1, material: 1 })));
            expect(historicalSizes).toEqual(new Array(24).fill(0));
        } finally {
            manager.dispose();
        }
    });
}

test('merging retires only the unused extra batch, keeps active shared group and ordered remainder', () => {
    const { root, manager, state, output, frame } = fixture();
    const geometry = new THREE.PlaneGeometry(2, 2);
    const material = new THREE.MeshBasicMaterial();
    const meshes = Array.from({ length: 129 }, (_, i) => at(geometry, material, BatchMode.Merging, i));
    try {
        root.add(...meshes);
        frame();
        expect(state.batches.size).toBe(1);
        const [key] = [...state.batches.keys()];
        const pooled = state.scratchGroups.get(key);
        const [first, second] = output();
        expect(output()).toHaveLength(2);
        expect(inputOrder(first, BatchMode.Merging, 128)).toEqual(Array.from({ length: 128 }, (_, i) => i));
        expect(inputOrder(second, BatchMode.Merging, 1)).toEqual([128]);
        const firstCounts = trackDisposal(first);
        const secondCounts = trackDisposal(second);
        root.remove(meshes[0]);
        frame();
        expect(output()).toEqual([first]);
        expect(state.batches.get(key)).toHaveLength(1);
        expect(state.scratchGroups.get(key)).toBe(pooled!);
        expect(inputOrder(first, BatchMode.Merging, 128)).toEqual(Array.from({ length: 128 }, (_, i) => i + 1));
        expect(firstCounts).toEqual({ geometry: 0, material: 0 });
        expect(secondCounts).toEqual({ geometry: 1, material: 1 });
    } finally {
        manager.dispose();
        geometry.dispose();
        material.dispose();
    }
});

test('a retired key may return once with a fresh output and prior active group remains live', () => {
    const { root, manager, state, output, frame } = fixture();
    const geometry = new THREE.PlaneGeometry(2, 2);
    const permanentMat = new THREE.MeshBasicMaterial({ color: 0x00ff00 });
    const temporaryMat = new THREE.MeshBasicMaterial({ color: 0xff0000 });
    const permanent = at(geometry, permanentMat, BatchMode.Merging, -2, 3);
    const temporary = at(geometry, temporaryMat, BatchMode.Merging, 2, 9);
    try {
        root.add(permanent, temporary);
        frame();
        const [fixed, old] = output();
        const [fixedKey, retiredKey] = [...state.batches.keys()];
        const fixedGroup = state.scratchGroups.get(fixedKey);
        const retiredGroup = state.scratchGroups.get(retiredKey);
        const fixedCounts = trackDisposal(fixed);
        const oldCounts = trackDisposal(old);
        root.remove(temporary);
        frame();
        expect(output()).toEqual([fixed]);
        expect(state.batches.size).toBe(1);
        expect(oldCounts).toEqual({ geometry: 1, material: 1 });
        const retiredWasPruned = !state.scratchGroups.has(retiredKey);
        root.add(temporary);
        frame();
        const [same, replacement] = output();
        expect(same).toBe(fixed);
        expect(replacement).not.toBe(old);
        expect(replacement.renderOrder).toBe(9);
        expect(inputOrder(replacement, BatchMode.Merging, 1)).toEqual([2]);
        expect(state.batches.size).toBe(2);
        expect(state.scratchGroups.get(fixedKey)).toBe(fixedGroup!);
        expect(fixedCounts).toEqual({ geometry: 0, material: 0 });
        expect(oldCounts).toEqual({ geometry: 1, material: 1 });
        expect(retiredWasPruned).toBe(true);
        expect(state.scratchGroups.get(retiredKey)).not.toBe(retiredGroup!);
    } finally {
        manager.dispose();
        geometry.dispose();
        permanentMat.dispose();
        temporaryMat.dispose();
    }
});

test('manager disposal releases all active scratch and output ownership, once', () => {
    const { root, manager, state, output, frame } = fixture();
    const geometry = new THREE.PlaneGeometry(2, 2);
    const material = new THREE.MeshBasicMaterial();
    const a = at(geometry, material, BatchMode.Instancing, 0);
    const b = at(geometry, material, BatchMode.Merging, 1);
    root.add(a, b);
    frame();
    const counts = output().map(trackDisposal);
    expect(state.batches.size).toBe(2);
    expect(state.scratchMeshes).toHaveLength(2);
    manager.dispose();
    expect(counts).toEqual([{ geometry: 1, material: 1 }, { geometry: 1, material: 1 }]);
    expect(state.scratchGroups.size).toBe(0);
    expect(state.scratchMeshes).toHaveLength(0);
    expect(state.batches.size).toBe(0);
    expect(manager.getChildren()).toHaveLength(0);
    expect(output()).toHaveLength(0);
    manager.dispose();
    expect(counts).toEqual([{ geometry: 1, material: 1 }, { geometry: 1, material: 1 }]);
    geometry.dispose();
    material.dispose();
});

test('a later successful frame also drops a scratch-only group from interrupted grouping', () => {
    const { root, manager, state, output, frame } = fixture();
    const geometry = new THREE.PlaneGeometry(2, 2);
    const badGeometry = new THREE.BufferGeometry(); // deliberately missing position; invalid input is still rejected
    const material = new THREE.MeshBasicMaterial();
    const valid = at(geometry, material, BatchMode.Merging, 0);
    const invalid = at(badGeometry, material, BatchMode.Merging, 0);
    try {
        root.add(valid, invalid);
        expect(frame).toThrow();
        expect(state.scratchGroups.size).toBe(1);
        expect(state.batches.size).toBe(0);
        root.remove(valid, invalid);
        frame();
        expect(state.batches.size).toBe(0);
        expect(output()).toHaveLength(0);
        expect(state.scratchGroups.size).toBe(0);
    } finally {
        manager.dispose();
        geometry.dispose();
        badGeometry.dispose();
        material.dispose();
    }
});
