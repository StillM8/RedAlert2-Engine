// Actual authored WebGL rendering and batch lifecycle on a loopback Vite
// server. No game files, audio, external connection, or game-state mutation.
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
const url = new URL(process.env.RA2_PLAYTEST_URL ?? 'http://127.0.0.1:4000');
if (!['127.0.0.1', '[::1]', 'localhost'].includes(url.hostname) || !['http:', 'https:'].includes(url.protocol)) {
    throw new Error('Use a loopback Vite dev server');
}
const browser = await chromium.launch({
    executablePath: process.env.RA2_CHROMIUM || undefined,
    args: ['--enable-unsafe-swiftshader', '--use-gl=angle', '--use-angle=swiftshader'],
});
try {
    const context = await browser.newContext({ serviceWorkers: 'block', ignoreHTTPSErrors: true });
    const external: string[] = [];
    const errors: string[] = [];
    await context.route('**/*', route => {
        const requestUrl = new URL(route.request().url());
        if (requestUrl.origin !== url.origin) { external.push(requestUrl.origin); return route.abort(); }
        if (requestUrl.pathname === '/__mesh_batch_lifetime') {
            return route.fulfill({ contentType: 'text/html', body: '<!doctype html><main>Authored mesh batch lifetime</main>' });
        }
        return route.continue();
    });
    await context.routeWebSocket('**/*', socket => {
        external.push(new URL(socket.url()).origin);
        socket.close();
    });
    const page = await context.newPage();
    page.on('pageerror', error => errors.push(error.message));
    await page.goto(url.origin + '/__mesh_batch_lifetime');
    const result = await page.evaluate(async () => {
        const load = (path: string) => import(path);
        const { THREE } = await load('/src/setupThreeGlobal.ts');
        const { BatchedMesh, BatchMode } = await load('/src/engine/gfx/batch/BatchedMesh.ts');
        const { MeshBatchManager } = await load('/src/engine/gfx/batch/MeshBatchManager.ts');
        const { RenderableContainer } = await load('/src/engine/gfx/RenderableContainer.ts');
        const width = 64, height = 48;
        const scene = new THREE.Scene();
        const camera = new THREE.OrthographicCamera(-4, 4, 3, -3, 0.1, 100);
        camera.position.z = 10;
        const root = new THREE.Object3D();
        scene.add(root);
        const manager = new MeshBatchManager(new RenderableContainer(root));
        manager.create3DObject();
        scene.add(manager.get3DObject());
        const renderer = new THREE.WebGLRenderer({ antialias: false, preserveDrawingBuffer: true });
        renderer.setSize(width, height, false);
        renderer.setClearColor(0, 1);
        document.body.appendChild(renderer.domElement);
        const geometry = new THREE.PlaneGeometry(2, 2);
        const green = new THREE.MeshBasicMaterial({ color: 0x00ff00, side: THREE.DoubleSide });
        const stable = new BatchedMesh(geometry, green, BatchMode.Merging);
        stable.position.x = -2;
        stable.renderOrder = 3;
        root.add(stable);
        const output = () => manager.get3DObject().children.map((group: any) => group.children[0]);
        function frame() {
            root.updateMatrixWorld(true);
            manager.updateMeshes();
            renderer.render(scene, camera);
            const gl = renderer.getContext();
            const pixels = new Uint8Array(width * height * 4);
            gl.readPixels(0, 0, width, height, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
            const colorCount = [0, 0, 0];
            for (let i = 0; i < pixels.length; i += 4) {
                for (let channel = 0; channel < 3; channel++) {
                    if (pixels[i + channel] >= 252 && pixels[i + (channel + 1) % 3] <= 3 && pixels[i + (channel + 2) % 3] <= 3) colorCount[channel]++;
                }
            }
            return { colors: colorCount, error: gl.getError(), geometries: renderer.info.memory.geometries,
                live: manager.batches.size, scratch: manager.scratchGroups.size, outputs: output().length };
        }
        const rows: any[] = [];
        let terminal: any;
        try {
            const initial = frame();
            const fixed = output()[0];
            const stableKey = [...manager.batches.keys()][0];
            const stablePool = manager.scratchGroups.get(stableKey);
            const stableDisposals = { geometry: 0, material: 0 };
            fixed.geometry.addEventListener('dispose', () => stableDisposals.geometry++);
            fixed.material.addEventListener('dispose', () => stableDisposals.material++);
            for (let i = 0; i < 12; i++) {
                // New concrete material UUID each turn, all same authored pixels.
                const red = new THREE.MeshBasicMaterial({ color: 0xff0000, side: THREE.DoubleSide });
                const transient = new BatchedMesh(geometry, red, BatchMode.Merging);
                transient.position.x = 2;
                transient.renderOrder = 9;
                root.add(transient);
                const added = frame();
                const clone = output()[1];
                const disposals = { geometry: 0, material: 0 };
                clone.geometry.addEventListener('dispose', () => disposals.geometry++);
                clone.material.addEventListener('dispose', () => disposals.material++);
                root.remove(transient);
                const removed = frame();
                red.dispose();
                rows.push({ added, removed, sameStable: output()[0] === fixed,
                    sameStablePool: manager.scratchGroups.get(stableKey) === stablePool,
                    stableOrder: fixed.renderOrder, transientOrder: clone.renderOrder,
                    disposals, stableDisposals: { ...stableDisposals } });
            }
            manager.dispose();
            terminal = { live: manager.batches.size, scratch: manager.scratchGroups.size,
                scratchMeshes: manager.scratchMeshes.length, outputs: output().length,
                geometries: renderer.info.memory.geometries, stableDisposals };
            return { initial, rows, terminal };
        } finally {
            scene.remove(manager.get3DObject()); // Match normal owner teardown.
            geometry.dispose();
            green.dispose();
            renderer.dispose();
            renderer.domElement.remove();
        }
    });
    // Independently prove rendered output and geometry retirement before checking
    // pool size. A baseline failure must not be mistaken for missing pixels.
    assert.deepEqual(errors, []);
    assert.deepEqual(external, []);
    assert.deepEqual(result.initial, { colors: [0, 256, 0], error: 0, geometries: 1, live: 1, scratch: 1, outputs: 1 });
    assert.equal(result.rows.length, 12);
    for (const row of result.rows) {
        assert.deepEqual(row.added.colors, [256, 256, 0]);
        assert.deepEqual(row.removed.colors, [0, 256, 0]);
        assert.equal(row.added.error, 0);
        assert.equal(row.removed.error, 0);
        assert.equal(row.added.geometries, 2);
        assert.equal(row.removed.geometries, 1);
        assert.equal(row.added.outputs, 2);
        assert.equal(row.removed.outputs, 1);
        assert.equal(row.added.live, 2);
        assert.equal(row.removed.live, 1);
        assert.equal(row.sameStable, true);
        assert.equal(row.sameStablePool, true);
        assert.equal(row.stableOrder, 3);
        assert.equal(row.transientOrder, 9);
        assert.deepEqual(row.disposals, { geometry: 1, material: 1 });
        assert.deepEqual(row.stableDisposals, { geometry: 0, material: 0 });
    }
    assert.equal(result.terminal.geometries, 0);
    assert.deepEqual(result.terminal.stableDisposals, { geometry: 1, material: 1 });
    console.log(JSON.stringify({ ...result, errors, external }));
    assert.deepEqual(result.rows.map((row: any) => row.added.scratch), new Array(12).fill(2));
    assert.deepEqual(result.rows.map((row: any) => row.removed.scratch), new Array(12).fill(1));
    assert.deepEqual(result.terminal, { live: 0, scratch: 0, scratchMeshes: 0, outputs: 0,
        geometries: 0, stableDisposals: { geometry: 1, material: 1 } });
    console.log('OK authored WebGL output, shared pool and exact clone retirement through 12 transient render groups.');
} finally {
    await browser.close();
}
