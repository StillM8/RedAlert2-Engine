import { defineConfig, devices } from '@playwright/test';

const isCi = Boolean(process.env.CI);

export default defineConfig({
    testDir: './e2e/scenarios',
    // Keep Bun's bare unit-test discovery out of the Playwright runner.
    testMatch: '**/*.scenario.ts',
    outputDir: './e2e-results',
    fullyParallel: false,
    forbidOnly: isCi,
    retries: isCi ? 1 : 0,
    workers: 1,
    timeout: 300_000,
    expect: {
        timeout: 30_000,
    },
    reporter: isCi
        ? [['line'], ['html', { outputFolder: 'e2e-report', open: 'never' }]]
        : [['list']],
    use: {
        ...devices['Desktop Chrome'],
        baseURL: 'http://127.0.0.1:4173',
        headless: true,
        // Asset-backed qualification imports real retail MIX archives into
        // the browser filesystem. Do not let Chromium's normal per-origin
        // quota turn a valid game installation into a false import failure.
        launchOptions: {
            args: ['--unlimited-storage'],
            ...(process.env.RA2_E2E_CHROMIUM ? { executablePath: process.env.RA2_E2E_CHROMIUM } : {}),
        },
        trace: 'retain-on-failure',
        video: 'retain-on-failure',
        screenshot: 'only-on-failure',
        actionTimeout: 30_000,
        navigationTimeout: 180_000,
    },
    webServer: {
        // Let Playwright supervise the installed Vite entrypoint directly.
        // Bun 1.3.x can leave a Vite child alive without a listening socket on
        // CI, so the readiness probe waits until it times out. Node is already
        // required by Playwright and keeps this launcher stable on Windows,
        // Linux, and macOS while the E2E-only HTTP mode remains explicit below.
        command: 'node node_modules/vite/bin/vite.js --host 127.0.0.1 --port 4173',
        env: {
            RA2_HTTP: '1',
            RA2_E2E_MODE: '1',
            RA2_BROWSER_QA: '1',
        },
        url: 'http://127.0.0.1:4173',
        timeout: 120_000,
        reuseExistingServer: false,
    },
    projects: [
        {
            name: 'smoke',
            grep: /@smoke/,
        },
        {
            name: 'assets',
            grep: /@assets/,
        },
        {
            name: 'soak',
            grep: /@soak/,
        },
    ],
});
