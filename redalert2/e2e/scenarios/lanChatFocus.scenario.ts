import { devices, expect, test } from '@playwright/test';

test('@smoke LAN room initial focus preserves touch Ready/Start and explicit chat', async ({ browser, baseURL }) => {
    // Separate browser contexts run actual room/UI logic over the authored fixture link; no stock game or ICE.
    const hostContext = await browser.newContext({ ...devices['Desktop Chrome'], baseURL });
    const guestContext = await browser.newContext({ ...devices['Pixel 7'], baseURL });
    for (const context of [hostContext, guestContext]) {
        await context.route('**/*', route => {
            const url = new URL(route.request().url());
            return ['127.0.0.1', 'localhost'].includes(url.hostname) ? route.continue() : route.abort();
        });
    }
    try {
        const host = await hostContext.newPage();
        const guest = await guestContext.newPage();
        await host.exposeFunction('deliverLanFixture', (kind, payload) => guest.evaluate(({kind, payload}) => (window as any).lanFocus.receive(kind, payload), { kind, payload }));
        await guest.exposeFunction('deliverLanFixture', (kind, payload) => host.evaluate(({kind, payload}) => (window as any).lanFocus.receive(kind, payload), { kind, payload }));
        const fixture = '/e2e/fixtures/lanChatFocus.html';
        await host.goto(`${fixture}?role=host`);
        await guest.goto(`${fixture}?role=guest`);
        await expect(host.locator('[data-lan-input="self-name"]')).toBeVisible();
        await expect(guest.locator('[data-lan-input="self-name"]')).toBeVisible();
        await expect(guest.locator('[data-lan-input="self-name"]')).not.toBeFocused();
        await host.evaluate(() => (window as any).lanFocus.startHosting());
        const hostChat = host.locator('.new-message input');
        await expect(hostChat).toBeFocused();
        await guest.evaluate(() => (window as any).lanFocus.connect());
        await host.evaluate(() => (window as any).lanFocus.connect());
        const guestChat = guest.locator('.new-message input');
        await expect(guestChat).toBeVisible();
        const ready = guest.getByRole('button', { name: 'Ready', exact: true });
        await expect(ready).toBeEnabled();
        await expect.poll(() => guest.evaluate(() => (window as any).lanFocus.snapshot().members.length)).toBe(2);
        // Wait for the old unconditional requestAnimationFrame focus to run.
        await guest.evaluate(() => new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
        expect(await guest.evaluate(() => matchMedia('(pointer: coarse)').matches)).toBe(true);
        await expect(guestChat).not.toBeFocused();
        await ready.tap();
        await expect(guest.getByRole('button', { name: 'Cancel Ready', exact: true })).toBeVisible();
        // Exact map verification is independent of the touch Ready toggle.
        // Each isolated client must have the selected authored file.
        const expectedMap = await host.evaluate(() => {
            const opts=(window as any).lanFocus.snapshot().roomState.gameOpts;
            return {name:opts.mapName,digest:opts.mapDigest,size:opts.mapSizeBytes};
        });
        expect(expectedMap.name).toBe('authored-focus.map');
        expect(expectedMap.digest).toMatch(/^[0-9a-f]{8}$/);
        expect(expectedMap.size).toBeGreaterThan(0);
        for (const page of [host, guest]) {
            await expect.poll(() => page.evaluate(() => (window as any).lanFocus.verifiedMap())).toEqual(expectedMap);
            await expect.poll(() => page.evaluate(() => (window as any).lanFocus.snapshot().members.map((m: any) => m.mapTransfer.status))).toEqual(['complete','complete']);
        }
        await expect(host.getByRole('button', { name: 'Start Game' })).toBeEnabled();
        await expect.poll(() => host.evaluate(() => (window as any).lanFocus.snapshot().members.find((m: any) => !m.isSelf)?.ready)).toBe(true);
        await expect(guestChat).not.toBeFocused();
        // Desktop still has normal keyboard composition by default. A touch
        // user can deliberately open chat, send using the actual icon, or
        // refocus it through a recipient selection.
        await hostChat.fill('host keyboard message');
        await hostChat.press('Enter');
        await expect(guest.locator('.messages')).toContainText('host keyboard message');
        await expect(guestChat).not.toBeFocused();
        await guestChat.tap();
        await expect(guestChat).toBeFocused();
        await guestChat.fill('guest touch message');
        await guest.locator('.send-message-button').tap();
        await expect(host.locator('.messages')).toContainText('guest touch message');
        await expect(guestChat).toBeFocused();
        await guest.getByRole('button', { name: 'Cancel Ready', exact: true }).tap();
        await expect(guestChat).not.toBeFocused();
        await expect.poll(() => host.evaluate(() => (window as any).lanFocus.snapshot().members.find((m: any) => !m.isSelf)?.ready)).toBe(false);
        await guest.locator('.messages .user-link').filter({ hasText: 'Authored Host' }).tap();
        await expect(guestChat).toBeFocused();
        await ready.tap();
        await expect.poll(() => host.evaluate(() => (window as any).lanFocus.snapshot().members.find((m: any) => !m.isSelf)?.ready)).toBe(true);
        await expect(host.getByRole('button', { name: 'Start Game' })).toBeEnabled();
        await host.getByRole('button', { name: 'Start Game' }).click();
        const hostGame = await host.evaluate(() => (window as any).lanFocus.launches()[0]);
        expect(hostGame).toBeTruthy();
        await expect.poll(() => guest.evaluate(() => (window as any).lanFocus.launches()[0])).toBe(hostGame);
    }
    finally {
        await hostContext.close();
        await guestContext.close();
    }
});


test('@smoke creating a LAN room on a touch host does not focus chat', async ({ browser, baseURL }) => {
    const context = await browser.newContext({ ...devices['Pixel 7'], baseURL });
    await context.route('**/*', route => {
        const url = new URL(route.request().url());
        return ['127.0.0.1', 'localhost'].includes(url.hostname) ? route.continue() : route.abort();
    });
    try {
        const page = await context.newPage();
        await page.goto('/e2e/fixtures/lanChatFocus.html?role=host');
        const nameInput = page.locator('[data-lan-input="self-name"]');
        await expect(nameInput).not.toBeFocused();
        await nameInput.tap();
        await expect(nameInput).toBeFocused();
        // Programmatically complete the authored map-selection fixture, not
        // fake focus or change the real room mount behavior.
        await page.evaluate(() => (window as any).lanFocus.startHosting());
        const chat = page.locator('.new-message input');
        await expect(chat).toBeVisible();
        await page.evaluate(() => new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
        await expect(chat).not.toBeFocused();
        await expect(page.getByRole('button', { name: 'Invite Player' })).toBeEnabled();
        await chat.tap();
        await expect(chat).toBeFocused();
    }
    finally {
        await context.close();
    }
});
