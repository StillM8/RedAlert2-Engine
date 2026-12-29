import { defineConfig, type Plugin } from 'vite';
import { serveE2eAssets } from './e2e/fixtureServer';
import react from '@vitejs/plugin-react';
import basicSsl from '@vitejs/plugin-basic-ssl';
import fs from 'fs';
import path from 'path';
const devPort = 4000;
const tauriDevHost = process.env.TAURI_DEV_HOST;
const isTauriBuild = !!process.env.TAURI_ENV_PLATFORM || !!tauriDevHost;
// Mirrors the native shells' packaged-only /gameres-bundle/ mount so the
// ?shell code path (first-launch asset seeding) is testable in a desktop
// browser without conflating it with a user's imported /gameres/ files.
const gameResDir = path.resolve(__dirname, '../gameres-export');
const serveGameResDev = (): Plugin => ({
    name: 'serve-gameres-dev',
    configureServer(server) {
        server.middlewares.use('/gameres-bundle', (req, res, next) => {
            const relPath = decodeURIComponent((req.url ?? '/').split('?')[0]).replace(/^\/+/, '');
            const filePath = path.join(gameResDir, relPath);
            if (!filePath.startsWith(gameResDir) || !fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
                next();
                return;
            }
            res.setHeader('Content-Type', filePath.endsWith('.json') ? 'application/json' : 'application/octet-stream');
            res.setHeader('Content-Length', fs.statSync(filePath).size);
            fs.createReadStream(filePath).pipe(res);
        });
    },
});
// Keep the root WASM file used by the Android/iOS shells in lockstep with the
// 7z JavaScript wrapper. A stale manually-copied binary fails in WebView with
// an opaque WebAssembly import/link error.
/**
 * Serve the configuration with the address of a game installation that is
 * served over HTTP.
 *
 * The address is a development convenience, so it is injected by the
 * development server rather than committed: a release build must not point
 * at a developer's machine.
 */
const serveGameResHttpDev = (): Plugin => ({
    name: 'serve-gameres-http-dev',
    configureServer(server) {
        const baseUrl = process.env.RA2_GAMERES_HTTP_URL;
        if (!baseUrl) {
            return;
        }
        server.middlewares.use('/config.ini', (req, res, next) => {
            const filePath = path.resolve(__dirname, 'public/config.ini');
            if (!fs.existsSync(filePath)) {
                next();
                return;
            }
            const original = fs.readFileSync(filePath, 'utf8');
            const updated = /^gameResHttpBaseUrl=.*$/m.test(original)
                ? original.replace(/^gameResHttpBaseUrl=.*$/m, `gameResHttpBaseUrl=${baseUrl}`)
                : `${original.trimEnd()}\ngameResHttpBaseUrl=${baseUrl}\n`;
            res.setHeader('Content-Type', 'text/plain; charset=utf-8');
            res.end(updated);
        });
    },
});
const syncSevenZipWasm = (): Plugin => ({
    name: 'sync-seven-zip-wasm',
    apply: 'build',
    buildStart() {
        const source = path.resolve(__dirname, 'node_modules/7z-wasm/7zz.wasm');
        const target = path.resolve(__dirname, 'public/7zz.wasm');
        if (fs.existsSync(source)) {
            fs.copyFileSync(source, target);
        }
    },
});
// @ffmpeg/ffmpeg is only the browser-side wrapper. Its core is a separate
// WASM package and the wrapper otherwise defaults to unpkg, which is not
// available for offline Android/iOS imports. Keep the core same-origin and
// package it with every web build.
const syncFfmpegCore = (): Plugin => ({
    name: 'sync-ffmpeg-core',
    apply: 'build',
    buildStart() {
        const sourceDir = path.resolve(__dirname, 'node_modules/@ffmpeg/core/dist/esm');
        const targetDir = path.resolve(__dirname, 'public/ffmpeg');
        const files = ['ffmpeg-core.js', 'ffmpeg-core.wasm'];
        fs.mkdirSync(targetDir, { recursive: true });
        for (const file of files) {
            const source = path.join(sourceDir, file);
            if (!fs.existsSync(source)) {
                throw new Error(`Missing @ffmpeg/core asset: ${source}. Install redalert2 dependencies first.`);
            }
            fs.copyFileSync(source, path.join(targetDir, file));
        }
    },
});
const manualHttpsConfig = fs.existsSync('./certs/server.key') && fs.existsSync('./certs/server.crt')
    ? { key: fs.readFileSync('./certs/server.key'), cert: fs.readFileSync('./certs/server.crt') }
    : undefined;
