// Compiled application and real Chromium OPFS; native mounts/picker are simulated.
// No retail files, network service, native device or gameplay are required.
import assert from 'node:assert/strict';
import { resolve, sep } from 'node:path';
import { chromium } from 'playwright';

const dist = resolve(process.env.RA2_DIST ?? resolve(import.meta.dir, '../dist'));
assert.ok(await Bun.file(resolve(dist, 'index.html')).exists(), 'Build the production web app first');
const a = 'local data/notes #1%?.txt', b = 'last.bin';
const payloads = new Map<string, Uint8Array>();
let generation = 'a', problem: '' | 'short' | 'long' | 'offline' = '';
let assetReads = 0;
const old = new Uint8Array([4, 5, 6]), newer = new Uint8Array([7, 8, 9]);
function select(g: string, bytes: Uint8Array, error: typeof problem = '') {
    generation = g; problem = error; payloads.set(a, bytes); payloads.set(b, bytes);
}
select('a', old);
const server = Bun.serve({ hostname: '127.0.0.1', port: 0, async fetch(req) {
    const path = decodeURIComponent(new URL(req.url).pathname);
    if (path === '/qa-blank') return new Response('<!doctype html><title>QA</title>', { headers: { 'Content-Type':'text/html' } });
    if (path === '/gameres/manifest.json') return Response.json({ generation, files: [a,b].map(path => ({ path, size:3 })) });
    if (path.startsWith('/gameres/') || path.startsWith('/gameres-bundle/')) {
        const name = path.slice('/gameres/'.length);
        if (!payloads.has(name)) return new Response('Not found', { status:404 });
        assetReads++;
        if (name === b && problem === 'offline') return new Response('Not ready', { status:503 });
        const bytes = name === b && problem === 'short' ? old.slice(0,1) :
            name === b && problem === 'long' ? new Uint8Array(4) : payloads.get(name)!;
        return new Response(bytes, { headers: { 'Cache-Control': 'no-store', 'Content-Type':'application/octet-stream' } });
    }
    const file = resolve(dist, '.' + (path === '/' ? '/index.html' : path));
    if (!file.startsWith(dist + sep) || !(await Bun.file(file).exists())) return new Response('Not found', { status:404 });
    return new Response(Bun.file(file), { headers:{ 'Cache-Control':'no-store' } });
} });
const origin = server.url.origin;
let browser;
try {
    browser = await chromium.launch({ executablePath:process.env.RA2_CHROMIUM || undefined,
        args:['--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE localhost, EXCLUDE 127.0.0.1'] });
    const context = await browser.newContext({ viewport:{ width:820, height:390 }, hasTouch:true, isMobile:true, serviceWorkers:'block' });
    const errors:string[] = [], external:string[] = [], startupErrors:string[] = [];
    await context.route('**/*', route => {
        const url = new URL(route.request().url());
        if ((url.protocol === 'https:' || url.protocol === 'http:') && url.origin !== origin) {
            external.push(url.origin); return route.abort();
        }
        return route.continue();
    });
    await context.addInitScript(() => {
        (window as any).Ra2Android = { pickGameDirectory() { (window as any).pickerCount = ((window as any).pickerCount || 0) + 1; return true; } };
    });
    const page = await context.newPage();
    page.setDefaultTimeout(Number(process.env.RA2_TEST_TIMEOUT_MS || 12000));
    page.on('pageerror', error => errors.push(error.message));
    page.on('console', msg => { if (msg.type() === 'error') startupErrors.push(msg.text().slice(0,350)); });
    const normal = page.getByRole('button', { name:'Select folder...', exact:true });
    const failed = page.getByRole('heading', { name:'Couldn’t prepare your game files' });
    const choose = page.getByRole('button', { name:'Choose game folder' }), retry = page.getByRole('button', { name:'Retry', exact:true });
    const contents = () => page.evaluate(async ({a,b}) => {
        const root = await navigator.storage.getDirectory();
        const firstDir = await root.getDirectoryHandle(a.split('/')[0]);
        const file = async (dir: FileSystemDirectoryHandle, path: string) => (await (await dir.getFileHandle(path)).getFile()).arrayBuffer();
        const sentinel = await (await root.getFileHandle('.ra2-shell-seed-sentinel.json')).getFile();
        return { a:[...new Uint8Array(await file(firstDir, a.split('/')[1]))], b:[...new Uint8Array(await file(root,b))],
            fingerprint: JSON.parse(await sentinel.text()).fingerprint as string, source:localStorage.getItem('_r_gameRes') };
    },{a,b});
    const reply = async (result: {success:boolean;error?:string}) => page.evaluate(r => (window as any).__RA2_NATIVE_GAME_RES_CALLBACK__(r),result);
    await page.goto(origin+'/?shell=1&platform=android', { waitUntil:'domcontentloaded' });
    // The deliberately incomplete authored manifest has no original archives:
    // successful preparation must lead to the real ordinary setup chooser.
    await normal.waitFor().catch(async error => {
        throw new Error('First-run chooser unreachable: ' + (await page.locator('body').innerText()).slice(0,160) +
            ' / ' + startupErrors.join('; ').slice(0,700), {cause:error});
    });
    const initial = await contents();
    assert.deepEqual(initial.a,[...old]); assert.deepEqual(initial.b,[...old]); assert.equal(initial.source,null);
    assert.notEqual(initial.fingerprint,'pending');

    select('b', newer, 'short');
    await page.reload({ waitUntil:'domcontentloaded' }); await failed.waitFor();
    assert.match(await page.getByRole('status').innerText(), /last\.bin.*expected 3 bytes, received 1/);
    const partial = await contents();
    assert.deepEqual(partial.a,[...newer]); assert.deepEqual(partial.b,[...old]); assert.equal(partial.fingerprint,'pending');
    await choose.tap(); assert.ok(await retry.isDisabled()); assert.ok(await choose.isDisabled()); await reply({success:false});
    await page.waitForFunction(() => !(document.querySelector('main button') as HTMLButtonElement)?.disabled);
    assert.match(await page.getByRole('status').innerText(), /expected 3 bytes/);
    await choose.tap(); await reply({success:false,error:'Selected folder is unavailable'});
    // The bridge callback resolves the picker promise; React commits the
    // resulting message and enabled controls asynchronously.
    await page.getByRole('status').filter({hasText:/^Selected folder is unavailable$/}).waitFor();
    await page.waitForFunction(() => !(document.querySelector('main button') as HTMLButtonElement)?.disabled);
    assert.equal(await page.getByRole('status').innerText(),'Selected folder is unavailable');

    // Restore the previous generation with the same expected file sizes. A
    // stale old ready marker would silently accept the mixed tree.
    select('a',old); await retry.tap(); await normal.waitFor();
    const repaired = await contents(); assert.deepEqual(repaired,initial);
    const before = assetReads; await page.reload({ waitUntil:'domcontentloaded' }); await normal.waitFor();
    assert.equal(assetReads,before,'cold restart should validate metadata without re-copying files');

    select('b',newer,'offline'); await page.reload({waitUntil:'domcontentloaded'}); await failed.waitFor();
    assert.match(await page.getByRole('status').innerText(), /last\.bin.*503/);
    select('b',newer,'long'); await retry.tap(); await failed.waitFor();
    await page.waitForFunction(() => document.querySelector('[role="status"]')?.textContent?.includes('received 4'));
    select('c',newer); await choose.tap();
    await page.evaluate(() => (window as any).__RA2_NATIVE_GAME_RES_CALLBACK__({success:true}));
    await normal.waitFor();
    const replaced = await contents();
    assert.deepEqual(replaced.a,[...newer]); assert.deepEqual(replaced.b,[...newer]); assert.notEqual(replaced.fingerprint,'pending');
    assert.notEqual(replaced.fingerprint,initial.fingerprint); assert.deepEqual(errors,[]); assert.deepEqual(external,[]);
    console.log('PASS compiled native-import recovery: encoded filenames, truncated/overlong/offline files, real OPFS atomic abort, previous-generation rollback, picker cancel/error/success, retry and cold reopen. Simulated shell mount/bridge; no native device or retail gameplay.');
} finally {
    await browser?.close(); server.stop(true);
}
