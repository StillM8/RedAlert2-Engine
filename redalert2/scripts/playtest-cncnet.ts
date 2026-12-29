/** Offline browser qualification. The optional whole-game run uses the user's own RA2 files only. */
import { chromium, expect } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { deflateRawSync } from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { yrRecording, withRecordedPackage, generatedMap } from './fixtures/yr-recording';
import { nativeHouseSampleBytes, nativeDeployBytes, nativeTargetBytes, eventRecording, writerTail } from './fixtures/yr-events';
import { startRetailSource } from './playtest-retail-source';

const app = new URL(process.env.PLAYTEST_URL ?? 'http://127.0.0.1:4000/');
if (
    !['http:', 'https:'].includes(app.protocol) ||
    !['127.0.0.1', 'localhost', '[::1]'].includes(app.hostname)
)
    throw new Error('Use a loopback PLAYTEST_URL.');
const fixture = (name: string) =>
    fileURLToPath(new URL('../src/test/network/fixtures/' + name, import.meta.url));
const header =
    'address;country;countrycode;name;password;clients;maxclients;official;latitude;longitude;version;distance';
const tunnel = header + '\n127.0.0.1:50000;Local;XX;Loopback fixture;0;0;8;0;0;0;3;0';
const browser = await chromium.launch({
    executablePath: process.env.PLAYTEST_CHROME || process.env.RA2_CHROMIUM || undefined,
    headless: true,
    args: [
        '--no-sandbox',
        '--disable-background-networking',
        '--no-proxy-server',
        '--use-gl=angle',
        '--use-angle=swiftshader',
        '--enable-unsafe-swiftshader',
        '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE localhost, EXCLUDE 127.0.0.1',
    ],
});
let retail: Awaited<ReturnType<typeof startRetailSource>> | undefined;
try {
    if (process.env.PLAYTEST_RETAIL_DIR)
        retail = await startRetailSource(process.env.PLAYTEST_RETAIL_DIR, app.origin, 'ra2');
    const context = await browser.newContext({
        serviceWorkers: 'block',
        ignoreHTTPSErrors: true,
        viewport: { width: 1280, height: 850 },
    });
    let publicFixtureReads = 0,
        blockedNonlocal = 0;
    await context.route('**/*', async (route) => {
        const u = new URL(route.request().url());
        if (u.href === 'https://cncnet.org/master-list') {
            publicFixtureReads++;
            return route.fulfill({ contentType: 'text/plain', body: tunnel });
        }
        if (u.href === 'https://api.cncnet.org/status') {
            publicFixtureReads++;
            return route.fulfill({ contentType: 'application/json', body: '{"yr":2}' });
        }
        if (u.origin !== app.origin && (!retail || u.origin !== new URL(retail.url).origin)) {
            blockedNonlocal++;
            return route.abort();
        }
        if (retail && u.origin === app.origin && u.pathname === '/config.ini') {
            const response = await route.fetch({ maxRedirects: 0 }),
                ini = await response.text();
            if (!response.ok() || !/^gameResHttpBaseUrl=.*$/m.test(ini))
                throw new Error('Missing gameResHttpBaseUrl in dev config.');
            return route.fulfill({
                contentType: 'text/plain',
                body: ini.replace(/^gameResHttpBaseUrl=.*$/m, 'gameResHttpBaseUrl=' + retail.url),
            });
        }
        return route.continue();
    });
    const page = await context.newPage();
    const waitForHome = () =>
        page.waitForFunction(
            () =>
                (window as any).__ra2debug?.mainMenuController?.getCurrentScreen?.()?.constructor?.name ===
                'HomeScreen',
            undefined,
            { timeout: 240000 },
        );
    const sidebar = async (action: 'cncnet' | 'back') => {
        const slot = await page.evaluate((action) => {
            const menu = (window as any).__ra2debug.mainMenuController.mainMenu;
            const i = menu.sidebarButtonConfigs.findIndex(
                (b: any) => b && (action === 'cncnet' ? b.label === 'CnCNet' : b.isBottom),
            );
            if (i >= 0) menu.onSidebarButtonClick(i);
            return i;
        }, action);
        if (slot < 0) throw new Error('No actual sidebar action: ' + action);
    };
    const offlineTools = new URL(app);
    offlineTools.searchParams.set('tool', 'cncnet');
    await page.goto(retail ? app.href : offlineTools.href, {
        waitUntil: 'domcontentloaded',
        timeout: 60000,
    });
    if (!retail) {
        await expect(page.getByRole('heading', { name: 'CnCNet match tools' })).toBeVisible();
        await expect(page.getByRole('link', { name: 'Return to game' })).toHaveAttribute(
            'href',
            app.pathname + app.search + app.hash,
        );
    }
    if (retail) {
        await waitForHome();
        for (let i = 0; i < 4; i++) {
            const ok = page.locator('.message-box-footer button').first();
            if (!(await ok.isVisible())) break;
            await ok.click();
        }
        await sidebar('cncnet');
    }
    await expect(page.getByRole('heading', { name: 'Local match check' })).toBeVisible({ timeout: 30000 });
    if (publicFixtureReads) throw new Error('The launch-file view contacted the directory without opt-in.');
    const host = page.getByLabel('Open spawn.ini'),
        other = page.getByLabel('Compare another player’s spawn.ini'),
        map = page.getByLabel('Compare original map');
    await host.setInputFiles(fixture('cncnet-host.ini'));
    await expect(page.getByRole('heading', { name: 'West Relay Fixture' })).toBeVisible();
    await other.setInputFiles(fixture('cncnet-guest.ini'));
    await expect(page.getByText('No disagreement in the compared fields.')).toBeVisible();
    const bridgePeer=await readFile(fixture('cncnet-guest.ini'),'utf8');
    const peerFile=(text:string)=>({name:'spawn.ini',mimeType:'text/plain',buffer:Buffer.from(text)});
    await other.setInputFiles(peerFile(bridgePeer.replace('Port=48011','Port=48012')));
    await expect(page.getByText('Mismatch: local bridge game-facing player IDs.')).toBeVisible();
    await other.setInputFiles(peerFile(bridgePeer.replace('Port=48011','Port=48010')));
    await expect(page.getByText(/Not checked: local bridge game-facing player IDs/)).toBeVisible();
    await other.setInputFiles(fixture('cncnet-guest.ini'));
    await expect(page.getByText('No disagreement in the compared fields.',{exact:true})).toBeVisible();
    await other.setInputFiles(peerFile(bridgePeer.replace('Ip=127.0.0.1','Ip=192.0.2.1')));
    await expect(page.getByText(/Not checked: local bridge game-facing player IDs/)).toBeVisible();
    await other.setInputFiles(fixture('cncnet-guest.ini'));
    await expect(page.getByText('No disagreement in the compared fields.',{exact:true})).toBeVisible();
    await map.setInputFiles(fixture('cncnet-west.map'));
    await expect(page.getByText('Original map matches this launch file.')).toBeVisible();
    const generatedPair = page.getByRole('region', { name: 'Effective generated map comparison' });
    const generatedFirst = generatedPair.getByLabel('Open generated spawnmap.ini');
    const generatedPeer = generatedPair.getByLabel('Compare peer generated spawnmap.ini');
    const staticMap = Buffer.from('[Map]\nTheater=TEMPERATE\n[FixtureUnit]\nBuildable=yes\n');
    const generatedFile = (buffer:Buffer) => ({name:'spawnmap.ini',mimeType:'text/plain',buffer});
    await generatedFirst.setInputFiles(generatedFile(staticMap));
    await generatedPeer.setInputFiles(generatedFile(staticMap));
    await expect(generatedPair.getByText('Generated maps are byte-for-byte identical.')).toBeVisible();
    await generatedPeer.setInputFiles(generatedFile(Buffer.from(staticMap.toString().replace('Buildable=yes','Buildable=no'))));
    await expect(generatedPair.getByText('Mismatch: the effective generated maps differ, even if the original map matches.')).toBeVisible();
    await expect(page.getByText('No disagreement in the compared fields.')).toBeVisible();
    await expect(page.getByText('Original map matches this launch file.')).toBeVisible();
    if (!retail) {
        await page.setViewportSize({width:390,height:844});
        await expect(generatedPair.getByText('Mismatch: the effective generated maps differ, even if the original map matches.')).toBeVisible();
        if (await generatedPair.evaluate(el => el.scrollWidth > el.clientWidth + 1)) throw new Error('Generated map pair overflows phone.');
        await page.setViewportSize({width:1280,height:850});
    }
    // Replacing the first generated map invalidates prior comparison.
    await generatedFirst.setInputFiles(generatedFile(staticMap));
    await expect(generatedPair.getByText(/First generated map ready/)).toBeVisible();

    if (process.env.PLAYTEST_SCREENSHOT) await page.screenshot({ path: process.env.PLAYTEST_SCREENSHOT });
    const original = await readFile(fixture('cncnet-west.map')),
        guest = await readFile(fixture('cncnet-guest.ini'), 'utf8');
    await map.setInputFiles({
        name: 'different.map',
        mimeType: 'application/octet-stream',
        buffer: Buffer.concat([original, Buffer.from('\n')]),
    });
    await expect(page.getByText('Mismatch: the original map bytes differ.')).toBeVisible();
    await other.setInputFiles({
        name: 'peer.ini',
        mimeType: 'text/plain',
        buffer: Buffer.from(guest.replace('Seed=104', 'Seed=105')),
    });
    await expect(page.getByText('Mismatch: seed.')).toBeVisible();
    await host.setInputFiles({
        name: 'invalid.ini',
        mimeType: 'text/plain',
        buffer: Buffer.from('[Settings]\nGameID=0\n'),
    });
    await expect(page.getByText('No valid multiplayer launch session', { exact: false })).toBeVisible();
    await expect(other).toHaveCount(0);
    await expect(generatedPair).toHaveCount(0);
    await page.getByRole('button', { name: 'Replay traces' }).click();
    const h = {
        format: 'ra2-cncnet/semantic-trace-1',
        phase: 'after-turn',
        source: 'fixture-oracle',
        build: 'browser fixture',
        scenario: 'offline',
        mod: 'test',
        settings: 'fixed',
        seed: 83,
        commands: 'v1',
        observations: ['Blue.selected'],
    };
    const file = (selected: string) => ({
        name: 'trace.jsonl',
        mimeType: 'application/x-ndjson',
        buffer: Buffer.from(
            [
                h,
                { tick: 0, applied: [], values: ['none'] },
                { tick: 1, applied: ['P0 SELECT 1'], values: [selected] },
            ]
                .map((j) => JSON.stringify(j))
                .join('\n'),
        ),
    });
    const ref = page.getByLabel('Reference trace'),
        candidate = page.getByLabel('Candidate trace');
    await ref.setInputFiles(file('1'));
    await candidate.setInputFiles(file('1'));
    await expect(page.getByText(/2 matching frames including initial state/)).toBeVisible();
    await candidate.setInputFiles(file('none'));
    await expect(page.getByText(/First difference at tick 1.*Blue.selected/)).toBeVisible();
    await candidate.setInputFiles({
        name: 'not-a-trace.jsonl',
        mimeType: 'text/plain',
        buffer: Buffer.from('invalid'),
    });
    await expect(page.getByText(/Need tick 0 and/)).toBeVisible();
    await expect(page.getByText(/First difference at tick 1/)).toHaveCount(0);
    const beforeNative = blockedNonlocal;
    await page.getByRole('button', { name: 'Native recording', exact: true }).click();
    const native = page.getByRole('region', { name: 'Native recording setup' }),
        recording = native.getByLabel('Open native recording'),
        second = native.getByLabel('Compare another native recording'),
        effective = native.getByLabel('Compare generated spawnmap.ini');
    const asFile = (buffer: Buffer, name = 'private.yrpl') => ({
        name,
        mimeType: 'application/octet-stream',
        buffer,
    });
    const local = withRecordedPackage(await readFile(fixture('cncnet-host.ini'), 'utf8')),
        remote = withRecordedPackage(guest, true),
        changed = Buffer.from(generatedMap);
    changed[changed.length - 3] ^= 1;
    await recording.setInputFiles(
        asFile(yrRecording(local, generatedMap, { extension: 28, frames: 144, tail: writerTail })),
    );
    await expect(native.getByRole('heading', { name: 'West Relay Fixture' })).toBeVisible();
    await expect(native.getByText(/last recorded frame 144 at 20 FPS/)).toBeVisible();
    await expect(native.getByText(/Indigo \(recorder\) · Gold/)).toBeVisible();
    const inspect = native.getByRole('button', { name: 'Inspect recorded orders' }),
        orders = native.getByRole('region', { name: 'Recorded orders' });
    await expect(orders).toHaveCount(0); // Loading metadata does not inflate the event stream.
    await inspect.click();
    await expect(orders.getByText('5 decoded orders · 9 total events · 3 recorded frames.')).toBeVisible();
    await expect(
        orders.getByText('Frame 0 · house 1 · Produce: type 7, index 42, naval (scheduled 3)'),
    ).toBeVisible();
    await expect(orders.getByText(/Frame 130 · house 2 · Deploy: target 4660 .*scheduled 129/)).toBeVisible();
    await expect(orders.getByText(/Frame 144 · house 0 · Unit mission: Move/)).toBeVisible();
    await second.setInputFiles(asFile(yrRecording(remote, generatedMap)));
    await expect(
        native.getByText(/Recorded setup agrees:.*Commands and simulation were not compared/),
    ).toBeVisible();
    await effective.setInputFiles(asFile(generatedMap, 'spawnmap.ini'));
    await expect(native.getByText('Generated map is byte-for-byte identical.')).toBeVisible();
    if (process.env.PLAYTEST_NATIVE_SCREENSHOT)
        await page.screenshot({ path: process.env.PLAYTEST_NATIVE_SCREENSHOT });
    if (!retail) {
        await page.setViewportSize({ width: 390, height: 844 });
        await expect(native.getByText(/Recorded setup agrees:/)).toBeVisible();
        const overflow = await native.evaluate((el) => el.scrollWidth > el.clientWidth + 1);
        if (overflow) throw new Error('Native recording panel overflows the phone viewport.');
        await page.setViewportSize({ width: 1280, height: 850 });
    }
    await effective.setInputFiles(asFile(changed, 'spawnmap.ini'));
    await expect(native.getByText('Generated map differs from the recording.')).toBeVisible();
    await second.setInputFiles(asFile(yrRecording(remote, changed)));
    await expect(native.getByText(/Setup differs: generated map bytes\./)).toBeVisible();
    const changedRng = yrRecording(remote, generatedMap);
    changedRng.writeUInt32LE(0xfeedbeef, 32 + 249 * 4);
    await second.setInputFiles(asFile(changedRng));
    await expect(native.getByText(/Setup differs: native initial RNG table\./)).toBeVisible();
    await expect(native.getByText(/Recorded setup agrees:/)).toHaveCount(0);
    const invalidStart = yrRecording(remote, generatedMap);
    invalidStart.writeInt32LE(250, 24);
    await second.setInputFiles(asFile(invalidStart));
    await expect(native.getByText(/Not checked: native initial simulation state\./)).toBeVisible();
    await expect(native.getByText(/Recorded setup agrees:/)).toHaveCount(0);
    await second.setInputFiles(asFile(yrRecording(remote.replace('Seed=104', 'Seed=105'), generatedMap)));
    await expect(native.getByText(/Setup differs: seed\./)).toBeVisible();
    // Actual paired playback files with independently authored little-endian
    // frame checksums. No stock executable, no network and no project hash.
    const sampleTape=(ini:string,rows:[number|undefined,number|undefined,number|undefined])=>
        yrRecording(ini,generatedMap,{frames:2,tail:deflateRawSync(Uint8Array.from([
            ...rows.flatMap(crc=>crc===undefined?[2,0,0]:[3,crc&255,crc>>>8,0,0]),0,
        ]))});
    await recording.setInputFiles(asFile(sampleTape(local,[0,1,65535])));
    await expect(native.getByText(/Recorded initial simulation fields available/)).toBeVisible();
    await second.setInputFiles(asFile(sampleTape(remote,[0,2,65535])));
    await expect(native.getByText(/Recorded setup agrees:/)).toBeVisible();
    const stateCompare=native.getByRole('button',{name:'Compare recorded state checksums'});
    await expect(stateCompare).toBeVisible();
    await expect(native.getByText(/First recorded state-checksum difference/)).toHaveCount(0);
    await stateCompare.click();
    await expect(native.getByText(/First recorded state-checksum difference at frame 1: 0x0001 vs 0x0002/)).toBeVisible();
    if(!retail) {
        await page.setViewportSize({width:390,height:844});
        if(await native.evaluate(el=>el.scrollWidth>el.clientWidth+1))
            throw new Error('Recorded checksum result overflows phone viewport.');
        await page.setViewportSize({width:1280,height:850});
    }
    await second.setInputFiles(asFile(sampleTape(remote,[0,undefined,65535])));
    await expect(native.getByText(/First recorded state-checksum difference/)).toHaveCount(0);
    await expect(stateCompare).toBeVisible();await stateCompare.click();
    await expect(native.getByText(/State-checksum comparison inconclusive/)).toBeVisible();
    await expect(native.getByText(/First frame without both checksums: 1/)).toBeVisible();
    await second.setInputFiles(asFile(sampleTape(remote,[0,1,65535])));
    await expect(stateCompare).toBeVisible();await stateCompare.click();
    await expect(native.getByText(/Recorded state checksums agree for 3 complete shared samples/)).toBeVisible();
    await expect(native.getByText(/not proof of simulation parity or authenticity/)).toBeVisible();
    await recording.setInputFiles(
        asFile(
            yrRecording('[Settings]\nIsSinglePlayer=yes\nUIMapName=Training', undefined, { clean: false }),
        ),
    );
    await expect(native.getByRole('heading', { name: 'Training' })).toBeVisible();
    await expect(native.getByText(/Incomplete recording: no verified total frame count/)).toBeVisible();
    await expect(orders).toHaveCount(0);
    await inspect.click();
    await expect(native.getByText(/Unable to decompress|Truncated YRRP/)).toBeVisible();
    await expect(orders).toHaveCount(0);
    await expect(effective).toHaveCount(0);
    await expect(native.getByText(/Setup differs:/)).toHaveCount(0);
    await recording.setInputFiles(
        asFile(eventRecording(nativeTargetBytes, true, 15), 'private-target-order.yrrp'),
    );
    await inspect.click();
    await expect(orders.getByText('2 decoded orders · 2 total events · 2 recorded frames.')).toBeVisible();
    await expect(orders.getByText('Frame 10 · house 3 · Repair: target 66051 (kind 52)')).toBeVisible();
    await expect(orders.getByText('Frame 15 · house 3 · Sell: target 66051 (kind 52)')).toBeVisible();
    await recording.setInputFiles(
        asFile(eventRecording(nativeDeployBytes, true, 12), 'private-deploy-order.yrrp'),
    );
    await inspect.click();
    await expect(orders.getByText('3 decoded orders · 3 total events · 3 recorded frames.')).toBeVisible();
    await expect(orders.getByText('Frame 4 · house 3 · Deploy: target 66051 (kind 52)')).toBeVisible();
    await expect(orders.getByText('Frame 8 · house 2 · Deploy: target 66051 (kind 52)')).toBeVisible();
    await expect(orders.getByText('Frame 12 · house 3 · Deploy: target 66051 (kind 52)')).toBeVisible();
    if (!retail) {
        await page.setViewportSize({ width: 390, height: 844 });
        await expect(orders.getByText('Frame 12 · house 3 · Deploy: target 66051 (kind 52)')).toBeVisible();
        if (await orders.evaluate((el) => el.scrollWidth > el.clientWidth + 1))
            throw new Error('Deploy order view overflows the phone viewport.');
        await page.setViewportSize({ width: 1280, height: 850 });
    }
    await recording.setInputFiles(
        asFile(yrRecording(local, generatedMap, {
            frames: 60, tail: deflateRawSync(nativeHouseSampleBytes),
        }), 'private-house-samples.yrrp'),
    );
    await inspect.click();
    const samples = native.getByRole('region', { name: 'Recorded house samples' });
    await expect(samples.getByText(/4 recorded house samples/)).toBeVisible();
    await expect(samples.getByText('Frame 0 · house 3 · credits 10000 · buildings 1 · units 0')).toBeVisible();
    await expect(samples.getByText('Frame 60 · house 3 · credits 10200 · buildings 0 · units 0')).toBeVisible();
    await expect(samples.getByText('Frame 60 · house 2 · credits 8000 · buildings 0 · units 1')).toBeVisible();
    await expect(native.getByText(/Multiplayer: after logic, before the recorded order queue/)).toBeVisible();
    if (!retail) {
        await page.setViewportSize({ width: 390, height: 844 });
        await expect(samples.getByText('Frame 60 · house 3 · credits 10200 · buildings 0 · units 0')).toBeVisible();
        if (await samples.evaluate((el) => el.scrollWidth > el.clientWidth + 1))
            throw new Error('Recorded house samples overflow the phone viewport.');
        await page.setViewportSize({ width: 1280, height: 850 });
    }
    // Identical house observations do not justify the multiplayer phase if the
    // actual recorded session mode was skirmish rather than LAN/Internet.
    const otherPhase = yrRecording(local, generatedMap, {
        frames: 60, tail: deflateRawSync(nativeHouseSampleBytes),
    });
    otherPhase.writeUInt32LE(5, 12);
    await recording.setInputFiles(asFile(otherPhase, 'private-skirmish-header.yrrp'));
    await inspect.click();
    await expect(samples.getByText(/Sample phase is not verified for comparison/)).toBeVisible();
    await expect(native.getByText(/Multiplayer: after logic, before the recorded order queue/)).toHaveCount(0);
    // Independently authored tag 9: house 3 flagged at pre-logic frame 0,
    // then house 2 flagged at frame 4, captured at frame 6. No normal events.
    const dropped = Uint8Array.from([2,0,9,3,1,3,0,0,12,0,9,3,1,2,4,0,0]);
    await recording.setInputFiles(asFile(yrRecording(local, generatedMap, {
        frames: 6, tail: deflateRawSync(dropped),
    }), 'private-dropped-houses.yrrp'));
    await inspect.click();
    const drops = native.getByRole('region', { name: 'Recorded dropped houses' });
    await expect(drops.getByText(/2 recorded lifecycle inputs outside the normal event queue/)).toBeVisible();
    await expect(drops.getByText('Frame 0 · house 3 · flagged frame 0')).toBeVisible();
    await expect(drops.getByText('Frame 6 · house 2 · flagged frame 4')).toBeVisible();
    await expect(orders.getByText('0 decoded orders · 0 total events · 2 recorded frames.')).toBeVisible();
    if (!retail) {
        await page.setViewportSize({ width: 390, height: 844 });
        await expect(drops.getByText('Frame 6 · house 2 · flagged frame 4')).toBeVisible();
        if (await drops.evaluate((el) => el.scrollWidth > el.clientWidth + 1))
            throw new Error('Recorded dropped houses overflow phone viewport.');
        await page.setViewportSize({ width: 1280, height: 850 });
    }
    await recording.setInputFiles(asFile(Buffer.from('5952525009000000ffffffff', 'hex')));
    await expect(native.getByText(/Recognized YRRP version 9/)).toBeVisible();
    await expect(second).toHaveCount(0);
    await recording.setInputFiles(asFile(Buffer.alloc(12)));
    await expect(native.getByText('Not a native CnCNet YRRP recording.')).toBeVisible();
    if (publicFixtureReads || beforeNative !== blockedNonlocal)
        throw new Error('Native inspector attempted a nonlocal request.');
    await page.getByRole('button', { name: 'Server directory' }).click();
    if (publicFixtureReads) throw new Error('Selecting the directory fetched data before clicking Load.');
    await page.getByRole('button', { name: 'Load public tunnel list' }).click();
    await page.getByRole('button', { name: /Loopback fixture/ }).click();
    await expect(page.getByText('Selected 127.0.0.1:50000. No connection opened.')).toBeVisible();
    if (publicFixtureReads !== 2) throw new Error('Expected exactly two mocked GETs.');
    if (retail) {
        await sidebar('back');
        await waitForHome();
    } else {
        await page.getByRole('link', { name: 'Return to game' }).click();
        await page.waitForFunction(() => Boolean((window as any).__ra2debug?.config), undefined, {
            timeout: 120000,
        });
        if (new URL(page.url()).searchParams.has('tool'))
            throw new Error('Standalone tools failed to return to game startup.');
        // A config object can exist behind a blank screen. This is a fresh browser
        // profile with no game installation: prove the user actually got back.
        const setup = page.locator('.game-res-box');
        await expect(setup).toBeVisible({ timeout: 60000 });
        await expect(setup.locator('input[type="url"]')).toBeVisible();
    }
    console.log(
        'PASS ' +
            (retail ? 'Home → CnCNet → Back → Home' : 'production browser entry → CnCNet match tools') +
            ': local file import, peers agree/disagree, original map matches/mismatch, invalid file, local trace match and first divergence, native YRRP roster, exact and altered generated map/seed, upstream-produced sparse frame orders, malformed event tail, incomplete and unknown recording, opt-in fixture directory; no public traffic.',
    );
} finally {
    await browser.close();
    await retail?.close();
}
