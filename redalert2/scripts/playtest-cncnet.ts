/** Offline browser qualification. The optional whole-game run uses the user's own RA2 files only. */
import { chromium, expect } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { startRetailSource } from './playtest-retail-source';

const app = new URL(process.env.PLAYTEST_URL ?? 'http://127.0.0.1:4000/');
if (!['http:', 'https:'].includes(app.protocol) || !['127.0.0.1', 'localhost', '[::1]'].includes(app.hostname))
    throw new Error('Use a loopback PLAYTEST_URL.');
const fixture = (name: string) => fileURLToPath(new URL('../src/test/network/fixtures/' + name, import.meta.url));
const header =
    'address;country;countrycode;name;password;clients;maxclients;official;latitude;longitude;version;distance';
const tunnel = header + '\n127.0.0.1:50000;Local;XX;Loopback fixture;0;0;8;0;0;0;3;0';
const browser = await chromium.launch({
    executablePath: process.env.PLAYTEST_CHROME ?? '/usr/bin/chromium',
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
    let publicFixtureReads = 0;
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
        if (u.origin !== app.origin && (!retail || u.origin !== new URL(retail.url).origin)) return route.abort();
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
    await page.goto(retail ? app.href : new URL('/scripts/fixtures/cncnet-panel.html', app).href, {
        waitUntil: 'domcontentloaded',
        timeout: 60000,
    });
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
    await map.setInputFiles(fixture('cncnet-west.map'));
    await expect(page.getByText('Original map matches this launch file.')).toBeVisible();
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
    await page.getByRole('button', { name: 'Server directory' }).click();
    if (publicFixtureReads) throw new Error('Selecting the directory fetched data before clicking Load.');
    await page.getByRole('button', { name: 'Load public tunnel list' }).click();
    await page.getByRole('button', { name: /Loopback fixture/ }).click();
    await expect(page.getByText('Selected 127.0.0.1:50000. No connection opened.')).toBeVisible();
    if (publicFixtureReads !== 2) throw new Error('Expected exactly two mocked GETs.');
    if (retail) {
        await sidebar('back');
        await waitForHome();
    }
    console.log(
        'PASS ' +
            (retail ? 'Home → CnCNet → Back → Home' : 'isolated real CnCNet panel') +
            ': local file import, peers agree/disagree, original map matches/mismatch, invalid file, local trace match and first divergence, opt-in fixture directory; no public traffic.',
    );
} finally {
    await browser.close();
    await retail?.close();
}