// Retail string tables (general.csf / generalmd.csf) are extracted from the
// player's legally-owned installation into redalert2/public/ by
// scripts/prepare-gameres.ts. Vite copies everything in public/ into dist/,
// so a local build would otherwise ship Westwood's string table inside the
// distributable. The engine does not need them at runtime: the retail CSF
// layers are merged from the mounted game archives once the player imports
// their own content, and the committed JSON locale under
// public/res/locale/ already covers the pre-import UI.
//
// Strip them from the build output so a release artifact can never contain
// retail-derived strings, without deleting the developer's local files.
const RETAIL_STRING_TABLES = ['general.csf', 'generalmd.csf'];
const stripRetailStringTables = (): Plugin => ({
    name: 'strip-retail-string-tables',
    apply: 'build',
    // `closeBundle` runs after Vite has copied public/ into outDir, so the
    // copied tables are removed from the artifact rather than from the
    // developer's source directory.
    closeBundle() {
        for (const table of RETAIL_STRING_TABLES) {
            const copied = path.resolve(__dirname, 'dist', table);
            if (fs.existsSync(copied)) {
                fs.rmSync(copied);
                console.log(`[vite] Removed retail string table from build output: ${table}`);
            }
        }
    },
});
// http://localhost is still a secure context, so SharedArrayBuffer keeps working
// with the COOP/COEP headers below. Used for embedded-browser dev and the iOS shell.
// Tauri's development webview must connect to the same fixed HTTP URL as its
// `devUrl`. Browser development keeps the existing local HTTPS default.
const useHttp = !!process.env.RA2_HTTP || isTauriBuild;
const tauriBuildTarget = process.env.TAURI_ENV_PLATFORM === 'windows'
    ? 'chrome105'
    : isTauriBuild
        ? 'safari13'
        : undefined;
function localRelayBuildId(command: string): string | null {
    const portable = process.env.RA2_PORTABLE_SOURCE_SHA;
    const development = process.env.RA2_LOCAL_RELAY_DEVELOPMENT_SHA;
    // The portable packager supplies its checked exact HEAD. Ordinary web,
    // Tauri and native release builds have no local relay identity by default.
    // Development is explicit and deliberately never matches a portable build.
    if (portable && development) throw new Error("Ambiguous local relay build identity");
    const sha = portable || development;
    if (!sha) return null;
    if (!/^[0-9a-f]{40}$/.test(sha) || isTauriBuild || (portable && command !== "build")) {
        throw new Error("Invalid local relay build identity");
    }
    return `${portable ? "portable" : "development"}:${sha}`;
}
export default defineConfig(({ command }) => ({
    clearScreen: false,
    define: {
        __RA2_TAURI_BUILD__: JSON.stringify(isTauriBuild),
        __RA2_LOCAL_RELAY_BUILD_ID__: JSON.stringify(localRelayBuildId(command)),
        __RA2_E2E_ENABLED__: JSON.stringify(command === "serve" && process.env.RA2_E2E_MODE === "1" && !isTauriBuild),
    },
    plugins: [react(), serveGameResDev(), serveGameResHttpDev(), ...(command === "serve" && !isTauriBuild && process.env.RA2_E2E_MODE === "1" ? [serveE2eAssets()] : []), syncSevenZipWasm(), syncFfmpegCore(), stripRetailStringTables(), ...(manualHttpsConfig || useHttp ? [] : [basicSsl()])],
    server: {
        // Browser QA checks errors on the page. Vite's optional console forwarding
        // can recursively report its own websocket errors on intercepted HMR sockets.
        // Keep normal development and Tauri server defaults untouched.
        forwardConsole: process.env.RA2_BROWSER_QA === "1" ? false : undefined,
        host: tauriDevHost || '0.0.0.0',
        port: devPort,
        strictPort: true,
        https: useHttp ? undefined : (manualHttpsConfig ?? {}),
        hmr: tauriDevHost
            ? { protocol: 'ws', host: tauriDevHost, port: devPort }
            : undefined,
        headers: {
            'Cross-Origin-Embedder-Policy': 'require-corp',
            'Cross-Origin-Opener-Policy': 'same-origin',
        },
        fs: {
            allow: ['..']
        },
        watch: {
            ignored: ['**/src-tauri/**'],
        },
    },
    preview: {
        host: '0.0.0.0',
        port: devPort,
        strictPort: true,
    },
    resolve: {
        alias: {
            '@': '/src'
        }
    },
    optimizeDeps: {
        exclude: ['7z-wasm', '@ffmpeg/ffmpeg'],
        include: []
    },
    worker: {
        format: 'es'
    },
    build: {
        ...(tauriBuildTarget ? { target: tauriBuildTarget } : {}),
        ...(process.env.TAURI_ENV_DEBUG ? { minify: false, sourcemap: true } : {}),
    },
    assetsInclude: ['**/*.wasm']
}));
